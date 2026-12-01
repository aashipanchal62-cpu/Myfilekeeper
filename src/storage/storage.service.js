"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.storage = exports.StorageService = exports.LocalStorageProvider = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const config_js_1 = require("../config.js");
/**
 * Local filesystem-backed S3-compatible storage provider.
 * Implements full object storage semantics with multipart uploads,
 * SHA-256 checksums, and byte-range streaming.
 */
class LocalStorageProvider {
    baseDir;
    tempMultipartDir;
    constructor(baseDir) {
        this.baseDir = baseDir || config_js_1.config.STORAGE_LOCAL_DIR;
        this.tempMultipartDir = path_1.default.join(this.baseDir, '.temp_multipart');
        this.ensureDirs();
    }
    ensureDirs() {
        if (!fs_1.default.existsSync(this.baseDir)) {
            fs_1.default.mkdirSync(this.baseDir, { recursive: true });
        }
        if (!fs_1.default.existsSync(this.tempMultipartDir)) {
            fs_1.default.mkdirSync(this.tempMultipartDir, { recursive: true });
        }
    }
    resolvePath(key) {
        const sanitized = key.replace(/\.\./g, '').replace(/^\/+/, '');
        return path_1.default.join(this.baseDir, sanitized);
    }
    async putObject(key, data, mimeType) {
        const destPath = this.resolvePath(key);
        fs_1.default.mkdirSync(path_1.default.dirname(destPath), { recursive: true });
        if (Buffer.isBuffer(data)) {
            fs_1.default.writeFileSync(destPath, data);
            const hash = crypto_1.default.createHash('sha256').update(data).digest('hex');
            return {
                key,
                sizeBytes: data.length,
                checksumSha256: hash,
                mimeType,
                lastModified: new Date()
            };
        }
        else {
            const hash = crypto_1.default.createHash('sha256');
            let size = 0;
            const outStream = fs_1.default.createWriteStream(destPath);
            await new Promise((resolve, reject) => {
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
    async getObject(key) {
        const filePath = this.resolvePath(key);
        if (!fs_1.default.existsSync(filePath)) {
            throw new Error(`Object not found in storage: ${key}`);
        }
        return fs_1.default.createReadStream(filePath);
    }
    async getObjectRange(key, start, end) {
        const filePath = this.resolvePath(key);
        if (!fs_1.default.existsSync(filePath)) {
            throw new Error(`Object not found: ${key}`);
        }
        const stat = fs_1.default.statSync(filePath);
        const totalLength = stat.size;
        const finalEnd = Math.min(end, totalLength - 1);
        const contentLength = finalEnd - start + 1;
        const stream = fs_1.default.createReadStream(filePath, { start, end: finalEnd });
        return { stream, contentLength, totalLength };
    }
    async deleteObject(key) {
        const filePath = this.resolvePath(key);
        if (fs_1.default.existsSync(filePath)) {
            fs_1.default.unlinkSync(filePath);
            return true;
        }
        return false;
    }
    async objectExists(key) {
        const filePath = this.resolvePath(key);
        return fs_1.default.existsSync(filePath);
    }
    async initiateMultipartUpload(key) {
        const uploadId = crypto_1.default.randomBytes(16).toString('hex');
        const uploadDir = path_1.default.join(this.tempMultipartDir, uploadId);
        fs_1.default.mkdirSync(uploadDir, { recursive: true });
        // Write metadata file
        fs_1.default.writeFileSync(path_1.default.join(uploadDir, 'manifest.json'), JSON.stringify({ key, uploadId, createdAt: Date.now() }));
        return uploadId;
    }
    async uploadPart(key, uploadId, partNumber, data) {
        const uploadDir = path_1.default.join(this.tempMultipartDir, uploadId);
        if (!fs_1.default.existsSync(uploadDir)) {
            throw new Error(`Multipart session ${uploadId} not found or expired`);
        }
        const partPath = path_1.default.join(uploadDir, `part_${String(partNumber).padStart(5, '0')}.dat`);
        fs_1.default.writeFileSync(partPath, data);
        const checksum = crypto_1.default.createHash('sha256').update(data).digest('hex');
        return { partNumber, checksum };
    }
    async completeMultipartUpload(key, uploadId, parts) {
        const uploadDir = path_1.default.join(this.tempMultipartDir, uploadId);
        if (!fs_1.default.existsSync(uploadDir)) {
            throw new Error(`Upload session ${uploadId} expired or not found`);
        }
        const sortedParts = [...parts].sort((a, b) => a.partNumber - b.partNumber);
        const destPath = this.resolvePath(key);
        fs_1.default.mkdirSync(path_1.default.dirname(destPath), { recursive: true });
        const fullHash = crypto_1.default.createHash('sha256');
        let totalSize = 0;
        const writeStream = fs_1.default.createWriteStream(destPath);
        for (const part of sortedParts) {
            const partPath = path_1.default.join(uploadDir, `part_${String(part.partNumber).padStart(5, '0')}.dat`);
            if (!fs_1.default.existsSync(partPath)) {
                throw new Error(`Missing upload part: ${part.partNumber}`);
            }
            const partBuffer = fs_1.default.readFileSync(partPath);
            fullHash.update(partBuffer);
            totalSize += partBuffer.length;
            writeStream.write(partBuffer);
        }
        writeStream.end();
        // Clean up temporary multipart directory
        try {
            fs_1.default.rmSync(uploadDir, { recursive: true, force: true });
        }
        catch (err) {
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
    async abortMultipartUpload(key, uploadId) {
        const uploadDir = path_1.default.join(this.tempMultipartDir, uploadId);
        if (fs_1.default.existsSync(uploadDir)) {
            fs_1.default.rmSync(uploadDir, { recursive: true, force: true });
        }
    }
    async getSignedDownloadUrl(key, expiresInSeconds) {
        const token = crypto_1.default.randomBytes(24).toString('hex');
        const expiresAt = Date.now() + expiresInSeconds * 1000;
        return `/api/files/download-signed?key=${encodeURIComponent(key)}&token=${token}&expires=${expiresAt}`;
    }
}
exports.LocalStorageProvider = LocalStorageProvider;
/**
 * Storage Service Factory:
 * Extensible for AWS S3, Cloudflare R2, MinIO, or Supabase Storage.
 */
class StorageService {
    provider;
    constructor() {
        // Default to LocalStorageProvider for robust out-of-the-box local and standalone operation
        this.provider = new LocalStorageProvider();
    }
    getProvider() {
        return this.provider;
    }
}
exports.StorageService = StorageService;
exports.storage = new StorageService().getProvider();
