"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
const auth_service_js_1 = require("../authentication/auth.service.js");
async function requireAuth(req, reply) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return reply.status(401).send({ error: 'Authentication required. Missing or invalid Bearer token.' });
    }
    const token = authHeader.substring(7).trim();
    const authData = await auth_service_js_1.AuthService.authenticateSession(token);
    if (!authData) {
        return reply.status(401).send({ error: 'Session expired, invalid, or device revoked.' });
    }
    req.user = authData.user;
    req.device = authData.device;
    req.session = authData.session;
}
