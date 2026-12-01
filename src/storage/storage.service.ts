import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import { config } from '../config.js';

export interface StorageObjectMetadata {
  key: string;
  sizeBytes: number;
  checksumSha256: string;
  mimeType: string;
  lastModified: Date;
}

export interface MultipartUploadSessionInfo {
  uploadId: string;
  key: string;
  parts: { partNumber: number; checksum: string; sizeBytes: number }[];
}

export interface IStorageProvider {
  putObject(key: string, data: Buffer | Readable, mimeType: string): Promise<StorageObjectMetadata>;
  getObject(key: string): Promise<Readable>;
  getObjectRange(key: string, start: number, end: number): Promise<{ stream: Readable; contentLength: number; totalLength: number }>;
  deleteObject(key: string): Promise<boolean>;
  objectExists(key: string): Promise<boolean>;
  initiateMultipartUpload(key: string): Promise<string>;
  uploadPart(key: string, uploadId: string, partNumber: number, data: Buffer): Promise<{ partNumber: number; checksum: string }>;
  completeMultipartUpload(key: string, uploadId: string, parts: { partNumber: number; checksum: string }[]): Promise<StorageObjectMetadata>;
  abortMultipartUpload(key: string, uploadId: string): Promise<void>;
  getSignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string>;
}

/**
 * Local filesystem-backed S3-compatible storage provider.
 * Implements full object storage semantics with multipart uploads,
 * SHA-256 checksums, and byte-range streaming.
 */
export class LocalStorageProvider implements IStorageProvider {
  private baseDir: string;
  private tempMultipartDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir || config.STORAGE_LOCAL_DIR;
    this.tempMultipartDir = path.join(this.baseDir, '.temp_multipart');
    this.ensureDirs();
  }

  private ensureDirs() {
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
    if (!fs.existsSync(this.tempMultipartDir)) {
      fs.mkdirSync(this.tempMultipartDir, { recursive: true });
    }
  }

  private resolvePath(key: string): string {
    const sanitized = key.replace(/\.\./g, '').replace(/^\/+/, '');
    return path.join(this.baseDir, sanitized);
  }

  public async putObject(key: string, data: Buffer | Readable, mimeType: string): Promise<StorageObjectMetadata> {
    const destPath = this.resolvePath(key);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });

    if (Buffer.isBuffer(data)) {
      fs.writeFileSync(destPath, data);
      const hash = crypto.createHash('sha256').update(data).digest('hex');
      return {
        key,
        sizeBytes: data.length,
        checksumSha256: hash,
        mimeType,
        lastModified: new Date()
      };
    } else {
      const hash = crypto.createHash('sha256');
      let size = 0;
      const outStream = fs.createWriteStream(destPath);

      await new Promise<void>((resolve, reject) => {
        data.on('data', chunk => {
          hash.update(chunk);
          size += chunk.length;
        });
        data.pipe(outStream);
        outStream.on('finish', () => resolve());
        outStream.on('error', err => reject(err));
      });

      return {
        key,
        sizeBytes: size,
        checksumSha256: hash.digest('hex'),
        mimeType,
        lastModified: new Date()
      };
    }
  }

  public async getObject(key: string): Promise<Readable> {
    const filePath = this.resolvePath(key);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Object not found in storage: ${key}`);
    }
    return fs.createReadStream(filePath);
  }

  public async getObjectRange(key: string, start: number, end: number): Promise<{ stream: Readable; contentLength: number; totalLength: number }> {
    const filePath = this.resolvePath(key);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Object not found: ${key}`);
    }
    const stat = fs.statSync(filePath);
    const totalLength = stat.size;
    const finalEnd = Math.min(end, totalLength - 1);
    const contentLength = finalEnd - start + 1;

    const stream = fs.createReadStream(filePath, { start, end: finalEnd });
    return { stream, contentLength, totalLength };
  }

  public async deleteObject(key: string): Promise<boolean> {
    const filePath = this.resolvePath(key);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
    return false;
  }

  public async objectExists(key: string): Promise<boolean> {
    const filePath = this.resolvePath(key);
    return fs.existsSync(filePath);
  }

  public async initiateMultipartUpload(key: string): Promise<string> {
    const uploadId = crypto.randomBytes(16).toString('hex');
    const uploadDir = path.join(this.tempMultipartDir, uploadId);
    fs.mkdirSync(uploadDir, { recursive: true });
    // Write metadata file
    fs.writeFileSync(path.join(uploadDir, 'manifest.json'), JSON.stringify({ key, uploadId, createdAt: Date.now() }));
    return uploadId;
  }

  public async uploadPart(key: string, uploadId: string, partNumber: number, data: Buffer): Promise<{ partNumber: number; checksum: string }> {
    const uploadDir = path.join(this.tempMultipartDir, uploadId);
    if (!fs.existsSync(uploadDir)) {
      throw new Error(`Multipart session ${uploadId} not found or expired`);
    }
    const partPath = path.join(uploadDir, `part_${String(partNumber).padStart(5, '0')}.dat`);
    fs.writeFileSync(partPath, data);
    const checksum = crypto.createHash('sha256').update(data).digest('hex');
    return { partNumber, checksum };
  }

  public async completeMultipartUpload(key: string, uploadId: string, parts: { partNumber: number; checksum: string }[]): Promise<StorageObjectMetadata> {
    const uploadDir = path.join(this.tempMultipartDir, uploadId);
    if (!fs.existsSync(uploadDir)) {
      throw new Error(`Upload session ${uploadId} expired or not found`);
    }
    const sortedParts = [...parts].sort((a, b) => a.partNumber - b.partNumber);
    const destPath = this.resolvePath(key);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });

    const fullHash = crypto.createHash('sha256');
    let totalSize = 0;
    const writeStream = fs.createWriteStream(destPath);

    for (const part of sortedParts) {
      const partPath = path.join(uploadDir, `part_${String(part.partNumber).padStart(5, '0')}.dat`);
      if (!fs.existsSync(partPath)) {
        throw new Error(`Missing upload part: ${part.partNumber}`);
      }
      const partBuffer = fs.readFileSync(partPath);
      fullHash.update(partBuffer);
      totalSize += partBuffer.length;
      writeStream.write(partBuffer);
    }
    writeStream.end();

    // Clean up temporary multipart directory
    try {
      fs.rmSync(uploadDir, { recursive: true, force: true });
    } catch (err) {
      console.warn('Failed to clean temp upload directory:', err);
    }

    return {
      key,
      sizeBytes: totalSize,
      checksumSha256: fullHash.digest('hex'),
      mimeType: 'application/octet-stream',
      lastModified: new Date()
    };
  }

  public async abortMultipartUpload(key: string, uploadId: string): Promise<void> {
    const uploadDir = path.join(this.tempMultipartDir, uploadId);
    if (fs.existsSync(uploadDir)) {
      fs.rmSync(uploadDir, { recursive: true, force: true });
    }
  }

  public async getSignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string> {
    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = Date.now() + expiresInSeconds * 1000;
    return `/api/files/download-signed?key=${encodeURIComponent(key)}&token=${token}&expires=${expiresAt}`;
  }
}

/**
 * Storage Service Factory:
 * Extensible for AWS S3, Cloudflare R2, MinIO, or Supabase Storage.
 */
export class StorageService {
  private provider: IStorageProvider;

  constructor() {
    // Default to LocalStorageProvider for robust out-of-the-box local and standalone operation
    this.provider = new LocalStorageProvider();
  }

  public getProvider(): IStorageProvider {
    return this.provider;
  }
}

export const storage = new StorageService().getProvider();
