import { FastifyInstance } from 'fastify';
import { db } from '../database/db.js';
import { requireAuth } from '../middleware/auth.middleware.js';

export async function activityRoutes(fastify: FastifyInstance) {
  fastify.get('/api/activity', { preHandler: [requireAuth] }, async (req, reply) => {
    const query = req.query as { action?: string; limit?: string };
    const limit = query.limit ? parseInt(query.limit, 10) : 100;
    const logs = await db.getActivityLogs(req.user!.id, {
      action: query.action,
      limit
    });
    return reply.send({ logs });
  });
}
