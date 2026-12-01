import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface User {
  id: string;
  login_id: string;
  email: string;
  password_hash: string;
  status: 'active' | 'suspended';
  storage_quota_bytes: number;
  created_at: string;
  updated_at: string;
}

export interface Device {
  id: string;
  user_id: string;
  device_name: string;
  device_type: 'desktop' | 'mobile' | 'tablet' | 'browser';
  client_type: 'pwa' | 'browser' | 'tauri_desktop';
  public_key?: string;
  is_revoked: boolean;
  revoked_at?: string;
  registered_at: string;
  last_active_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  device_id: string;
  token_hash: string;
  is_revoked: boolean;
  expires_at: string;
  created_at: string;
}

export interface Folder {
  id: string;
  user_id: string;
  parent_id?: string | null;
  name: string;
  color?: string;
  is_vault: boolean;
  is_favorite: boolean;
  is_deleted: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FileItem {
  id: string;
  user_id: string;
  folder_id?: string | null;
  name: string;
  extension: string;
  mime_type: string;
  category: 'photos' | 'videos' | 'music' | 'pdf' | 'documents' | 'spreadsheets' | 'presentations' | 'archives' | 'others';
  size_bytes: number;
  checksum_sha256: string;
  storage_key: string;
  current_version_num: number;
  is_vault: boolean;
  is_favorite: boolean;
  is_deleted: boolean;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FileVersion {
  id: string;
  file_id: string;
  version_num: number;
  storage_key: string;
  size_bytes: number;
  checksum_sha256: string;
  created_by_device?: string;
  created_at: string;
}

export interface UploadSession {
  id: string;
  user_id: string;
  file_id?: string;
  file_name: string;
  mime_type: string;
  total_size: number;
  chunk_size: number;
  total_chunks: number;
  completed_chunks: number;
  storage_upload_id?: string;
  temp_storage_prefix: string;
  status: 'in_progress' | 'completed' | 'failed' | 'cancelled';
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export interface SyncOperation {
  id: string;
  user_id: string;
  device_id: string;
  file_id?: string | null;
  folder_id?: string | null;
  operation_type: 'create_file' | 'update_file' | 'delete_file' | 'create_folder' | 'rename' | 'move' | 'tombstone';
  payload: any;
  version_id?: number;
  status: 'pending' | 'processing' | 'completed' | 'conflicted' | 'failed';
  retry_count: number;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeletionRecord {
  id: string;
  user_id: string;
  item_type: 'file' | 'folder';
  item_id: string;
  tombstone_hash: string;
  deleted_at: string;
  purge_after: string;
}

export interface VaultMetadata {
  id: string;
  user_id: string;
  encrypted_master_key: string;
  salt: string;
  iv: string;
  kdf_algorithm: string;
  iterations: number;
  recovery_key_envelope: string;
  recovery_salt: string;
  recovery_iv: string;
  is_initialized: boolean;
  auto_lock_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface SharedLink {
  id: string;
  user_id: string;
  item_type: 'file' | 'folder';
  item_id: string;
  share_token: string;
  share_token_hash: string;
  password_hash?: string | null;
  allow_download: boolean;
  allow_view: boolean;
  expires_at?: string | null;
  is_revoked: boolean;
  access_count: number;
  max_access_count?: number | null;
  created_at: string;
}

export interface SharingAccessLog {
  id: string;
  shared_link_id: string;
  ip_address: string;
  user_agent?: string;
  action: 'view' | 'download' | 'auth_failed';
  accessed_at: string;
}

export interface BackupJob {
  id: string;
  user_id: string;
  device_id?: string;
  backup_type: 'cloud_backup' | 'external_hdd' | 'external_ssd' | 'usb_drive';
  destination_label: string;
  status: 'started' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  total_files: number;
  total_bytes: number;
  started_at: string;
  completed_at?: string;
  error_message?: string;
}

export interface BackupManifest {
  id: string;
  backup_job_id: string;
  manifest_json: any;
  manifest_checksum_sha256: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  device_id?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  entity_name?: string;
  details?: any;
  created_at: string;
}

export interface UserSettings {
  user_id: string;
  theme: 'dark' | 'light';
  font_size: 'small' | 'medium' | 'large';
  auto_sync_all: boolean;
  bandwidth_limit_kbps: number;
  notifications_enabled: boolean;
  settings_json: Record<string, any>;
  updated_at: string;
}

export class DatabaseService {
  private dataDir: string;
  private dbPath: string;
  private memory = {
    users: [] as User[],
    devices: [] as Device[],
    sessions: [] as Session[],
    folders: [] as Folder[],
    files: [] as FileItem[],
    file_versions: [] as FileVersion[],
    upload_sessions: [] as UploadSession[],
    sync_operations: [] as SyncOperation[],
    deletion_records: [] as DeletionRecord[],
    vault_metadata: [] as VaultMetadata[],
    shared_links: [] as SharedLink[],
    sharing_access_logs: [] as SharingAccessLog[],
    backup_jobs: [] as BackupJob[],
    backup_manifests: [] as BackupManifest[],
    activity_logs: [] as ActivityLog[],
    user_settings: [] as UserSettings[]
  };

  constructor(dataDir?: string) {
    this.dataDir = dataDir || path.resolve(process.cwd(), 'data');
    this.dbPath = path.join(this.dataDir, 'database.json');
    this.init();
  }

  private init() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    if (fs.existsSync(this.dbPath)) {
      try {
        const raw = fs.readFileSync(this.dbPath, 'utf8');
        const parsed = JSON.parse(raw);
        this.memory = { ...this.memory, ...parsed };
      } catch (err) {
        console.error('Failed to parse database file, initializing empty store', err);
      }
    } else {
      this.save();
    }
  }

  public save() {
    try {
      fs.writeFileSync(this.dbPath, JSON.stringify(this.memory, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist database state:', err);
    }
  }

  // Helper UUID
  public uuid(): string {
    return crypto.randomUUID();
  }

  // Users
  public async createUser(data: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User> {
    const now = new Date().toISOString();
    const user: User = {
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

  public async findUserByEmailOrLogin(identifier: string): Promise<User | undefined> {
    const idLower = identifier.toLowerCase().trim();
    return this.memory.users.find(
      u => u.email.toLowerCase() === idLower || u.login_id.toLowerCase() === idLower
    );
  }

  public async findUserById(id: string): Promise<User | undefined> {
    return this.memory.users.find(u => u.id === id);
  }

  public async updateUserPassword(userId: string, newHash: string): Promise<boolean> {
    const user = await this.findUserById(userId);
    if (!user) return false;
    user.password_hash = newHash;
    user.updated_at = new Date().toISOString();
    this.save();
    return true;
  }

  // Devices
  public async registerDevice(data: Omit<Device, 'id' | 'registered_at' | 'last_active_at' | 'is_revoked'>): Promise<Device> {
    const now = new Date().toISOString();
    const device: Device = {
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

  public async getDevices(userId: string): Promise<Device[]> {
    return this.memory.devices.filter(d => d.user_id === userId);
  }

  public async getDeviceById(deviceId: string): Promise<Device | undefined> {
    return this.memory.devices.find(d => d.id === deviceId);
  }

  public async updateDeviceHeartbeat(deviceId: string): Promise<void> {
    const device = this.memory.devices.find(d => d.id === deviceId);
    if (device) {
      device.last_active_at = new Date().toISOString();
      this.save();
    }
  }

  public async revokeDevice(userId: string, deviceId: string): Promise<boolean> {
    const device = this.memory.devices.find(d => d.id === deviceId && d.user_id === userId);
    if (!device) return false;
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
  public async createSession(data: Omit<Session, 'id' | 'created_at' | 'is_revoked'>): Promise<Session> {
    const session: Session = {
      id: this.uuid(),
      ...data,
      is_revoked: false,
      created_at: new Date().toISOString()
    };
    this.memory.sessions.push(session);
    this.save();
    return session;
  }

  public async getSessionByTokenHash(tokenHash: string): Promise<Session | undefined> {
    return this.memory.sessions.find(s => s.token_hash === tokenHash && !s.is_revoked);
  }

  public async revokeAllUserSessions(userId: string): Promise<void> {
    this.memory.sessions.forEach(s => {
      if (s.user_id === userId) {
        s.is_revoked = true;
      }
    });
    this.save();
  }

  // Folders
  public async createFolder(data: Omit<Folder, 'id' | 'created_at' | 'updated_at' | 'is_deleted'>): Promise<Folder> {
    const now = new Date().toISOString();
    const folder: Folder = {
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

  public async getFolders(userId: string, isVault = false): Promise<Folder[]> {
    return this.memory.folders.filter(f => f.user_id === userId && f.is_vault === isVault && !f.is_deleted);
  }

  public async getFolderById(folderId: string): Promise<Folder | undefined> {
    return this.memory.folders.find(f => f.id === folderId);
  }

  public async updateFolder(folderId: string, updates: Partial<Folder>): Promise<Folder | undefined> {
    const folder = this.memory.folders.find(f => f.id === folderId);
    if (!folder) return undefined;
    Object.assign(folder, updates, { updated_at: new Date().toISOString() });
    this.save();
    return folder;
  }

  public async deleteFolder(userId: string, folderId: string, permanent = false): Promise<boolean> {
    const folder = this.memory.folders.find(f => f.id === folderId && f.user_id === userId);
    if (!folder) return false;
    if (permanent) {
      this.memory.folders = this.memory.folders.filter(f => f.id !== folderId);
      // Create tombstone
      await this.createTombstone(userId, 'folder', folderId);
    } else {
      folder.is_deleted = true;
      folder.deleted_at = new Date().toISOString();
    }
    this.save();
    return true;
  }

  // Files
  public async createFile(data: Omit<FileItem, 'id' | 'created_at' | 'updated_at' | 'is_deleted'>): Promise<FileItem> {
    const now = new Date().toISOString();
    const file: FileItem = {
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

  public async getFiles(userId: string, filter?: { folder_id?: string | null; category?: string; is_vault?: boolean; is_deleted?: boolean; is_favorite?: boolean }): Promise<FileItem[]> {
    return this.memory.files.filter(f => {
      if (f.user_id !== userId) return false;
      const targetVault = filter?.is_vault ?? false;
      if (f.is_vault !== targetVault) return false;
      const targetDeleted = filter?.is_deleted ?? false;
      if (f.is_deleted !== targetDeleted) return false;
      if (filter?.folder_id !== undefined && f.folder_id !== filter.folder_id) return false;
      if (filter?.category && f.category !== filter.category) return false;
      if (filter?.is_favorite !== undefined && f.is_favorite !== filter.is_favorite) return false;
      return true;
    });
  }

  public async getFileById(fileId: string): Promise<FileItem | undefined> {
    return this.memory.files.find(f => f.id === fileId);
  }

  public async updateFile(fileId: string, updates: Partial<FileItem>): Promise<FileItem | undefined> {
    const file = this.memory.files.find(f => f.id === fileId);
    if (!file) return undefined;
    Object.assign(file, updates, { updated_at: new Date().toISOString() });
    this.save();
    return file;
  }

  public async addFileVersion(fileId: string, versionData: Omit<FileVersion, 'id' | 'file_id' | 'created_at'>): Promise<FileVersion> {
    const now = new Date().toISOString();
    const version: FileVersion = {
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

  public async getFileVersions(fileId: string): Promise<FileVersion[]> {
    return this.memory.file_versions.filter(v => v.file_id === fileId).sort((a, b) => b.version_num - a.version_num);
  }

  public async deleteFile(userId: string, fileId: string, permanent = false): Promise<boolean> {
    const file = this.memory.files.find(f => f.id === fileId && f.user_id === userId);
    if (!file) return false;
    if (permanent) {
      this.memory.files = this.memory.files.filter(f => f.id !== fileId);
      this.memory.file_versions = this.memory.file_versions.filter(v => v.file_id !== fileId);
      await this.createTombstone(userId, 'file', fileId);
    } else {
      file.is_deleted = true;
      file.deleted_at = new Date().toISOString();
    }
    this.save();
    return true;
  }

  public async restoreFile(userId: string, fileId: string): Promise<boolean> {
    const file = this.memory.files.find(f => f.id === fileId && f.user_id === userId);
    if (!file) return false;
    file.is_deleted = false;
    file.deleted_at = null;
    file.updated_at = new Date().toISOString();
    this.save();
    return true;
  }

  // Tombstones
  public async createTombstone(userId: string, itemType: 'file' | 'folder', itemId: string): Promise<DeletionRecord> {
    const hash = crypto.createHash('sha256').update(`${userId}:${itemType}:${itemId}:${Date.now()}`).digest('hex');
    const record: DeletionRecord = {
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

  public async getTombstones(userId: string, since?: string): Promise<DeletionRecord[]> {
    return this.memory.deletion_records.filter(r => {
      if (r.user_id !== userId) return false;
      if (since && r.deleted_at <= since) return false;
      return true;
    });
  }

  // Upload Sessions
  public async createUploadSession(data: Omit<UploadSession, 'id' | 'completed_chunks' | 'status' | 'created_at' | 'updated_at'>): Promise<UploadSession> {
    const now = new Date().toISOString();
    const session: UploadSession = {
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

  public async getUploadSession(sessionId: string): Promise<UploadSession | undefined> {
    return this.memory.upload_sessions.find(s => s.id === sessionId);
  }

  public async updateUploadSession(sessionId: string, updates: Partial<UploadSession>): Promise<void> {
    const session = this.memory.upload_sessions.find(s => s.id === sessionId);
    if (session) {
      Object.assign(session, updates, { updated_at: new Date().toISOString() });
      this.save();
    }
  }

  // Vault Metadata
  public async getVaultMetadata(userId: string): Promise<VaultMetadata | undefined> {
    return this.memory.vault_metadata.find(v => v.user_id === userId);
  }

  public async setVaultMetadata(data: Omit<VaultMetadata, 'id' | 'created_at' | 'updated_at'>): Promise<VaultMetadata> {
    const now = new Date().toISOString();
    let meta = this.memory.vault_metadata.find(v => v.user_id === data.user_id);
    if (meta) {
      Object.assign(meta, data, { updated_at: now });
    } else {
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
  public async createSharedLink(data: Omit<SharedLink, 'id' | 'access_count' | 'created_at'>): Promise<SharedLink> {
    const link: SharedLink = {
      id: this.uuid(),
      ...data,
      access_count: 0,
      created_at: new Date().toISOString()
    };
    this.memory.shared_links.push(link);
    this.save();
    return link;
  }

  public async getSharedLinkByTokenHash(tokenHash: string): Promise<SharedLink | undefined> {
    return this.memory.shared_links.find(l => l.share_token_hash === tokenHash && !l.is_revoked);
  }

  public async getSharedLinksByUser(userId: string): Promise<SharedLink[]> {
    return this.memory.shared_links.filter(l => l.user_id === userId && !l.is_revoked);
  }

  public async revokeSharedLink(userId: string, linkId: string): Promise<boolean> {
    const link = this.memory.shared_links.find(l => l.id === linkId && l.user_id === userId);
    if (!link) return false;
    link.is_revoked = true;
    this.save();
    return true;
  }

  public async logSharingAccess(logData: Omit<SharingAccessLog, 'id' | 'accessed_at'>): Promise<void> {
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
  public async createBackupJob(data: Omit<BackupJob, 'id' | 'started_at'>): Promise<BackupJob> {
    const job: BackupJob = {
      id: this.uuid(),
      ...data,
      started_at: new Date().toISOString()
    };
    this.memory.backup_jobs.push(job);
    this.save();
    return job;
  }

  public async getBackupJobs(userId: string): Promise<BackupJob[]> {
    return this.memory.backup_jobs.filter(j => j.user_id === userId).sort((a, b) => b.started_at.localeCompare(a.started_at));
  }

  public async updateBackupJob(jobId: string, updates: Partial<BackupJob>): Promise<void> {
    const job = this.memory.backup_jobs.find(j => j.id === jobId);
    if (job) {
      Object.assign(job, updates);
      this.save();
    }
  }

  public async saveBackupManifest(manifest: Omit<BackupManifest, 'id' | 'created_at'>): Promise<BackupManifest> {
    const rec: BackupManifest = {
      id: this.uuid(),
      ...manifest,
      created_at: new Date().toISOString()
    };
    this.memory.backup_manifests.push(rec);
    this.save();
    return rec;
  }

  public async getBackupManifest(jobId: string): Promise<BackupManifest | undefined> {
    return this.memory.backup_manifests.find(m => m.backup_job_id === jobId);
  }

  // Activity Logs
  public async logActivity(data: Omit<ActivityLog, 'id' | 'created_at'>): Promise<ActivityLog> {
    const log: ActivityLog = {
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

  public async getActivityLogs(userId: string, filter?: { action?: string; limit?: number }): Promise<ActivityLog[]> {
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
  public async getUserSettings(userId: string): Promise<UserSettings> {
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

  public async updateUserSettings(userId: string, updates: Partial<UserSettings>): Promise<UserSettings> {
    const settings = await this.getUserSettings(userId);
    Object.assign(settings, updates, { updated_at: new Date().toISOString() });
    this.save();
    return settings;
  }

  // Sync operations queue
  public async queueSyncOperation(data: Omit<SyncOperation, 'id' | 'status' | 'retry_count' | 'created_at' | 'updated_at'>): Promise<SyncOperation> {
    const now = new Date().toISOString();
    const op: SyncOperation = {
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

  public async getSyncOperations(userId: string, deviceId: string, since?: string): Promise<SyncOperation[]> {
    return this.memory.sync_operations.filter(op => {
      if (op.user_id !== userId) return false;
      // Do not return operations originated from the requesting device
      if (op.device_id === deviceId) return false;
      if (since && op.created_at <= since) return false;
      return true;
    });
  }
}

export const db = new DatabaseService();
