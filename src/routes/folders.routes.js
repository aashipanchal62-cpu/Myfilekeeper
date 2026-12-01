"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.folderRoutes = folderRoutes;
const db_js_1 = require("../database/db.js");
const auth_middleware_js_1 = require("../middleware/auth.middleware.js");
async function folderRoutes(fastify) {
    // List folders
    fastify.get('/api/folders', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const folders = await db_js_1.db.getFolders(req.user.id, false);
        return reply.send({ folders });
    });
    // Create folder
    fastify.post('/api/folders', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const body = req.body;
        if (!body.name || !body.name.trim()) {
            return reply.status(400).send({ error: 'Folder name is required' });
        }
        const folder = await db_js_1.db.createFolder({
            user_id: req.user.id,
            parent_id: body.parent_id === 'root' ? null : (body.parent_id || null),
            name: body.name.trim(),
            color: body.color || '#3B82F6',
            is_vault: false,
            is_favorite: false
        });
        await db_js_1.db.logActivity({
            user_id: req.user.id,
            device_id: req.device?.id,
            action: 'create_folder',
            entity_type: 'folder',
            entity_id: folder.id,
            entity_name: folder.name
        });
        return reply.status(201).send({ success: true, folder });
    });
    // Update folder (rename, move, color)
    fastify.patch('/api/folders/:id', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const { id } = req.params;
        const body = req.body;
        const folder = await db_js_1.db.getFolderById(id);
        if (!folder || folder.user_id !== req.user.id) {
            return reply.status(404).send({ error: 'Folder not found' });
        }
        const updates = {};
        if (body.name)
            updates.name = body.name.trim();
        if (body.parent_id !== undefined)
            updates.parent_id = body.parent_id === 'root' ? null : body.parent_id;
        if (body.color)
            updates.color = body.color;
        if (body.is_favorite !== undefined)
            updates.is_favorite = body.is_favorite;
        const updated = await db_js_1.db.updateFolder(id, updates);
        return reply.send({ success: true, folder: updated });
    });
    // Delete folder
    fastify.delete('/api/folders/:id', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const { id } = req.params;
        const { permanent } = req.query;
        const isPermanent = permanent === 'true';
        const folder = await db_js_1.db.getFolderById(id);
        if (!folder || folder.user_id !== req.user.id) {
            return reply.status(404).send({ error: 'Folder not found' });
        }
        await db_js_1.db.deleteFolder(req.user.id, id, isPermanent);
        await db_js_1.db.logActivity({
            user_id: req.user.id,
            device_id: req.device?.id,
            action: isPermanent ? 'permanent_delete_folder' : 'move_to_trash_folder',
            entity_type: 'folder',
            entity_id: id,
            entity_name: folder.name
        });
        return reply.send({ success: true, message: isPermanent ? 'Folder permanently deleted' : 'Folder moved to Recycle Bin' });
    });
}
