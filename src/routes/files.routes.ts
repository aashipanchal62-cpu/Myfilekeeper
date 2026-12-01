import { FastifyInstance } from 'fastify';
import path from 'path';
import crypto from 'crypto';
import { db, FileItem } from '../database/db.js';
import { storage } from '../storage/storage.service.js';
import { requireAuth } from '../middleware/auth.middleware.js';

export function getFileCategory(extension: string, mimeType: string): FileItem['category'] {
  const ext = extension.toLowerCase().replace(/^\./, '');
  const mime = mimeType.toLowerCase();

  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'tiff', 'heic'].includes(ext) || mime.startsWith('image/')) {
    return 'photos';
  }
  if (['mp4', 'webm', 'mov', 'mkv', 'avi', 'flv', 'wmv', 'm4v'].includes(ext) || mime.startsWith('video/')) {
    return 'videos';
  }
  if (['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'wma'].includes(ext) || mime.startsWith('audio/')) {
    return 'music';
  }
  if (ext === 'pdf' || mime === 'application/pdf') {
    return 'pdf';
  }
  if (['xls', 'xlsx', 'csv', 'tsv', 'ods'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) {
    return 'spreadsheets';
  }
  if (['ppt', 'pptx', 'odp'].includes(ext) || mime.includes('presentation') || mime.includes('powerpoint')) {
    return 'presentations';
  }
  if (['doc', 'docx', 'txt', 'rtf', 'odt', 'md'].includes(ext) || mime.includes('document') || mime.includes('text/plain')) {
    return 'documents';
  }
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(ext) || mime.includes('zip') || mime.includes('tar') || mime.includes('compressed')) {
    return 'archives';
  }
  return 'others';
}

export async function fileRoutes(fastify: FastifyInstance) {
  // 1. List Files
  fastify.get('/api/files', { preHandler: [requireAuth] }, async (req, reply) => {
    const query = req.query as {
      folder_id?: string;
      category?: string;
      is_deleted?: string;
      is_favorite?: string;
      search?: string;
      sort_by?: string;
      sort_order?: string;
    };

    const isDeleted = query.is_deleted === 'true';
    const isFavorite = query.is_favorite === 'true' ? true : undefined;
    const folderId = query.folder_id === 'root' ? null : query.folder_id;

    let files = await db.getFiles(req.user!.id, {
      folder_id: folderId,
      category: query.category,
      is_vault: false,
      is_deleted: isDeleted,
      is_favorite: isFavorite
    });

    if (query.search) {
      const q = query.search.toLowerCase();
      files = files.filter(f => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q) || f.extension.toLowerCase().includes(q));
    }

    // Sorting
    const sortBy = query.sort_by || 'created_at';
    const sortOrder = query.sort_order === 'asc' ? 1 : -1;
    files.sort((a: any, b: any) => {
      if (a[sortBy] < b[sortBy]) return -1 * sortOrder;
      if (a[sortBy] > b[sortBy]) return 1 * sortOrder;
      return 0;
    });

    return reply.send({ files });
  });

  // 2. Direct Upload (for small to medium files)
  fastify.post('/api/files/upload', { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const data = await req.file();
      if (!data) {
        return reply.status(400).send({ error: 'No file uploaded' });
      }

      const buffer = await data.toBuffer();
      const filename = data.filename;
      const extension = path.extname(filename).toLowerCase();
      const mimeType = data.mimetype || 'application/octet-stream';
      const category = getFileCategory(extension, mimeType);
      const folderId = (data.fields.folder_id as any)?.value || null;

      // Check user storage quota
      const userFiles = await db.getFiles(req.user!.id, { is_deleted: false });
      const currentStorageUsed = userFiles.reduce((acc, f) => acc + f.size_bytes, 0);
      if (currentStorageUsed + buffer.length > req.user!.storage_quota_bytes) {
        return reply.status(413).send({ error: 'Storage quota exceeded. Please upgrade or delete unneeded files.' });
      }

      const storageKey = `users/${req.user!.id}/files/${Date.now()}_${crypto.randomBytes(8).toString('hex')}${extension}`;
      const metadata = await storage.putObject(storageKey, buffer, mimeType);

      const file = await db.createFile({
        user_id: req.user!.id,
        folder_id: folderId === 'root' || !folderId ? null : folderId,
        name: filename,
        extension,
        mime_type: mimeType,
        category,
        size_bytes: metadata.sizeBytes,
        checksum_sha256: metadata.checksumSha256,
        storage_key: storageKey,
        current_version_num: 1,
        is_vault: false,
        is_favorite: false
      });

      await db.logActivity({
        user_id: req.user!.id,
        device_id: req.device?.id,
        action: 'upload',
        entity_type: 'file',
        entity_id: file.id,
        entity_name: file.name,
        details: { size: file.size_bytes, category: file.category }
      });

      return reply.status(201).send({ success: true, file });
    } catch (err: any) {
      return reply.status(500).send({ error: err.message || 'File upload failed' });
    }
  });

  // 3. Initiate Chunked / Multipart Upload
  fastify.post('/api/files/upload/init', { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const body = req.body as {
        filename: string;
        total_size: number;
        chunk_size: number;
        mime_type?: string;
        folder_id?: string | null;
      };

      if (!body.filename || !body.total_size || !body.chunk_size) {
        return reply.status(400).send({ error: 'filename, total_size, and chunk_size are required.' });
      }

      // Quota check
      const userFiles = await db.getFiles(req.user!.id, { is_deleted: false });
      const currentStorageUsed = userFiles.reduce((acc, f) => acc + f.size_bytes, 0);
      if (currentStorageUsed + body.total_size > req.user!.storage_quota_bytes) {
        return reply.status(413).send({ error: 'File exceeds available cloud storage quota.' });
      }

      const ext = path.extname(body.filename).toLowerCase();
      const mime = body.mime_type || 'application/octet-stream';
      const totalChunks = Math.ceil(body.total_size / body.chunk_size);
      const storageKey = `users/${req.user!.id}/files/${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
      const uploadId = await storage.initiateMultipartUpload(storageKey);

      const session = await db.createUploadSession({
        user_id: req.user!.id,
        file_name: body.filename,
        mime_type: mime,
        total_size: body.total_size,
        chunk_size: body.chunk_size,
        total_chunks: totalChunks,
        storage_upload_id: uploadId,
        temp_storage_prefix: storageKey,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      });

      return reply.status(201).send({
        success: true,
        session_id: session.id,
        upload_id: uploadId,
        storage_key: storageKey,
        total_chunks: totalChunks
      });
    } catch (err: any) {
      return reply.status(500).send({ error: err.message || 'Failed to initiate chunked upload' });
    }
  });

  // 4. Upload Chunk
  fastify.post('/api/files/upload/chunk', { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const data = await req.file();
      if (!data) {
        return reply.status(400).send({ error: 'No chunk data provided' });
      }

      const sessionId = (data.fields.session_id as any)?.value;
      const partNumber = parseInt((data.fields.part_number as any)?.value, 10);
      if (!sessionId || isNaN(partNumber)) {
        return reply.status(400).send({ error: 'session_id and part_number are required' });
      }

      const session = await db.getUploadSession(sessionId);
      if (!session || session.user_id !== req.user!.id) {
        return reply.status(404).send({ error: 'Upload session not found' });
      }

      const buffer = await data.toBuffer();
      const partResult = await storage.uploadPart(session.temp_storage_prefix, session.storage_upload_id!, partNumber, buffer);

      await db.updateUploadSession(sessionId, {
        completed_chunks: session.completed_chunks + 1
      });

      return reply.send({
        success: true,
        part_number: partResult.partNumber,
        checksum: partResult.checksum
      });
    } catch (err: any) {
      return reply.status(500).send({ error: err.message || 'Chunk upload failed' });
    }
  });

  // 5. Complete Multipart Upload
  fastify.post('/api/files/upload/complete', { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const body = req.body as {
        session_id: string;
        parts: { partNumber: number; checksum: string }[];
        folder_id?: string | null;
      };

      const session = await db.getUploadSession(body.session_id);
      if (!session || session.user_id !== req.user!.id) {
        return reply.status(404).send({ error: 'Upload session not found' });
      }

      const objectMeta = await storage.completeMultipartUpload(session.temp_storage_prefix, session.storage_upload_id!, body.parts);

      const extension = path.extname(session.file_name).toLowerCase();
      const category = getFileCategory(extension, session.mime_type);

      const file = await db.createFile({
        user_id: req.user!.id,
        folder_id: body.folder_id === 'root' || !body.folder_id ? null : body.folder_id,
        name: session.file_name,
        extension,
        mime_type: session.mime_type,
        category,
        size_bytes: objectMeta.sizeBytes,
        checksum_sha256: objectMeta.checksumSha256,
        storage_key: objectMeta.key,
        current_version_num: 1,
        is_vault: false,
        is_favorite: false
      });

      await db.updateUploadSession(body.session_id, { status: 'completed' });

      await db.logActivity({
        user_id: req.user!.id,
        device_id: req.device?.id,
        action: 'upload_multipart',
        entity_type: 'file',
        entity_id: file.id,
        entity_name: file.name,
        details: { size: file.size_bytes, category: file.category, checksum: file.checksum_sha256 }
      });

      return reply.status(201).send({ success: true, file });
    } catch (err: any) {
      return reply.status(500).send({ error: err.message || 'Failed to complete multipart upload' });
    }
  });

  // 6. Download File
  fastify.get('/api/files/:id/download', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.getFileById(id);
    if (!file || file.user_id !== req.user!.id) {
      return reply.status(404).send({ error: 'File not found' });
    }

    try {
      const stream = await storage.getObject(file.storage_key);
      reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
      reply.header('Content-Type', file.mime_type);
      reply.header('Content-Length', file.size_bytes);
      reply.header('ETag', file.checksum_sha256);
      return reply.send(stream);
    } catch (err: any) {
      return reply.status(404).send({ error: err.message || 'Storage object missing' });
    }
  });

  // 7. Byte-Range Streaming (for Video and Audio seek)
  fastify.get('/api/files/:id/stream', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.getFileById(id);
    if (!file || file.user_id !== req.user!.id) {
      return reply.status(404).send({ error: 'File not found' });
    }

    const rangeHeader = req.headers.range;
    if (!rangeHeader) {
      const stream = await storage.getObject(file.storage_key);
      reply.header('Content-Type', file.mime_type);
      reply.header('Content-Length', file.size_bytes);
      reply.header('Accept-Ranges', 'bytes');
      return reply.send(stream);
    }

    const parts = rangeHeader.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : file.size_bytes - 1;

    try {
      const rangeResult = await storage.getObjectRange(file.storage_key, start, end);
      reply.status(206);
      reply.header('Content-Range', `bytes ${start}-${start + rangeResult.contentLength - 1}/${rangeResult.totalLength}`);
      reply.header('Accept-Ranges', 'bytes');
      reply.header('Content-Length', rangeResult.contentLength);
      reply.header('Content-Type', file.mime_type);
      return reply.send(rangeResult.stream);
    } catch (err: any) {
      return reply.status(416).send({ error: 'Requested range not satisfiable' });
    }
  });

  // 8. Update File (Rename, Move, Toggle Favorite)
  fastify.patch('/api/files/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = req.body as { name?: string; folder_id?: string | null; is_favorite?: boolean };
    const file = await db.getFileById(id);
    if (!file || file.user_id !== req.user!.id) {
      return reply.status(404).send({ error: 'File not found' });
    }

    const updates: Partial<FileItem> = {};
    if (body.name) {
      updates.name = body.name;
      updates.extension = path.extname(body.name).toLowerCase();
      updates.category = getFileCategory(updates.extension, file.mime_type);
    }
    if (body.folder_id !== undefined) {
      updates.folder_id = body.folder_id === 'root' ? null : body.folder_id;
    }
    if (body.is_favorite !== undefined) {
      updates.is_favorite = body.is_favorite;
    }

    const updated = await db.updateFile(id, updates);
    return reply.send({ success: true, file: updated });
  });

  // 9. Delete File (Soft delete or Permanent delete with Tombstone)
  fastify.delete('/api/files/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { permanent } = req.query as { permanent?: string };
    const isPermanent = permanent === 'true';

    const file = await db.getFileById(id);
    if (!file || file.user_id !== req.user!.id) {
      return reply.status(404).send({ error: 'File not found' });
    }

    if (isPermanent) {
      await storage.deleteObject(file.storage_key);
    }

    await db.deleteFile(req.user!.id, id, isPermanent);

    await db.logActivity({
      user_id: req.user!.id,
      device_id: req.device?.id,
      action: isPermanent ? 'permanent_delete' : 'move_to_trash',
      entity_type: 'file',
      entity_id: id,
      entity_name: file.name
    });

    return reply.send({ success: true, message: isPermanent ? 'File permanently deleted' : 'File moved to Recycle Bin' });
  });

  // 10. Restore File from Recycle Bin
  fastify.post('/api/files/:id/restore', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const success = await db.restoreFile(req.user!.id, id);
    if (!success) {
      return reply.status(404).send({ error: 'File not found or restore failed' });
    }
    return reply.send({ success: true, message: 'File restored successfully' });
  });
}
