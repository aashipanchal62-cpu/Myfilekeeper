import Dexie, { type Table } from 'dexie';

export interface LocalFileMetadata {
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
  offline_ready: boolean;
  offline_downloaded_at?: string;
  created_at: string;
  updated_at: string;
}

export interface LocalFolderMetadata {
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

export interface LocalFileBlob {
  file_id: string;
  blob: Blob;
  size_bytes: number;
  checksum_sha256: string;
  cached_at: string;
}

export interface OfflineSyncQueueItem {
  id?: number;
  operation_id: string;
  operation_type: 'create_file' | 'update_file' | 'delete_file' | 'create_folder' | 'rename' | 'move';
  item_id: string;
  version_num?: number;
  payload: any;
  status: 'pending' | 'syncing' | 'conflicted' | 'completed';
  retry_count: number;
  created_at: string;
}

export interface PlaybackProgress {
  file_id: string;
  position_seconds: number;
  duration_seconds: number;
  last_played_at: string;
}

export interface LocalAppSettings {
  key: string;
  value: any;
}

export class MyFileKeeperDexieDB extends Dexie {
  files!: Table<LocalFileMetadata, string>;
  folders!: Table<LocalFolderMetadata, string>;
  fileBlobs!: Table<LocalFileBlob, string>;
  syncQueue!: Table<OfflineSyncQueueItem, number>;
  playbackProgress!: Table<PlaybackProgress, string>;
  settings!: Table<LocalAppSettings, string>;

  constructor() {
    super('MyFileKeeperOfflineDB');
    this.version(1).stores({
      files: 'id, user_id, folder_id, category, is_vault, is_favorite, is_deleted, offline_ready, updated_at',
      folders: 'id, user_id, parent_id, is_vault, is_favorite, is_deleted',
      fileBlobs: 'file_id',
      syncQueue: '++id, operation_id, operation_type, item_id, status, created_at',
      playbackProgress: 'file_id, last_played_at',
      settings: 'key'
    });
  }
}

export const localDb = new MyFileKeeperDexieDB();
