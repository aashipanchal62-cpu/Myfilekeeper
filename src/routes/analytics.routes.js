"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsRoutes = analyticsRoutes;
const db_js_1 = require("../database/db.js");
const auth_middleware_js_1 = require("../middleware/auth.middleware.js");
async function analyticsRoutes(fastify) {
    fastify.get('/api/analytics', { preHandler: [auth_middleware_js_1.requireAuth] }, async (req, reply) => {
        const userId = req.user.id;
        const allFiles = await db_js_1.db.getFiles(userId, { is_deleted: false });
        const vaultFiles = await db_js_1.db.getFiles(userId, { is_vault: true, is_deleted: false });
        const trashFiles = await db_js_1.db.getFiles(userId, { is_deleted: true });
        const devices = await db_js_1.db.getDevices(userId);
        const backupJobs = await db_js_1.db.getBackupJobs(userId);
        // Quota & Total Used
        const totalCloudUsedBytes = allFiles.reduce((acc, f) => acc + f.size_bytes, 0);
        const quotaBytes = req.user.storage_quota_bytes;
        const availableQuotaBytes = Math.max(0, quotaBytes - totalCloudUsedBytes);
        // Breakdown by category
        const categories = {
            photos: { bytes: 0, count: 0 },
            videos: { bytes: 0, count: 0 },
            music: { bytes: 0, count: 0 },
            pdf: { bytes: 0, count: 0 },
            documents: { bytes: 0, count: 0 },
            spreadsheets: { bytes: 0, count: 0 },
            presentations: { bytes: 0, count: 0 },
            archives: { bytes: 0, count: 0 },
            vault: { bytes: 0, count: 0 },
            others: { bytes: 0, count: 0 }
        };
        for (const f of allFiles) {
            if (f.is_vault) {
                categories.vault.bytes += f.size_bytes;
                categories.vault.count += 1;
            }
            else {
                const cat = f.category in categories ? f.category : 'others';
                categories[cat].bytes += f.size_bytes;
                categories[cat].count += 1;
            }
        }
        // Largest files (top 10)
        const largestFiles = [...allFiles]
            .filter(f => !f.is_vault)
            .sort((a, b) => b.size_bytes - a.size_bytes)
            .slice(0, 10);
        // Recent files (top 10)
        const recentUploads = [...allFiles]
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, 10);
        // Cloud & External backup sizes
        const cloudBackups = backupJobs.filter(j => j.backup_type === 'cloud_backup' && j.status === 'completed');
        const externalBackups = backupJobs.filter(j => j.backup_type !== 'cloud_backup' && j.status === 'completed');
        return reply.send({
            storage: {
                total_used_bytes: totalCloudUsedBytes,
                quota_bytes: quotaBytes,
                available_quota_bytes: availableQuotaBytes,
                percent_used: Math.round((totalCloudUsedBytes / quotaBytes) * 1000) / 10,
                total_files_count: allFiles.length,
                trash_files_count: trashFiles.length,
                trash_bytes: trashFiles.reduce((acc, f) => acc + f.size_bytes, 0)
            },
            categories,
            largest_files: largestFiles,
            recent_uploads: recentUploads,
            devices_count: devices.length,
            active_devices: devices.filter(d => !d.is_revoked).length,
            backups: {
                total_jobs_count: backupJobs.length,
                cloud_backups_count: cloudBackups.length,
                external_backups_count: externalBackups.length
            }
        });
    });
}
