"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activityRoutes = activityRoutes;
const db_js_1 = require("../database/db.js");
const auth_middleware_js_1 = require("../middleware/auth.middleware.js");
async function activityRoutes(fastify) {
    fastify.get('/api/activity', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const query = req.query;
        const limit = query.limit ? parseInt(query.limit, 10) : 100;
        const logs = await db_js_1.db.getActivityLogs(req.user.id, {
            action: query.action,
            limit
        });
        return reply.send({ logs });
    });
}
