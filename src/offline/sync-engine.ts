import { localDb, LocalFileMetadata, LocalFolderMetadata, LocalFileBlob } from '../database/dexie.db.js';
import { api, FileItem } from '../services/api.js';

export interface StorageEstimateInfo {
  quota: number;
  usage: number;
  available: number;
  isPersistent: boolean;
}

export interface SyncProgressCallback {
  (progress: {
    status: 'idle' | 'checking_storage' | 'pulling_metadata' | 'downloading_files' | 'pushing_queue' | 'completed' | 'error';
    totalFiles: number;
    syncedFiles: number;
    totalBytes: number;
    downloadedBytes: number;
    currentFileName?: string;
    error?: string;
  }): void;
}

export class SyncEngine {
  private isSyncing = false;
  private listeners: SyncProgressCallback[] = [];

  public subscribe(cb: SyncProgressCallback) {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter(l => l !== cb);
    };
  }

  private notify(data: Parameters<SyncProgressCallback>[0]) {
    this.listeners.forEach(l => l(data));
  }

  // Request Persistent Storage
  public async requestPersistentStorage(): Promise<boolean> {
    if (navigator.storage && navigator.storage.persist) {
      const isPersisted = await navigator.storage.persist();
      return isPersisted;
    }
    return false;
  }

  // Measure Local Storage
  public async getStorageEstimate(): Promise<StorageEstimateInfo> {
    if (navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      const quota = estimate.quota || 0;
      const usage = estimate.usage || 0;
      const isPersistent = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      return {
        quota,
        usage,
        available: Math.max(0, quota - usage),
        isPersistent
      };
    }
    return { quota: 0, usage: 0, available: 0, isPersistent: false };
  }

  // Calculate Checksum of Blob (SHA-256)
  public async calculateBlobSha256(blob: Blob): Promise<string> {
    const buffer = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(digest));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // Full Library Auto-Sync
  public async syncAll(onProgress?: SyncProgressCallback): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;

    if (onProgress) this.subscribe(onProgress);

    try {
      this.notify({
        status: 'checking_storage',
        totalFiles: 0,
        syncedFiles: 0,
        totalBytes: 0,
        downloadedBytes: 0
      });

      // 1. Request persistent storage
      await this.requestPersistentStorage();
      const storageInfo = await this.getStorageEstimate();

      // 2. Push any pending offline operations to backend first
      await this.pushPendingOfflineQueue();

      // 3. Pull library metadata & tombstones from backend
      this.notify({
        status: 'pulling_metadata',
        totalFiles: 0,
        syncedFiles: 0,
        totalBytes: 0,
        downloadedBytes: 0
      });

      const lastSyncTimeRecord = await localDb.settings.get('last_sync_timestamp');
      const pullResult = await api.pullSync(lastSyncTimeRecord?.value);

      // 4. Process Tombstones (Delete removed files locally)
      for (const tombstone of pullResult.tombstones || []) {
        if (tombstone.item_type === 'file') {
          await localDb.files.delete(tombstone.item_id);
          await localDb.fileBlobs.delete(tombstone.item_id);
        } else {
          await localDb.folders.delete(tombstone.item_id);
        }
      }

      // 5. Update local folders metadata
      for (const folder of pullResult.folders || []) {
        await localDb.folders.put({
          id: folder.id,
          user_id: folder.user_id,
          parent_id: folder.parent_id,
          name: folder.name,
          color: folder.color,
          is_vault: folder.is_vault,
          is_favorite: folder.is_favorite,
          is_deleted: folder.is_deleted,
          created_at: folder.created_at,
          updated_at: folder.updated_at
        });
      }

      // 6. Calculate total files and required bytes
      const serverFiles: FileItem[] = pullResult.files || [];
      const totalBytes = serverFiles.reduce((acc, f) => acc + f.size_bytes, 0);

      // Capacity Check: If required bytes exceed browser available storage
      if (storageInfo.quota > 0 && totalBytes > storageInfo.available) {
        console.warn(`Browser storage warning: Required ${totalBytes} bytes, Available: ${storageInfo.available} bytes.`);
      }

      let downloadedBytes = 0;
      let syncedCount = 0;

      this.notify({
        status: 'downloading_files',
        totalFiles: serverFiles.length,
        syncedFiles: 0,
        totalBytes,
        downloadedBytes: 0
      });

      // 7. Download all files into IndexedDB
      for (const file of serverFiles) {
        this.notify({
          status: 'downloading_files',
          totalFiles: serverFiles.length,
          syncedFiles: syncedCount,
          totalBytes,
          downloadedBytes,
          currentFileName: file.name
        });

        // Check if already cached with matching checksum and version
        const cachedBlob = await localDb.fileBlobs.get(file.id);
        const cachedMeta = await localDb.files.get(file.id);

        if (cachedBlob && cachedMeta && cachedBlob.checksum_sha256 === file.checksum_sha256) {
          // File is already offline ready!
          syncedCount++;
          downloadedBytes += file.size_bytes;
          continue;
        }

        // Fetch binary blob
        try {
          const downloadUrl = api.getDownloadUrl(file.id);
          const response = await fetch(downloadUrl, {
            headers: { Authorization: `Bearer ${api.getToken()}` }
          });

          if (!response.ok) {
            console.error(`Failed to download ${file.name} for offline use`);
            continue;
          }

          const blob = await response.blob();
          const verifiedChecksum = await this.calculateBlobSha256(blob);

          // Save blob in IndexedDB
          await localDb.fileBlobs.put({
            file_id: file.id,
            blob,
            size_bytes: blob.size,
            checksum_sha256: verifiedChecksum,
            cached_at: new Date().toISOString()
          });

          // Save local metadata
          await localDb.files.put({
            id: file.id,
            user_id: file.user_id,
            folder_id: file.folder_id,
            name: file.name,
            extension: file.extension,
            mime_type: file.mime_type,
            category: file.category,
            size_bytes: file.size_bytes,
            checksum_sha256: verifiedChecksum,
            storage_key: file.storage_key,
            current_version_num: file.current_version_num,
            is_vault: file.is_vault,
            is_favorite: file.is_favorite,
            is_deleted: file.is_deleted,
            offline_ready: true,
            offline_downloaded_at: new Date().toISOString(),
            created_at: file.created_at,
            updated_at: file.updated_at
          });

          syncedCount++;
          downloadedBytes += file.size_bytes;
        } catch (err) {
          console.error(`Offline sync error for file ${file.name}:`, err);
        }
      }

      // Record last sync timestamp
      await localDb.settings.put({
        key: 'last_sync_timestamp',
        value: pullResult.server_time || new Date().toISOString()
      });

      this.notify({
        status: 'completed',
        totalFiles: serverFiles.length,
        syncedFiles: syncedCount,
        totalBytes,
        downloadedBytes
      });
    } catch (err: any) {
      console.error('Sync failure:', err);
      this.notify({
        status: 'error',
        totalFiles: 0,
        syncedFiles: 0,
        totalBytes: 0,
        downloadedBytes: 0,
        error: err.message || 'Sync failed'
      });
    } finally {
      this.isSyncing = false;
    }
  }

  // Push pending offline operations recorded while offline
  public async pushPendingOfflineQueue(): Promise<void> {
    const pendingOps = await localDb.syncQueue.where('status').equals('pending').toArray();
    if (pendingOps.length === 0) return;

    try {
      const payload = pendingOps.map(op => ({
        operation_id: op.operation_id,
        operation_type: op.operation_type,
        item_id: op.item_id,
        version_num: op.version_num,
        payload: op.payload,
        created_at: op.created_at
      }));

      const res = await api.pushSync(payload);
      if (res.success && res.results) {
        for (const r of res.results) {
          const match = pendingOps.find(o => o.operation_id === r.operation_id);
          if (match && match.id) {
            await localDb.syncQueue.update(match.id, {
              status: r.status === 'completed' ? 'completed' : 'conflicted'
            });
          }
        }
      }
    } catch (err) {
      console.warn('Could not push offline queue to backend (network may be unavailable):', err);
    }
  }

  // Queue an offline operation (e.g. rename, move, delete)
  public async queueOfflineOperation(operationType: any, itemId: string, payload: any, versionNum?: number) {
    const opId = 'op_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
    await localDb.syncQueue.add({
      operation_id: opId,
      operation_type: operationType,
      item_id: itemId,
      version_num: versionNum,
      payload,
      status: 'pending',
      retry_count: 0,
      created_at: new Date().toISOString()
    });

    // Attempt push if online
    if (navigator.onLine) {
      this.pushPendingOfflineQueue().catch(() => {});
    }
  }

  // Retrieve an offline file Blob URL for media players or document preview
  public async getOfflineFileBlobUrl(fileId: string): Promise<string | null> {
    const item = await localDb.fileBlobs.get(fileId);
    if (item && item.blob) {
      return URL.createObjectURL(item.blob);
    }
    return null;
  }
}

export const syncEngine = new SyncEngine();
