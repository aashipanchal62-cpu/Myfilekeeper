"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildServer = buildServer;
const fastify_1 = __importDefault(require("fastify"));
const cors_1 = __importDefault(require("@fastify/cors"));
const multipart_1 = __importDefault(require("@fastify/multipart"));
const static_1 = __importDefault(require("@fastify/static"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const config_js_1 = require("./config.js");
const auth_routes_js_1 = require("./routes/auth.routes.js");
const files_routes_js_1 = require("./routes/files.routes.js");
const folders_routes_js_1 = require("./routes/folders.routes.js");
const sync_routes_js_1 = require("./routes/sync.routes.js");
const vault_routes_js_1 = require("./routes/vault.routes.js");
const sharing_routes_js_1 = require("./routes/sharing.routes.js");
const backup_routes_js_1 = require("./routes/backup.routes.js");
const analytics_routes_js_1 = require("./routes/analytics.routes.js");
const activity_routes_js_1 = require("./routes/activity.routes.js");
async function buildServer() {
    const fastify = (0, fastify_1.default)({
        logger: false,
        bodyLimit: 50 * 1024 * 1024 // 50MB json body limit
    });
    // Enable CORS
    await fastify.register(cors_1.default, {
        origin: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'X-Requested-With'],
        exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length', 'Content-Disposition', 'ETag']
    });
    // Register Multipart Upload Plugin
    await fastify.register(multipart_1.default, {
        limits: {
            fileSize: config_js_1.config.MAX_UPLOAD_SIZE_BYTES, // 10 GB max upload
            files: 10
        }
    });
    // Health check endpoint
    fastify.get('/api/health', async () => {
        return {
            status: 'healthy',
            version: '3.0.0',
            timestamp: new Date().toISOString(),
            storage_driver: config_js_1.config.STORAGE_DRIVER
        };
    });
    // Register Application Modular Routes
    await fastify.register(auth_routes_js_1.authRoutes);
    await fastify.register(files_routes_js_1.fileRoutes);
    await fastify.register(folders_routes_js_1.folderRoutes);
    await fastify.register(sync_routes_js_1.syncRoutes);
    await fastify.register(vault_routes_js_1.vaultRoutes);
    await fastify.register(sharing_routes_js_1.sharingRoutes);
    await fastify.register(backup_routes_js_1.backupRoutes);
    await fastify.register(analytics_routes_js_1.analyticsRoutes);
    await fastify.register(activity_routes_js_1.activityRoutes);
    // Serve static frontend build if present
    const frontendDistPath = path_1.default.resolve(process.cwd(), '..', 'frontend', 'dist');
    if (fs_1.default.existsSync(frontendDistPath)) {
        await fastify.register(static_1.default, {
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
        await server.listen({ port: config_js_1.config.PORT, host: config_js_1.config.HOST });
        console.log(`[My File Keeper] Server listening on http://${config_js_1.config.HOST}:${config_js_1.config.PORT}`);
    }
    catch (err) {
        console.error('Error starting server:', err);
        process.exit(1);
    }
}
if (process.env.NODE_ENV !== 'test') {
    start();
}
