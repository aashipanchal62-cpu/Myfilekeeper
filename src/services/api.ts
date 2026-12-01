// My File Keeper API Client Service
export const API_BASE = '/api';

export interface UserProfile {
  id: string;
  login_id: string;
  email: string;
  storage_quota_bytes: number;
  created_at: string;
}

export interface DeviceInfo {
  id: string;
  user_id: string;
  device_name: string;
  device_type: string;
  client_type: string;
  is_revoked: boolean;
  registered_at: string;
  last_active_at: string;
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
  created_at: string;
  updated_at: string;
}

export interface FolderItem {
  id: string;
  user_id: string;
  parent_id?: string | null;
  name: string;
  color?: string;
  is_vault: boolean;
  is_favorite: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

class ApiService {
  private token: string | null = null;

  constructor() {
    this.token = localStorage.getItem('mfk_access_token');
  }

  public setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem('mfk_access_token', token);
    } else {
      localStorage.removeItem('mfk_access_token');
    }
  }

  public getToken(): string | null {
    return this.token;
  }

  private headers(isJson = true): HeadersInit {
    const h: Record<string, string> = {};
    if (isJson) h['Content-Type'] = 'application/json';
    if (this.token) h['Authorization'] = `Bearer ${this.token}`;
    return h;
  }

  // Authentication
  public async register(payload: any) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    this.setToken(data.tokens.accessToken);
    return data;
  }

  public async login(payload: any) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');
    this.setToken(data.tokens.accessToken);
    return data;
  }

  public async getProfile() {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: this.headers()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch user profile');
    return data;
  }

  public async getDevices(): Promise<{ devices: DeviceInfo[] }> {
    const res = await fetch(`${API_BASE}/auth/devices`, { headers: this.headers() });
    return res.json();
  }

  public async revokeDevice(deviceId: string) {
    const res = await fetch(`${API_BASE}/auth/devices/${deviceId}/revoke`, {
      method: 'POST',
      headers: this.headers()
    });
    return res.json();
  }

  // Files
  public async getFiles(filter?: { folder_id?: string | null; category?: string; is_deleted?: boolean; is_favorite?: boolean; search?: string }): Promise<{ files: FileItem[] }> {
    const params = new URLSearchParams();
    if (filter?.folder_id !== undefined) params.append('folder_id', filter.folder_id || 'root');
    if (filter?.category) params.append('category', filter.category);
    if (filter?.is_deleted) params.append('is_deleted', 'true');
    if (filter?.is_favorite) params.append('is_favorite', 'true');
    if (filter?.search) params.append('search', filter.search);

    const res = await fetch(`${API_BASE}/files?${params.toString()}`, { headers: this.headers() });
    if (!res.ok) throw new Error('Failed to load files');
    return res.json();
  }

  public async uploadFile(file: File, folderId?: string | null, onProgress?: (percent: number) => void): Promise<FileItem> {
    // If file is > 10MB, use Chunked Multipart Upload!
    if (file.size > 10 * 1024 * 1024) {
      return this.uploadChunked(file, folderId, onProgress);
    }

    const formData = new FormData();
    formData.append('file', file);
    if (folderId) formData.append('folder_id', folderId);

    const res = await fetch(`${API_BASE}/files/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}` },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.file;
  }

  // Resumable Chunked Multipart Upload
  public async uploadChunked(file: File, folderId?: string | null, onProgress?: (percent: number) => void): Promise<FileItem> {
    const chunkSize = 2 * 1024 * 1024; // 2 MB chunks
    const totalChunks = Math.ceil(file.size / chunkSize);

    // 1. Init
    const initRes = await fetch(`${API_BASE}/files/upload/init`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        filename: file.name,
        total_size: file.size,
        chunk_size: chunkSize,
        mime_type: file.type || 'application/octet-stream',
        folder_id: folderId
      })
    });
    const initData = await initRes.json();
    if (!initRes.ok) throw new Error(initData.error || 'Failed to initialize multipart upload');

    const sessionId = initData.session_id;
    const parts: { partNumber: number; checksum: string }[] = [];

    // 2. Upload Chunks
    for (let partNumber = 1; partNumber <= totalChunks; partNumber++) {
      const start = (partNumber - 1) * chunkSize;
      const end = Math.min(start + chunkSize, file.size);
      const chunkBlob = file.slice(start, end);

      const chunkForm = new FormData();
      chunkForm.append('session_id', sessionId);
      chunkForm.append('part_number', String(partNumber));
      chunkForm.append('file', chunkBlob, file.name);

      const chunkRes = await fetch(`${API_BASE}/files/upload/chunk`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}` },
        body: chunkForm
      });
      const chunkData = await chunkRes.json();
      if (!chunkRes.ok) throw new Error(chunkData.error || `Chunk ${partNumber} failed`);

      parts.push({ partNumber, checksum: chunkData.checksum });
      if (onProgress) {
        onProgress(Math.round((partNumber / totalChunks) * 100));
      }
    }

    // 3. Complete
    const completeRes = await fetch(`${API_BASE}/files/upload/complete`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        session_id: sessionId,
        parts,
        folder_id: folderId
      })
    });
    const completeData = await completeRes.json();
    if (!completeRes.ok) throw new Error(completeData.error || 'Failed to complete multipart upload');

    return completeData.file;
  }

  public getDownloadUrl(fileId: string): string {
    const t = this.token ? `?token=${encodeURIComponent(this.token)}` : '';
    return `${API_BASE}/files/${fileId}/download${t}`;
  }

  public getStreamUrl(fileId: string): string {
    const t = this.token ? `?token=${encodeURIComponent(this.token)}` : '';
    return `${API_BASE}/files/${fileId}/stream${t}`;
  }

  public async updateFile(id: string, updates: { name?: string; folder_id?: string | null; is_favorite?: boolean }) {
    const res = await fetch(`${API_BASE}/files/${id}`, {
      method: 'PATCH',
      headers: this.headers(),
      body: JSON.stringify(updates)
    });
    return res.json();
  }

  public async deleteFile(id: string, permanent = false) {
    const res = await fetch(`${API_BASE}/files/${id}?permanent=${permanent}`, {
      method: 'DELETE',
      headers: this.headers()
    });
    return res.json();
  }

  public async restoreFile(id: string) {
    const res = await fetch(`${API_BASE}/files/${id}/restore`, {
      method: 'POST',
      headers: this.headers()
    });
    return res.json();
  }

  // Folders
  public async getFolders(): Promise<{ folders: FolderItem[] }> {
    const res = await fetch(`${API_BASE}/folders`, { headers: this.headers() });
    return res.json();
  }

  public async createFolder(name: string, parentId?: string | null, color?: string): Promise<{ folder: FolderItem }> {
    const res = await fetch(`${API_BASE}/folders`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ name, parent_id: parentId, color })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create folder');
    return data;
  }

  public async deleteFolder(id: string, permanent = false) {
    const res = await fetch(`${API_BASE}/folders/${id}?permanent=${permanent}`, {
      method: 'DELETE',
      headers: this.headers()
    });
    return res.json();
  }

  // Sync
  public async pullSync(since?: string) {
    const url = since ? `${API_BASE}/sync/pull?since=${encodeURIComponent(since)}` : `${API_BASE}/sync/pull`;
    const res = await fetch(url, { headers: this.headers() });
    return res.json();
  }

  public async pushSync(operations: any[]) {
    const res = await fetch(`${API_BASE}/sync/push`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ operations })
    });
    return res.json();
  }

  // Vault
  public async getVaultMeta() {
    const res = await fetch(`${API_BASE}/vault/meta`, { headers: this.headers() });
    return res.json();
  }

  public async setupVault(payload: any) {
    const res = await fetch(`${API_BASE}/vault/setup`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload)
    });
    return res.json();
  }

  public async getVaultFiles(): Promise<{ files: FileItem[] }> {
    const res = await fetch(`${API_BASE}/vault/files`, { headers: this.headers() });
    return res.json();
  }

  public async uploadVaultFile(encryptedBlob: Blob, filename: string): Promise<FileItem> {
    const formData = new FormData();
    formData.append('file', encryptedBlob, filename);

    const res = await fetch(`${API_BASE}/vault/files`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}` },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Vault file upload failed');
    return data.file;
  }

  public async downloadVaultFileBlob(fileId: string): Promise<Blob> {
    const res = await fetch(`${API_BASE}/vault/files/${fileId}/download`, {
      headers: { Authorization: `Bearer ${this.token}` }
    });
    if (!res.ok) throw new Error('Failed to download encrypted file');
    return res.blob();
  }

  // Sharing
  public async createSharedLink(payload: { item_type: 'file' | 'folder'; item_id: string; password?: string; allow_download?: boolean; expires_in_hours?: number }) {
    const res = await fetch(`${API_BASE}/sharing/create`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(payload)
    });
    return res.json();
  }

  public async getSharedLinks() {
    const res = await fetch(`${API_BASE}/sharing/list`, { headers: this.headers() });
    return res.json();
  }

  public async revokeSharedLink(linkId: string) {
    const res = await fetch(`${API_BASE}/sharing/${linkId}`, {
      method: 'DELETE',
      headers: this.headers()
    });
    return res.json();
  }

  // Guest Shared Access
  public async resolveSharedLink(token: string) {
    const res = await fetch(`${API_BASE}/share/${token}`);
    return res.json();
  }

  public async downloadSharedFile(token: string, password?: string): Promise<Blob> {
    const res = await fetch(`${API_BASE}/share/${token}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Download failed');
    }
    return res.blob();
  }

  // Backup
  public async startCloudBackup() {
    const res = await fetch(`${API_BASE}/backup/cloud/start`, {
      method: 'POST',
      headers: this.headers()
    });
    return res.json();
  }

  public async generateExternalManifest(destinationLabel: string) {
    const res = await fetch(`${API_BASE}/backup/external/manifest`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ destination_label: destinationLabel })
    });
    return res.json();
  }

  public async completeExternalBackup(jobId: string) {
    const res = await fetch(`${API_BASE}/backup/external/${jobId}/complete`, {
      method: 'POST',
      headers: this.headers()
    });
    return res.json();
  }

  public async getBackupJobs() {
    const res = await fetch(`${API_BASE}/backup/jobs`, { headers: this.headers() });
    return res.json();
  }

  // Analytics & Activity
  public async getAnalytics() {
    const res = await fetch(`${API_BASE}/analytics`, { headers: this.headers() });
    return res.json();
  }

  public async getActivityLogs(action?: string) {
    const url = action ? `${API_BASE}/activity?action=${action}` : `${API_BASE}/activity`;
    const res = await fetch(url, { headers: this.headers() });
    return res.json();
  }
}

export const api = new ApiService();
