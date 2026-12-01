import Fastify from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import path from 'path';
import fs from 'fs';
import { config } from './config.js';
import { authRoutes } from './routes/auth.routes.js';
import { fileRoutes } from './routes/files.routes.js';
import { folderRoutes } from './routes/folders.routes.js';
import { syncRoutes } from './routes/sync.routes.js';
import { vaultRoutes } from './routes/vault.routes.js';
import { sharingRoutes } from './routes/sharing.routes.js';
import { backupRoutes } from './routes/backup.routes.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { activityRoutes } from './routes/activity.routes.js';

export async function buildServer() {
  const fastify = Fastify({
    logger: false,
    bodyLimit: 50 * 1024 * 1024 // 50MB json body limit
  });

  // Enable CORS
  await fastify.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'X-Requested-With'],
    exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length', 'Content-Disposition', 'ETag']
  });

  // Register Multipart Upload Plugin
  await fastify.register(multipart, {
    limits: {
      fileSize: config.MAX_UPLOAD_SIZE_BYTES, // 10 GB max upload
      files: 10
    }
  });

  // Health check endpoint
  fastify.get('/api/health', async () => {
    return {
      status: 'healthy',
      version: '3.0.0',
      timestamp: new Date().toISOString(),
      storage_driver: config.STORAGE_DRIVER
    };
  });

  // Register Application Modular Routes
  await fastify.register(authRoutes);
  await fastify.register(fileRoutes);
  await fastify.register(folderRoutes);
  await fastify.register(syncRoutes);
  await fastify.register(vaultRoutes);
  await fastify.register(sharingRoutes);
  await fastify.register(backupRoutes);
  await fastify.register(analyticsRoutes);
  await fastify.register(activityRoutes);

  // Serve static frontend build if present
  const frontendDistPath = path.resolve(process.cwd(), '..', 'frontend', 'dist');
  if (fs.existsSync(frontendDistPath)) {
    await fastify.register(fastifyStatic, {
      root: frontendDistPath,
      prefix: '/'
    });

    // SPA fallback
    fastify.setNotFoundHandler((req, reply) => {
      if (!req.raw.url?.startsWith('/api')) {
        return reply.sendFile('index.html');
      }
      reply.status(404).send({ error: 'Endpoint not found' });
    });
  }

  return fastify;
}

async function start() {
  try {
    const server = await buildServer();
    await server.listen({ port: config.PORT, host: config.HOST });
    console.log(`[My File Keeper] Server listening on http://${config.HOST}:${config.PORT}`);
  } catch (err) {
    console.error('Error starting server:', err);
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test' && !process.argv.some(a => a.includes('test'))) {
  start();
}
