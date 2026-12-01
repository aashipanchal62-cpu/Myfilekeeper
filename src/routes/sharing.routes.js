"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sharingRoutes = sharingRoutes;
const crypto_1 = __importDefault(require("crypto"));
const db_js_1 = require("../database/db.js");
const storage_service_js_1 = require("../storage/storage.service.js");
const auth_service_js_1 = require("../authentication/auth.service.js");
const auth_middleware_js_1 = require("../middleware/auth.middleware.js");
async function sharingRoutes(fastify) {
    // 1. Create a Shared Link (User authenticated)
    fastify.post('/api/sharing/create', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const body = req.body;
        if (body.item_type === 'file') {
            const file = await db_js_1.db.getFileById(body.item_id);
            if (!file || file.user_id !== req.user.id) {
                return reply.status(404).send({ error: 'File not found' });
            }
            if (file.is_vault) {
                return reply.status(403).send({ error: 'Security Violation: Private Vault items cannot be shared via public links.' });
            }
        }
        else {
            const folder = await db_js_1.db.getFolderById(body.item_id);
            if (!folder || folder.user_id !== req.user.id) {
                return reply.status(404).send({ error: 'Folder not found' });
            }
            if (folder.is_vault) {
                return reply.status(403).send({ error: 'Security Violation: Private Vault folders cannot be shared.' });
            }
        }
        const shareToken = crypto_1.default.randomBytes(24).toString('base64url');
        const shareTokenHash = crypto_1.default.createHash('sha256').update(shareToken).digest('hex');
        let passwordHash = undefined;
        if (body.password && body.password.trim()) {
            passwordHash = auth_service_js_1.AuthService.hashPassword(body.password.trim());
        }
        let expiresAt = undefined;
        if (body.expires_in_hours && body.expires_in_hours > 0) {
            expiresAt = new Date(Date.now() + body.expires_in_hours * 3600 * 1000).toISOString();
        }
        const sharedLink = await db_js_1.db.createSharedLink({
            user_id: req.user.id,
            item_type: body.item_type,
            item_id: body.item_id,
            share_token: shareToken,
            share_token_hash: shareTokenHash,
            password_hash: passwordHash,
            allow_download: body.allow_download !== false,
            allow_view: body.allow_view !== false,
            expires_at: expiresAt,
            is_revoked: false,
            max_access_count: body.max_access_count
        });
        await db_js_1.db.logActivity({
            user_id: req.user.id,
            device_id: req.device?.id,
            action: 'create_share_link',
            entity_type: body.item_type,
            entity_id: body.item_id,
            details: { has_password: !!passwordHash, expires_at: expiresAt }
        });
        return reply.status(201).send({
            success: true,
            share_id: sharedLink.id,
            share_token: shareToken,
            share_url: `/share/${shareToken}`,
            has_password: !!passwordHash,
            expires_at: expiresAt,
            allow_download: sharedLink.allow_download,
            allow_view: sharedLink.allow_view
        });
    });
    // 2. List Shared Links created by current user
    fastify.get('/api/sharing/list', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const links = await db_js_1.db.getSharedLinksByUser(req.user.id);
        return reply.send({ shared_links: links });
    });
    // 3. Revoke Shared Link
    fastify.delete('/api/sharing/:id', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const { id } = req.params;
        const success = await db_js_1.db.revokeSharedLink(req.user.id, id);
        if (!success) {
            return reply.status(404).send({ error: 'Shared link not found' });
        }
        return reply.send({ success: true, message: 'Shared link revoked immediately' });
    });
    // 4. Guest / Public Access: Resolve Shared Link Metadata
    fastify.get('/api/share/:token', async (req, reply) => {
        const { token } = req.params;
        const tokenHash = crypto_1.default.createHash('sha256').update(token).digest('hex');
        const link = await db_js_1.db.getSharedLinkByTokenHash(tokenHash);
        if (!link || link.is_revoked) {
            return reply.status(404).send({ error: 'This link has expired or been revoked.' });
        }
        if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
            return reply.status(410).send({ error: 'This shared link has expired.' });
        }
        if (link.max_access_count && link.access_count >= link.max_access_count) {
            return reply.status(410).send({ error: 'Maximum access count reached for this link.' });
        }
        let itemDetails = null;
        if (link.item_type === 'file') {
            const file = await db_js_1.db.getFileById(link.item_id);
            if (!file || file.is_deleted || file.is_vault) {
                return reply.status(404).send({ error: 'The shared file is no longer available.' });
            }
            itemDetails = {
                name: file.name,
                extension: file.extension,
                mime_type: file.mime_type,
                size_bytes: file.size_bytes,
                category: file.category
            };
        }
        else {
            const folder = await db_js_1.db.getFolderById(link.item_id);
            if (!folder || folder.is_deleted || folder.is_vault) {
                return reply.status(404).send({ error: 'The shared folder is no longer available.' });
            }
            itemDetails = {
                name: folder.name,
                color: folder.color
            };
        }
        return reply.send({
            valid: true,
            requires_password: !!link.password_hash,
            item_type: link.item_type,
            allow_download: link.allow_download,
            allow_view: link.allow_view,
            expires_at: link.expires_at,
            item: itemDetails
        });
    });
    // 5. Guest / Public Download or View Stream
    fastify.post('/api/share/:token/download', async (req, reply) => {
        const { token } = req.params;
        const body = (req.body || {});
        const tokenHash = crypto_1.default.createHash('sha256').update(token).digest('hex');
        const link = await db_js_1.db.getSharedLinkByTokenHash(tokenHash);
        if (!link || link.is_revoked) {
            return reply.status(404).send({ error: 'This link has expired or been revoked.' });
        }
        if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
            return reply.status(410).send({ error: 'This shared link has expired.' });
        }
        // Check password if required
        if (link.password_hash) {
            if (!body.password || !auth_service_js_1.AuthService.verifyPassword(body.password, link.password_hash)) {
                await db_js_1.db.logSharingAccess({
                    shared_link_id: link.id,
                    ip_address: req.ip || '127.0.0.1',
                    user_agent: req.headers['user-agent'],
                    action: 'auth_failed'
                });
                return reply.status(401).send({ error: 'Incorrect password for this shared link.' });
            }
        }
        if (!link.allow_download) {
            return reply.status(403).send({ error: 'Download permission has not been granted by owner.' });
        }
        if (link.item_type !== 'file') {
            return reply.status(400).send({ error: 'Direct download is currently supported for individual files.' });
        }
        const file = await db_js_1.db.getFileById(link.item_id);
        if (!file || file.is_deleted || file.is_vault) {
            return reply.status(404).send({ error: 'Shared file not found.' });
        }
        // Log access
        await db_js_1.db.logSharingAccess({
            shared_link_id: link.id,
            ip_address: req.ip || '127.0.0.1',
            user_agent: req.headers['user-agent'],
            action: 'download'
        });
        const stream = await storage_service_js_1.storage.getObject(file.storage_key);
        reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
        reply.header('Content-Type', file.mime_type);
        reply.header('Content-Length', file.size_bytes);
        return reply.send(stream);
    });
}
