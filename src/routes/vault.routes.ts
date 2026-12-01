import { FastifyInstance } from 'fastify';
import path from 'path';
import crypto from 'crypto';
import { db } from '../database/db.js';
import { storage } from '../storage/storage.service.js';
import { requireAuth } from '../middleware/auth.middleware.js';

export async function vaultRoutes(fastify: FastifyInstance) {
  // 1. Get Vault Metadata (Key Envelope)
  fastify.get('/api/vault/meta', { preHandler: [requireAuth] }, async (req, reply) => {
    const meta = await db.getVaultMetadata(req.user!.id);
    if (!meta) {
      return reply.send({ is_initialized: false });
    }
    return reply.send({
      is_initialized: true,
      encrypted_master_key: meta.encrypted_master_key,
      salt: meta.salt,
      iv: meta.iv,
      kdf_algorithm: meta.kdf_algorithm,
      iterations: meta.iterations,
      recovery_key_envelope: meta.recovery_key_envelope,
      recovery_salt: meta.recovery_salt,
      recovery_iv: meta.recovery_iv,
      auto_lock_minutes: meta.auto_lock_minutes
    });
  });

  // 2. Initialize / Setup Vault (store zero-knowledge key envelopes)
  fastify.post('/api/vault/setup', { preHandler: [requireAuth] }, async (req, reply) => {
    const body = req.body as {
      encrypted_master_key: string;
      salt: string;
      iv: string;
      kdf_algorithm?: string;
      iterations?: number;
      recovery_key_envelope: string;
      recovery_salt: string;
      recovery_iv: string;
      auto_lock_minutes?: number;
    };

    if (!body.encrypted_master_key || !body.salt || !body.iv || !body.recovery_key_envelope) {
      return reply.status(400).send({ error: 'Missing vault initialization parameters' });
    }

    const meta = await db.setVaultMetadata({
      user_id: req.user!.id,
      encrypted_master_key: body.encrypted_master_key,
      salt: body.salt,
      iv: body.iv,
      kdf_algorithm: body.kdf_algorithm || 'PBKDF2-SHA256',
      iterations: body.iterations || 100000,
      recovery_key_envelope: body.recovery_key_envelope,
      recovery_salt: body.recovery_salt,
      recovery_iv: body.recovery_iv,
      is_initialized: true,
      auto_lock_minutes: body.auto_lock_minutes || 10
    });

    await db.logActivity({
      user_id: req.user!.id,
      device_id: req.device?.id,
      action: 'vault_setup',
      entity_type: 'vault',
      details: { algorithm: meta.kdf_algorithm }
    });

    return reply.status(201).send({ success: true, message: 'Private Vault initialized successfully' });
  });

  // 3. List Vault Files (Only returned when explicitly authenticated)
  fastify.get('/api/vault/files', { preHandler: [requireAuth] }, async (req, reply) => {
    const files = await db.getFiles(req.user!.id, { is_vault: true, is_deleted: false });
    return reply.send({ files });
  });

  // 4. Upload Encrypted Vault File
  fastify.post('/api/vault/files', { preHandler: [requireAuth] }, async (req, reply) => {
    try {
      const data = await req.file();
      if (!data) {
        return reply.status(400).send({ error: 'No encrypted file payload provided' });
      }

      const buffer = await data.toBuffer();
      const filename = data.filename;
      const extension = path.extname(filename).toLowerCase();
      const storageKey = `users/${req.user!.id}/vault/${Date.now()}_${crypto.randomBytes(8).toString('hex')}.enc`;

      const metadata = await storage.putObject(storageKey, buffer, 'application/octet-stream');

      const file = await db.createFile({
        user_id: req.user!.id,
        folder_id: null,
        name: filename,
        extension,
        mime_type: 'application/octet-stream',
        category: 'others',
        size_bytes: metadata.sizeBytes,
        checksum_sha256: metadata.checksumSha256,
        storage_key: storageKey,
        current_version_num: 1,
        is_vault: true,
        is_favorite: false
      });

      await db.logActivity({
        user_id: req.user!.id,
        device_id: req.device?.id,
        action: 'vault_file_uploaded',
        entity_type: 'vault',
        entity_id: file.id,
        entity_name: file.name
      });

      return reply.status(201).send({ success: true, file });
    } catch (err: any) {
      return reply.status(500).send({ error: err.message || 'Vault file upload failed' });
    }
  });

  // 5. Download Encrypted Vault File
  fastify.get('/api/vault/files/:id/download', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.getFileById(id);
    if (!file || file.user_id !== req.user!.id || !file.is_vault) {
      return reply.status(404).send({ error: 'Vault file not found' });
    }

    try {
      const stream = await storage.getObject(file.storage_key);
      reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Length', file.size_bytes);
      return reply.send(stream);
    } catch (err: any) {
      return reply.status(404).send({ error: 'Encrypted storage object missing' });
    }
  });

  // 6. Delete Vault File
  fastify.delete('/api/vault/files/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.getFileById(id);
    if (!file || file.user_id !== req.user!.id || !file.is_vault) {
      return reply.status(404).send({ error: 'Vault file not found' });
    }

    await storage.deleteObject(file.storage_key);
    await db.deleteFile(req.user!.id, id, true);

    await db.logActivity({
      user_id: req.user!.id,
      device_id: req.device?.id,
      action: 'vault_file_deleted',
      entity_type: 'vault',
      entity_id: id,
      entity_name: file.name
    });

    return reply.send({ success: true, message: 'Vault file permanently deleted' });
  });
}
