import { FastifyRequest, FastifyReply } from 'fastify';
import { AuthService } from '../authentication/auth.service.js';
import { User, Device, Session } from '../database/db.js';

declare module 'fastify' {
  interface FastifyRequest {
    user?: User;
    device?: Device;
    session?: Session;
  }
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization;
  const queryToken = (req.query as { token?: string } | undefined)?.token;

  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (queryToken) {
    token = queryToken.trim();
  }

  if (!token) {
    return reply.status(401).send({ error: 'Authentication required. Missing or invalid Bearer token.' });
  }

  const authData = await AuthService.authenticateSession(token);

  if (!authData) {
    return reply.status(401).send({ error: 'Session expired, invalid, or device revoked.' });
  }

  req.user = authData.user;
  req.device = authData.device;
  req.session = authData.session;
}
