"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = exports.DatabaseService = void 0;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
class DatabaseService {
    dataDir;
    dbPath;
    memory = {
        users: [],
        devices: [],
        sessions: [],
        folders: [],
        files: [],
        file_versions: [],
        upload_sessions: [],
        sync_operations: [],
        deletion_records: [],
        vault_metadata: [],
        shared_links: [],
        sharing_access_logs: [],
        backup_jobs: [],
        backup_manifests: [],
        activity_logs: [],
        user_settings: []
    };
    constructor(dataDir) {
        this.dataDir = dataDir || path_1.default.resolve(process.cwd(), 'data');
        this.dbPath = path_1.default.join(this.dataDir, 'database.json');
        this.init();
    }
    init() {
        if (!fs_1.default.existsSync(this.dataDir)) {
            fs_1.default.mkdirSync(this.dataDir, { recursive: true });
        }
        if (fs_1.default.existsSync(this.dbPath)) {
            try {
                const raw = fs_1.default.readFileSync(this.dbPath, 'utf8');
                const parsed = JSON.parse(raw);
                this.memory = { ...this.memory, ...parsed };
            }
            catch (err) {
                console.error('Failed to parse database file, initializing empty store', err);
            }
        }
        else {
            this.save();
        }
    }
    save() {
        try {
            fs_1.default.writeFileSync(this.dbPath, JSON.stringify(this.memory, null, 2), 'utf8');
        }
        catch (err) {
            console.error('Failed to persist database state:', err);
        }
    }
    // Helper UUID
    uuid() {
        return crypto_1.default.randomUUID();
    }
    // Users
    async createUser(data) {
        const now = new Date().toISOString();
        const user = {
            id: this.uuid(),
            ...data,
            created_at: now,
            updated_at: now
        };
        this.memory.users.push(user);
        // Initialize default user settings
        this.memory.user_settings.push({
            user_id: user.id,
            theme: 'dark',
            font_size: 'medium',
            auto_sync_all: true,
            bandwidth_limit_kbps: 0,
            notifications_enabled: true,
            settings_json: {},
            updated_at: now
        });
        this.save();
        return user;
    }
    async findUserByEmailOrLogin(identifier) {
        const idLower = identifier.toLowerCase().trim();
        return this.memory.users.find(u => u.email.toLowerCase() === idLower || u.login_id.toLowerCase() === idLower);
    }
    async findUserById(id) {
        return this.memory.users.find(u => u.id === id);
    }
    async updateUserPassword(userId, newHash) {
        const user = await this.findUserById(userId);
        if (!user)
            return false;
        user.password_hash = newHash;
        user.updated_at = new Date().toISOString();
        this.save();
        return true;
    }
    // Devices
    async registerDevice(data) {
        const now = new Date().toISOString();
        const device = {
            id: this.uuid(),
            ...data,
            is_revoked: false,
            registered_at: now,
            last_active_at: now
        };
        this.memory.devices.push(device);
        this.save();
        return device;
    }
    async getDevices(userId) {
        return this.memory.devices.filter(d => d.user_id === userId);
    }
    async getDeviceById(deviceId) {
        return this.memory.devices.find(d => d.id === deviceId);
    }
    async updateDeviceHeartbeat(deviceId) {
        const device = this.memory.devices.find(d => d.id === deviceId);
        if (device) {
            device.last_active_at = new Date().toISOString();
            this.save();
        }
    }
    async revokeDevice(userId, deviceId) {
        const device = this.memory.devices.find(d => d.id === deviceId && d.user_id === userId);
        if (!device)
            return false;
        device.is_revoked = true;
        device.revoked_at = new Date().toISOString();
        // Revoke all active sessions for this device
        this.memory.sessions.forEach(s => {
            if (s.device_id === deviceId) {
                s.is_revoked = true;
            }
        });
        this.save();
        return true;
    }
    // Sessions
    async createSession(data) {
        const session = {
            id: this.uuid(),
            ...data,
            is_revoked: false,
            created_at: new Date().toISOString()
        };
        this.memory.sessions.push(session);
        this.save();
        return session;
    }
    async getSessionByTokenHash(tokenHash) {
        return this.memory.sessions.find(s => s.token_hash === tokenHash && !s.is_revoked);
    }
    async revokeAllUserSessions(userId) {
        this.memory.sessions.forEach(s => {
            if (s.user_id === userId) {
                s.is_revoked = true;
            }
        });
        this.save();
    }
    // Folders
    async createFolder(data) {
        const now = new Date().toISOString();
        const folder = {
            id: this.uuid(),
            ...data,
            is_deleted: false,
            created_at: now,
            updated_at: now
        };
        this.memory.folders.push(folder);
        this.save();
        return folder;
    }
    async getFolders(userId, isVault = false) {
        return this.memory.folders.filter(f => f.user_id === userId && f.is_vault === isVault && !f.is_deleted);
    }
    async getFolderById(folderId) {
        return this.memory.folders.find(f => f.id === folderId);
    }
    async updateFolder(folderId, updates) {
        const folder = this.memory.folders.find(f => f.id === folderId);
        if (!folder)
            return undefined;
        Object.assign(folder, updates, { updated_at: new Date().toISOString() });
        this.save();
        return folder;
    }
    async deleteFolder(userId, folderId, permanent = false) {
        const folder = this.memory.folders.find(f => f.id === folderId && f.user_id === userId);
        if (!folder)
            return false;
        if (permanent) {
            this.memory.folders = this.memory.folders.filter(f => f.id !== folderId);
            // Create tombstone
            await this.createTombstone(userId, 'folder', folderId);
        }
        else {
            folder.is_deleted = true;
            folder.deleted_at = new Date().toISOString();
        }
        this.save();
        return true;
    }
    // Files
    async createFile(data) {
        const now = new Date().toISOString();
        const file = {
            id: this.uuid(),
            ...data,
            is_deleted: false,
            created_at: now,
            updated_at: now
        };
        this.memory.files.push(file);
        // Create version 1 record
        this.memory.file_versions.push({
            id: this.uuid(),
            file_id: file.id,
            version_num: file.current_version_num,
            storage_key: file.storage_key,
            size_bytes: file.size_bytes,
            checksum_sha256: file.checksum_sha256,
            created_at: now
        });
        this.save();
        return file;
    }
    async getFiles(userId, filter) {
        return this.memory.files.filter(f => {
            if (f.user_id !== userId)
                return false;
            const targetVault = filter?.is_vault ?? false;
            if (f.is_vault !== targetVault)
                return false;
            const targetDeleted = filter?.is_deleted ?? false;
            if (f.is_deleted !== targetDeleted)
                return false;
            if (filter?.folder_id !== undefined && f.folder_id !== filter.folder_id)
                return false;
            if (filter?.category && f.category !== filter.category)
                return false;
            if (filter?.is_favorite !== undefined && f.is_favorite !== filter.is_favorite)
                return false;
            return true;
        });
    }
    async getFileById(fileId) {
        return this.memory.files.find(f => f.id === fileId);
    }
    async updateFile(fileId, updates) {
        const file = this.memory.files.find(f => f.id === fileId);
        if (!file)
            return undefined;
        Object.assign(file, updates, { updated_at: new Date().toISOString() });
        this.save();
        return file;
    }
    async addFileVersion(fileId, versionData) {
        const now = new Date().toISOString();
        const version = {
            id: this.uuid(),
            file_id: fileId,
            ...versionData,
            created_at: now
        };
        this.memory.file_versions.push(version);
        const file = this.memory.files.find(f => f.id === fileId);
        if (file) {
            file.current_version_num = version.version_num;
            file.storage_key = version.storage_key;
            file.size_bytes = version.size_bytes;
            file.checksum_sha256 = version.checksum_sha256;
            file.updated_at = now;
        }
        this.save();
        return version;
    }
    async getFileVersions(fileId) {
        return this.memory.file_versions.filter(v => v.file_id === fileId).sort((a, b) => b.version_num - a.version_num);
    }
    async deleteFile(userId, fileId, permanent = false) {
        const file = this.memory.files.find(f => f.id === fileId && f.user_id === userId);
        if (!file)
            return false;
        if (permanent) {
            this.memory.files = this.memory.files.filter(f => f.id !== fileId);
            this.memory.file_versions = this.memory.file_versions.filter(v => v.file_id !== fileId);
            await this.createTombstone(userId, 'file', fileId);
        }
        else {
            file.is_deleted = true;
            file.deleted_at = new Date().toISOString();
        }
        this.save();
        return true;
    }
    async restoreFile(userId, fileId) {
        const file = this.memory.files.find(f => f.id === fileId && f.user_id === userId);
        if (!file)
            return false;
        file.is_deleted = false;
        file.deleted_at = null;
        file.updated_at = new Date().toISOString();
        this.save();
        return true;
    }
    // Tombstones
    async createTombstone(userId, itemType, itemId) {
        const hash = crypto_1.default.createHash('sha256').update(`${userId}:${itemType}:${itemId}:${Date.now()}`).digest('hex');
        const record = {
            id: this.uuid(),
            user_id: userId,
            item_type: itemType,
            item_id: itemId,
            tombstone_hash: hash,
            deleted_at: new Date().toISOString(),
            purge_after: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        };
        this.memory.deletion_records.push(record);
        this.save();
        return record;
    }
    async getTombstones(userId, since) {
        return this.memory.deletion_records.filter(r => {
            if (r.user_id !== userId)
                return false;
            if (since && r.deleted_at <= since)
                return false;
            return true;
        });
    }
    // Upload Sessions
    async createUploadSession(data) {
        const now = new Date().toISOString();
        const session = {
            id: this.uuid(),
            ...data,
            completed_chunks: 0,
            status: 'in_progress',
            created_at: now,
            updated_at: now
        };
        this.memory.upload_sessions.push(session);
        this.save();
        return session;
    }
    async getUploadSession(sessionId) {
        return this.memory.upload_sessions.find(s => s.id === sessionId);
    }
    async updateUploadSession(sessionId, updates) {
        const session = this.memory.upload_sessions.find(s => s.id === sessionId);
        if (session) {
            Object.assign(session, updates, { updated_at: new Date().toISOString() });
            this.save();
        }
    }
    // Vault Metadata
    async getVaultMetadata(userId) {
        return this.memory.vault_metadata.find(v => v.user_id === userId);
    }
    async setVaultMetadata(data) {
        const now = new Date().toISOString();
        let meta = this.memory.vault_metadata.find(v => v.user_id === data.user_id);
        if (meta) {
            Object.assign(meta, data, { updated_at: now });
        }
        else {
            meta = {
                id: this.uuid(),
                ...data,
                created_at: now,
                updated_at: now
            };
            this.memory.vault_metadata.push(meta);
        }
        this.save();
        return meta;
    }
    // Shared Links
    async createSharedLink(data) {
        const link = {
            id: this.uuid(),
            ...data,
            access_count: 0,
            created_at: new Date().toISOString()
        };
        this.memory.shared_links.push(link);
        this.save();
        return link;
    }
    async getSharedLinkByTokenHash(tokenHash) {
        return this.memory.shared_links.find(l => l.share_token_hash === tokenHash && !l.is_revoked);
    }
    async getSharedLinksByUser(userId) {
        return this.memory.shared_links.filter(l => l.user_id === userId && !l.is_revoked);
    }
    async revokeSharedLink(userId, linkId) {
        const link = this.memory.shared_links.find(l => l.id === linkId && l.user_id === userId);
        if (!link)
            return false;
        link.is_revoked = true;
        this.save();
        return true;
    }
    async logSharingAccess(logData) {
        this.memory.sharing_access_logs.push({
            id: this.uuid(),
            ...logData,
            accessed_at: new Date().toISOString()
        });
        const link = this.memory.shared_links.find(l => l.id === logData.shared_link_id);
        if (link) {
            link.access_count++;
        }
        this.save();
    }
    // Backup Jobs
    async createBackupJob(data) {
        const job = {
            id: this.uuid(),
            ...data,
            started_at: new Date().toISOString()
        };
        this.memory.backup_jobs.push(job);
        this.save();
        return job;
    }
    async getBackupJobs(userId) {
        return this.memory.backup_jobs.filter(j => j.user_id === userId).sort((a, b) => b.started_at.localeCompare(a.started_at));
    }
    async updateBackupJob(jobId, updates) {
        const job = this.memory.backup_jobs.find(j => j.id === jobId);
        if (job) {
            Object.assign(job, updates);
            this.save();
        }
    }
    async saveBackupManifest(manifest) {
        const rec = {
            id: this.uuid(),
            ...manifest,
            created_at: new Date().toISOString()
        };
        this.memory.backup_manifests.push(rec);
        this.save();
        return rec;
    }
    async getBackupManifest(jobId) {
        return this.memory.backup_manifests.find(m => m.backup_job_id === jobId);
    }
    // Activity Logs
    async logActivity(data) {
        const log = {
            id: this.uuid(),
            ...data,
            created_at: new Date().toISOString()
        };
        this.memory.activity_logs.push(log);
        // keep recent 5000 logs
        if (this.memory.activity_logs.length > 5000) {
            this.memory.activity_logs.shift();
        }
        this.save();
        return log;
    }
    async getActivityLogs(userId, filter) {
        let logs = this.memory.activity_logs.filter(l => l.user_id === userId);
        if (filter?.action) {
            logs = logs.filter(l => l.action === filter.action);
        }
        logs.sort((a, b) => b.created_at.localeCompare(a.created_at));
        if (filter?.limit) {
            logs = logs.slice(0, filter.limit);
        }
        return logs;
    }
    // User Settings
    async getUserSettings(userId) {
        let settings = this.memory.user_settings.find(s => s.user_id === userId);
        if (!settings) {
            settings = {
                user_id: userId,
                theme: 'dark',
                font_size: 'medium',
                auto_sync_all: true,
                bandwidth_limit_kbps: 0,
                notifications_enabled: true,
                settings_json: {},
                updated_at: new Date().toISOString()
            };
            this.memory.user_settings.push(settings);
            this.save();
        }
        return settings;
    }
    async updateUserSettings(userId, updates) {
        const settings = await this.getUserSettings(userId);
        Object.assign(settings, updates, { updated_at: new Date().toISOString() });
        this.save();
        return settings;
    }
    // Sync operations queue
    async queueSyncOperation(data) {
        const now = new Date().toISOString();
        const op = {
            id: this.uuid(),
            ...data,
            status: 'pending',
            retry_count: 0,
            created_at: now,
            updated_at: now
        };
        this.memory.sync_operations.push(op);
        this.save();
        return op;
    }
    async getSyncOperations(userId, deviceId, since) {
        return this.memory.sync_operations.filter(op => {
            if (op.user_id !== userId)
                return false;
            // Do not return operations originated from the requesting device
            if (op.device_id === deviceId)
                return false;
            if (since && op.created_at <= since)
                return false;
            return true;
        });
    }
}
exports.DatabaseService = DatabaseService;
exports.db = new DatabaseService();
