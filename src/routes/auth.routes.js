"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRoutes = authRoutes;
const auth_service_js_1 = require("../authentication/auth.service.js");
const db_js_1 = require("../database/db.js");
const auth_middleware_js_1 = require("../middleware/auth.middleware.js");
async function authRoutes(fastify) {
    // Register
    fastify.post('/api/auth/register', async (req, reply) => {
        try {
            const body = req.body;
            if (!body.email || !body.password || !body.login_id) {
                return reply.status(400).send({ error: 'Email, Login ID, and Password are required.' });
            }
            if (body.password.length < 6) {
                return reply.status(400).send({ error: 'Password must be at least 6 characters.' });
            }
            const result = await auth_service_js_1.AuthService.register({
                login_id: body.login_id,
                email: body.email,
                password: body.password,
                device_name: body.device_name || 'My Device',
                device_type: body.device_type || 'desktop',
                client_type: body.client_type || 'pwa',
                public_key: body.public_key
            });
            return reply.status(201).send({
                success: true,
                user: {
                    id: result.user.id,
                    login_id: result.user.login_id,
                    email: result.user.email,
                    storage_quota_bytes: result.user.storage_quota_bytes
                },
                device: result.device,
                tokens: result.tokens
            });
        }
        catch (err) {
            return reply.status(400).send({ error: err.message || 'Registration failed' });
        }
    });
    // Login
    fastify.post('/api/auth/login', async (req, reply) => {
        try {
            const body = req.body;
            if (!body.identifier || !body.password) {
                return reply.status(400).send({ error: 'Identifier (Email or Login ID) and Password are required.' });
            }
            const result = await auth_service_js_1.AuthService.login({
                identifier: body.identifier,
                password: body.password,
                device_id: body.device_id,
                device_name: body.device_name,
                device_type: body.device_type,
                client_type: body.client_type,
                public_key: body.public_key
            });
            return reply.send({
                success: true,
                user: {
                    id: result.user.id,
                    login_id: result.user.login_id,
                    email: result.user.email,
                    storage_quota_bytes: result.user.storage_quota_bytes
                },
                device: result.device,
                tokens: result.tokens
            });
        }
        catch (err) {
            return reply.status(401).send({ error: err.message || 'Invalid credentials' });
        }
    });
    // Get current user profile and active device
    fastify.get('/api/auth/me', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const user = req.user;
        const device = req.device;
        const settings = await db_js_1.db.getUserSettings(user.id);
        return reply.send({
            user: {
                id: user.id,
                login_id: user.login_id,
                email: user.email,
                storage_quota_bytes: user.storage_quota_bytes,
                created_at: user.created_at
            },
            device,
            settings
        });
    });
    // List all registered devices
    fastify.get('/api/auth/devices', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const devices = await db_js_1.db.getDevices(req.user.id);
        return reply.send({ devices });
    });
    // Revoke device
    fastify.post('/api/auth/devices/:id/revoke', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const { id } = req.params;
        const success = await db_js_1.db.revokeDevice(req.user.id, id);
        if (!success) {
            return reply.status(404).send({ error: 'Device not found or does not belong to you.' });
        }
        await db_js_1.db.logActivity({
            user_id: req.user.id,
            device_id: req.device?.id,
            action: 'device_revoked',
            entity_type: 'device',
            entity_id: id,
            details: { revokedDeviceId: id }
        });
        return reply.send({ success: true, message: 'Device revoked successfully.' });
    });
    // Logout from all devices
    fastify.post('/api/auth/logout-all', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        await db_js_1.db.revokeAllUserSessions(req.user.id);
        return reply.send({ success: true, message: 'Logged out of all sessions successfully.' });
    });
    // Update settings
    fastify.patch('/api/auth/settings', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const updates = req.body;
        const settings = await db_js_1.db.updateUserSettings(req.user.id, updates);
        return reply.send({ success: true, settings });
    });
}
