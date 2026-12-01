"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncRoutes = syncRoutes;
const db_js_1 = require("../database/db.js");
const auth_middleware_js_1 = require("../middleware/auth.middleware.js");
async function syncRoutes(fastify) {
    // Sync Pull: Get library state and delta changes
    fastify.get('/api/sync/pull', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const { since } = req.query;
        const userId = req.user.id;
        const deviceId = req.device.id;
        // Active files & folders
        const allFiles = await db_js_1.db.getFiles(userId, { is_vault: false, is_deleted: false });
        const allFolders = await db_js_1.db.getFolders(userId, false);
        const tombstones = await db_js_1.db.getTombstones(userId, since);
        // Delta filtering if `since` is specified
        let deltaFiles = allFiles;
        let deltaFolders = allFolders;
        if (since) {
            deltaFiles = allFiles.filter(f => f.updated_at > since);
            deltaFolders = allFolders.filter(f => f.updated_at > since);
        }
        // Pending sync queue operations originating from other devices
        const pendingRemoteOps = await db_js_1.db.getSyncOperations(userId, deviceId, since);
        return reply.send({
            server_time: new Date().toISOString(),
            files: deltaFiles,
            folders: deltaFolders,
            tombstones,
            pending_remote_ops: pendingRemoteOps,
            total_library_files: allFiles.length,
            total_library_bytes: allFiles.reduce((acc, f) => acc + f.size_bytes, 0)
        });
    });
    // Sync Push: Process offline operations queue from device
    fastify.post('/api/sync/push', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const body = req.body;
        const userId = req.user.id;
        const deviceId = req.device.id;
        const results = [];
        // Check tombstones to ensure deleted files are not resurrected
        const tombstones = await db_js_1.db.getTombstones(userId);
        const tombstonedIds = new Set(tombstones.map(t => t.item_id));
        for (const op of body.operations || []) {
            // 1. If item was tombstoned, reject resurrection
            if (tombstonedIds.has(op.item_id)) {
                results.push({
                    operation_id: op.operation_id,
                    status: 'rejected',
                    details: 'Item was previously deleted on another device (tombstone active).'
                });
                continue;
            }
            // 2. Conflict detection for update_file or rename
            if (op.operation_type === 'update_file') {
                const existing = await db_js_1.db.getFileById(op.item_id);
                if (existing && op.version_num && existing.current_version_num > op.version_num) {
                    // Version conflict!
                    // Fork a conflicted copy with device suffix to preserve both versions
                    const conflictName = `${existing.name.replace(/\.[^/.]+$/, '')} (Conflict from ${req.device?.device_name || 'Device'})${existing.extension}`;
                    const conflictedFile = await db_js_1.db.createFile({
                        user_id: userId,
                        folder_id: existing.folder_id,
                        name: conflictName,
                        extension: existing.extension,
                        mime_type: existing.mime_type,
                        category: existing.category,
                        size_bytes: op.payload.size_bytes || existing.size_bytes,
                        checksum_sha256: op.payload.checksum_sha256 || existing.checksum_sha256,
                        storage_key: op.payload.storage_key || existing.storage_key,
                        current_version_num: 1,
                        is_vault: false,
                        is_favorite: false
                    });
                    results.push({
                        operation_id: op.operation_id,
                        status: 'conflicted',
                        details: { preserved_copy_id: conflictedFile.id, message: 'Conflict detected. Both versions preserved.' }
                    });
                    continue;
                }
            }
            // 3. Process normal operation
            if (op.operation_type === 'create_folder') {
                await db_js_1.db.createFolder({
                    user_id: userId,
                    parent_id: op.payload.parent_id || null,
                    name: op.payload.name,
                    color: op.payload.color || '#3B82F6',
                    is_vault: false,
                    is_favorite: false
                });
            }
            else if (op.operation_type === 'rename') {
                if (op.payload.item_type === 'file') {
                    await db_js_1.db.updateFile(op.item_id, { name: op.payload.new_name });
                }
                else {
                    await db_js_1.db.updateFolder(op.item_id, { name: op.payload.new_name });
                }
            }
            else if (op.operation_type === 'move') {
                if (op.payload.item_type === 'file') {
                    await db_js_1.db.updateFile(op.item_id, { folder_id: op.payload.new_folder_id });
                }
                else {
                    await db_js_1.db.updateFolder(op.item_id, { parent_id: op.payload.new_parent_id });
                }
            }
            else if (op.operation_type === 'delete_file') {
                await db_js_1.db.deleteFile(userId, op.item_id, false);
            }
            // Record sync operation log
            await db_js_1.db.queueSyncOperation({
                user_id: userId,
                device_id: deviceId,
                file_id: op.payload.item_type === 'file' ? op.item_id : null,
                folder_id: op.payload.item_type === 'folder' ? op.item_id : null,
                operation_type: op.operation_type,
                payload: op.payload,
                version_id: op.version_num
            });
            results.push({ operation_id: op.operation_id, status: 'completed' });
        }
        return reply.send({ success: true, results });
    });
}
