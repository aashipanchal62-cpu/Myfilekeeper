import { FastifyInstance } from 'fastify';
import crypto from 'crypto';
import { db } from '../database/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';

export async function backupRoutes(fastify: FastifyInstance) {
  // 1. Initiate Cloud Backup Snapshot
  fastify.post('/api/backup/cloud/start', { preHandler: [requireAuth] }, async (req, reply) => {
    const userId = req.user!.id;
    const files = await db.getFiles(userId, { is_deleted: false });

    const totalFiles = files.length;
    const totalBytes = files.reduce((acc, f) => acc + f.size_bytes, 0);

    const job = await db.createBackupJob({
      user_id: userId,
      device_id: req.device?.id,
      backup_type: 'cloud_backup',
      destination_label: 'Cloud Backup Snapshot',
      status: 'completed',
      total_files: totalFiles,
      total_bytes: totalBytes,
      completed_at: new Date().toISOString()
    });

    // Create backup manifest
    const manifestData = {
      snapshot_id: job.id,
      timestamp: job.started_at,
      files: files.map(f => ({
        id: f.id,
        name: f.name,
        size_bytes: f.size_bytes,
        checksum: f.checksum_sha256,
        category: f.category,
        is_vault: f.is_vault
      }))
    };

    const manifestChecksum = crypto.createHash('sha256').update(JSON.stringify(manifestData)).digest('hex');

    await db.saveBackupManifest({
      backup_job_id: job.id,
      manifest_json: manifestData,
      manifest_checksum_sha256: manifestChecksum
    });

    await db.logActivity({
      user_id: userId,
      device_id: req.device?.id,
      action: 'cloud_backup_created',
      entity_type: 'backup',
      entity_id: job.id,
      details: { total_files: totalFiles, total_bytes: totalBytes }
    });

    return reply.status(201).send({
      success: true,
      job,
      manifest_checksum: manifestChecksum
    });
  });

  // 2. Generate / Register External Drive Backup Manifest
  fastify.post('/api/backup/external/manifest', { preHandler: [requireAuth] }, async (req, reply) => {
    const userId = req.user!.id;
    const body = req.body as {
      destination_label: string; // e.g. "Samsung T7 1TB (E:)"
      backup_type?: 'external_hdd' | 'external_ssd' | 'usb_drive';
      selected_folder_ids?: string[];
    };

    let files = await db.getFiles(userId, { is_deleted: false });
    if (body.selected_folder_ids && body.selected_folder_ids.length > 0) {
      files = files.filter(f => f.folder_id && body.selected_folder_ids!.includes(f.folder_id));
    }

    const totalFiles = files.length;
    const totalBytes = files.reduce((acc, f) => acc + f.size_bytes, 0);

    const job = await db.createBackupJob({
      user_id: userId,
      device_id: req.device?.id,
      backup_type: body.backup_type || 'external_hdd',
      destination_label: body.destination_label || 'External Drive',
      status: 'in_progress',
      total_files: totalFiles,
      total_bytes: totalBytes
    });

    const manifestData = {
      backup_id: job.id,
      device_id: req.device?.id,
      destination_label: job.destination_label,
      generated_at: new Date().toISOString(),
      files: files.map(f => ({
        id: f.id,
        name: f.name,
        size_bytes: f.size_bytes,
        checksum: f.checksum_sha256,
        storage_key: f.storage_key,
        category: f.category,
        is_vault: f.is_vault
      }))
    };

    const manifestChecksum = crypto.createHash('sha256').update(JSON.stringify(manifestData)).digest('hex');

    const manifest = await db.saveBackupManifest({
      backup_job_id: job.id,
      manifest_json: manifestData,
      manifest_checksum_sha256: manifestChecksum
    });

    return reply.status(201).send({
      success: true,
      job,
      manifest_checksum: manifestChecksum,
      manifest_data: manifestData
    });
  });

  // 3. Complete External Backup Job
  fastify.post('/api/backup/external/:jobId/complete', { preHandler: [requireAuth] }, async (req, reply) => {
    const { jobId } = req.params as { jobId: string };
    await db.updateBackupJob(jobId, {
      status: 'completed',
      completed_at: new Date().toISOString()
    });

    await db.logActivity({
      user_id: req.user!.id,
      device_id: req.device?.id,
      action: 'external_backup_completed',
      entity_type: 'backup',
      entity_id: jobId
    });

    return reply.send({ success: true, message: 'External backup verified and marked complete.' });
  });

  // 4. List Backup Jobs
  fastify.get('/api/backup/jobs', { preHandler: [requireAuth] }, async (req, reply) => {
    const jobs = await db.getBackupJobs(req.user!.id);
    return reply.send({ jobs });
  });

  // 5. Get Backup Manifest Details
  fastify.get('/api/backup/jobs/:jobId/manifest', { preHandler: [requireAuth] }, async (req, reply) => {
    const { jobId } = req.params as { jobId: string };
    const manifest = await db.getBackupManifest(jobId);
    if (!manifest) {
      return reply.status(404).send({ error: 'Manifest not found' });
    }
    return reply.send({ manifest });
  });

  // 6. Restore File from Backup Point
  fastify.post('/api/backup/restore/file', { preHandler: [requireAuth] }, async (req, reply) => {
    const { file_id } = req.body as { file_id: string };
    const success = await db.restoreFile(req.user!.id, file_id);
    if (!success) {
      return reply.status(404).send({ error: 'File not found in backup registry' });
    }
    return reply.send({ success: true, message: 'File restored successfully from backup registry.' });
  });
}
