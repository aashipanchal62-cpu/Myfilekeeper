import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  HardDrive,
  Wifi,
  WifiOff,
  CheckCircle,
  AlertTriangle,
  Clock,
  Layers,
  FileText
} from 'lucide-react';
import { syncEngine, StorageEstimateInfo } from '../offline/sync-engine.js';
import { localDb, LocalFileMetadata, OfflineSyncQueueItem } from '../database/dexie.db.js';

interface OfflineSyncPageProps {
  isOnline: boolean;
  totalCloudFiles: number;
  autoSyncEnabled: boolean;
  onToggleAutoSync: () => void;
}

export const OfflineSyncPage: React.FC<OfflineSyncPageProps> = ({
  isOnline,
  totalCloudFiles,
  autoSyncEnabled,
  onToggleAutoSync
}) => {
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo>({ quota: 0, usage: 0, available: 0, isPersistent: false });
  const [offlineFiles, setOfflineFiles] = useState<LocalFileMetadata[]>([]);
  const [pendingOps, setPendingOps] = useState<OfflineSyncQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string>('Ready');
  const [syncPercentage, setSyncPercentage] = useState<number>(0);

  const loadLocalState = async () => {
    const est = await syncEngine.getStorageEstimate();
    setStorageInfo(est);
    const files = await localDb.files.toArray();
    setOfflineFiles(files.filter(f => f.offline_ready));
    const ops = await localDb.syncQueue.toArray();
    setPendingOps(ops);
  };

  useEffect(() => {
    loadLocalState();
    const interval = setInterval(loadLocalState, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleStartSync = async () => {
    if (isSyncing || !isOnline) return;
    setIsSyncing(true);

    syncEngine.syncAll(({ status, syncedFiles, totalFiles, currentFileName, error }) => {
      if (status === 'downloading_files') {
        const pct = totalFiles > 0 ? Math.round((syncedFiles / totalFiles) * 100) : 0;
        setSyncPercentage(pct);
        setSyncStatus(`Downloading ${currentFileName || ''} (${syncedFiles}/${totalFiles})`);
      } else if (status === 'completed') {
        setSyncStatus('Synchronization complete! All files offline-ready.');
        setSyncPercentage(100);
        loadLocalState();
      } else if (status === 'error') {
        setSyncStatus(`Error: ${error}`);
      }
    }).finally(() => {
      setIsSyncing(false);
      loadLocalState();
    });
  };

  const quotaMB = (storageInfo.quota / (1024 * 1024)).toFixed(0);
  const usageMB = (storageInfo.usage / (1024 * 1024)).toFixed(1);
  const availableMB = (storageInfo.available / (1024 * 1024)).toFixed(0);
  const completionPct = totalCloudFiles > 0 ? Math.min(100, Math.round((offlineFiles.length / totalCloudFiles) * 100)) : 100;

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Sync Centre & Offline Management</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Policy: Automatically download and cache all personal cloud files to this device for full offline access.
          </p>
        </div>

        <button
          onClick={onToggleAutoSync}
          className={`btn ${autoSyncEnabled ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: 13 }}
        >
          <RefreshCw size={15} />
          <span>Auto-Sync: {autoSyncEnabled ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      {/* Sync Status Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        {/* Full Library Sync Progress */}
        <div className="glass-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Offline Availability</span>
              <span className={`badge ${completionPct === 100 ? 'badge-green' : 'badge-amber'}`}>
                {completionPct === 100 ? '100% Synced' : 'Sync In Progress'}
              </span>
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#10B981', marginBottom: 4 }}>
              {completionPct}%
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
              {offlineFiles.length} of {totalCloudFiles} files available offline without internet
            </div>
          </div>
          <button
            onClick={handleStartSync}
            disabled={!isOnline || isSyncing}
            className="btn btn-primary"
            style={{ width: '100%', fontSize: 13 }}
          >
            <RefreshCw size={15} className={isSyncing ? 'animate-spin' : ''} />
            {isSyncing ? 'Syncing...' : 'Sync Full Library Now'}
          </button>
        </div>

        {/* Local Device Storage Measurement */}
        <div className="glass-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Local Browser Storage</span>
              <HardDrive size={18} color="#3B82F6" />
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
              {usageMB} MB Used
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
              {availableMB} MB remaining of {quotaMB} MB browser allocation
            </div>
          </div>
          <div style={{ fontSize: 12, color: storageInfo.isPersistent ? '#10B981' : '#F59E0B', display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle size={14} />
            <span>{storageInfo.isPersistent ? 'Persistent Storage Granted' : 'Standard Browser Storage Active'}</span>
          </div>
        </div>

        {/* Queue & Network Status */}
        <div className="glass-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Offline Operation Queue</span>
              {isOnline ? <Wifi size={18} color="#10B981" /> : <WifiOff size={18} color="#EF4444" />}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>
              {pendingOps.filter(o => o.status === 'pending').length} Pending Operations
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
              Changes made offline will automatically push once internet reconnects
            </div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Status: <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{syncStatus}</span>
          </div>
        </div>
      </div>

      {/* Offline Files Inventory Table */}
      <div>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>
          Offline Ready Files on this Device ({offlineFiles.length})
        </h3>
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                <th style={{ padding: '12px 18px' }}>Filename</th>
                <th style={{ padding: '12px 18px' }}>Category</th>
                <th style={{ padding: '12px 18px' }}>Size</th>
                <th style={{ padding: '12px 18px' }}>SHA-256 Verified</th>
                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {offlineFiles.slice(0, 15).map(file => (
                <tr key={file.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '12px 18px', fontWeight: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <FileText size={16} color="#3B82F6" />
                      <span>{file.name}</span>
                    </div>
                  </td>
                  <td style={{ padding: '12px 18px' }}><span className="badge badge-blue">{file.category}</span></td>
                  <td style={{ padding: '12px 18px', color: 'var(--text-secondary)' }}>{(file.size_bytes / (1024 * 1024)).toFixed(2)} MB</td>
                  <td style={{ padding: '12px 18px', fontFamily: 'monospace', fontSize: 11, color: 'var(--text-muted)' }}>
                    {file.checksum_sha256.substring(0, 16)}...
                  </td>
                  <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                    <span className="badge badge-green">Downloaded</span>
                  </td>
                </tr>
              ))}
              {offlineFiles.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
                    No files downloaded locally yet. Click "Sync Full Library Now" above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
