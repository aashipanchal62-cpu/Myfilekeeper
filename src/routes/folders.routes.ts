import { FastifyInstance } from 'fastify';
import { db, Folder } from '../database/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';

export async function folderRoutes(fastify: FastifyInstance) {
  // List folders
  fastify.get('/api/folders', { preHandler: [requireAuth] }, async (req, reply) => {
    const folders = await db.getFolders(req.user!.id, false);
    return reply.send({ folders });
  });

  // Create folder
  fastify.post('/api/folders', { preHandler: [requireAuth] }, async (req, reply) => {
    const body = req.body as { name: string; parent_id?: string | null; color?: string };
    if (!body.name || !body.name.trim()) {
      return reply.status(400).send({ error: 'Folder name is required' });
    }

    const folder = await db.createFolder({
      user_id: req.user!.id,
      parent_id: body.parent_id === 'root' ? null : (body.parent_id || null),
      name: body.name.trim(),
      color: body.color || '#3B82F6',
      is_vault: false,
      is_favorite: false
    });

    await db.logActivity({
      user_id: req.user!.id,
      device_id: req.device?.id,
      action: 'create_folder',
      entity_type: 'folder',
      entity_id: folder.id,
      entity_name: folder.name
    });

    return reply.status(201).send({ success: true, folder });
  });

  // Update folder (rename, move, color)
  fastify.patch('/api/folders/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = req.body as { name?: string; parent_id?: string | null; color?: string; is_favorite?: boolean };
    const folder = await db.getFolderById(id);
    if (!folder || folder.user_id !== req.user!.id) {
      return reply.status(404).send({ error: 'Folder not found' });
    }

    const updates: Partial<Folder> = {};
    if (body.name) updates.name = body.name.trim();
    if (body.parent_id !== undefined) updates.parent_id = body.parent_id === 'root' ? null : body.parent_id;
    if (body.color) updates.color = body.color;
    if (body.is_favorite !== undefined) updates.is_favorite = body.is_favorite;

    const updated = await db.updateFolder(id, updates);
    return reply.send({ success: true, folder: updated });
  });

  // Delete folder
  fastify.delete('/api/folders/:id', { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { permanent } = req.query as { permanent?: string };
    const isPermanent = permanent === 'true';

    const folder = await db.getFolderById(id);
    if (!folder || folder.user_id !== req.user!.id) {
      return reply.status(404).send({ error: 'Folder not found' });
    }

    await db.deleteFolder(req.user!.id, id, isPermanent);

    await db.logActivity({
      user_id: req.user!.id,
      device_id: req.device?.id,
      action: isPermanent ? 'permanent_delete_folder' : 'move_to_trash_folder',
      entity_type: 'folder',
      entity_id: id,
      entity_name: folder.name
    });

    return reply.send({ success: true, message: isPermanent ? 'Folder permanently deleted' : 'Folder moved to Recycle Bin' });
  });
}
