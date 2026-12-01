import React, { useState, useEffect } from 'react';
import {
  Download,
  FileText,
  ExternalLink,
  Trash2,
  CheckCircle,
  HardDrive
} from 'lucide-react';
import { api, FileItem } from '../services/api.js';
import { localDb, LocalFileMetadata } from '../database/dexie.db.js';

export interface DownloadHistoryEntry {
  file_id: string;
  name: string;
  category: string;
  size_bytes: number;
  downloaded_at: string;
}

const DOWNLOADS_KEY = 'mfk_downloads_history';

export function recordDownloadHistory(file: FileItem) {
  try {
    const raw = localStorage.getItem(DOWNLOADS_KEY);
    const list: DownloadHistoryEntry[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter(item => item.file_id !== file.id);
    filtered.unshift({
      file_id: file.id,
      name: file.name,
      category: file.category,
      size_bytes: file.size_bytes,
      downloaded_at: new Date().toISOString()
    });
    localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(filtered.slice(0, 100)));
  } catch {
    // ignore storage errors
  }
}

interface DownloadsPageProps {
  files: FileItem[];
  onOpenFile: (file: FileItem) => void;
}

export const DownloadsPage: React.FC<DownloadsPageProps> = ({ files, onOpenFile }) => {
  const [history, setHistory] = useState<DownloadHistoryEntry[]>([]);
  const [offlineFiles, setOfflineFiles] = useState<LocalFileMetadata[]>([]);

  const loadDownloads = async () => {
    try {
      const raw = localStorage.getItem(DOWNLOADS_KEY);
      setHistory(raw ? JSON.parse(raw) : []);
    } catch {
      setHistory([]);
    }
    try {
      const cached = await localDb.files.toArray();
      setOfflineFiles(cached.filter(f => f.offline_ready && !f.is_deleted));
    } catch {
      setOfflineFiles([]);
    }
  };

  useEffect(() => {
    loadDownloads();
  }, []);

  const clearHistory = () => {
    localStorage.removeItem(DOWNLOADS_KEY);
    setHistory([]);
  };

  const openById = (fileId: string) => {
    const found = files.find(f => f.id === fileId);
    if (found) {
      onOpenFile(found);
    }
  };

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #3B82F6, #2563EB)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Download size={20} color="#FFF" />
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Downloads</h2>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Your recent file downloads and locally cached offline copies ready for instant access.
          </p>
        </div>

        {history.length > 0 && (
          <button onClick={clearHistory} className="btn btn-secondary" style={{ fontSize: 12 }}>
            <Trash2 size={14} /> Clear Download History
          </button>
        )}
      </div>

      {/* Recent Downloads */}
      <div>
        <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12, color: 'var(--text-primary)' }}>
          Recent Browser Downloads ({history.length})
        </h3>
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                <th style={{ padding: '12px 18px' }}>Filename</th>
                <th style={{ padding: '12px 18px' }}>Category</th>
                <th style={{ padding: '12px 18px' }}>Size</th>
                <th style={{ padding: '12px 18px' }}>Downloaded At</th>
                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {history.map(item => (
                <tr key={item.file_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '12px 18px', fontWeight: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <FileText size={16} color="#3B82F6" />
                      <span>{item.name}</span>
                    </div>
                  </td>
                  <td style={{ padding: '12px 18px' }}><span className="badge badge-blue">{item.category}</span></td>
                  <td style={{ padding: '12px 18px', color: 'var(--text-secondary)' }}>
                    {(item.size_bytes / (1024 * 1024)).toFixed(2)} MB
                  </td>
                  <td style={{ padding: '12px 18px', color: 'var(--text-muted)' }}>
                    {new Date(item.downloaded_at).toLocaleString()}
                  </td>
                  <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button onClick={() => openById(item.file_id)} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}>
                        <ExternalLink size={13} /> Open
                      </button>
                      <a href={api.getDownloadUrl(item.file_id)} download={item.name} className="btn btn-primary" style={{ padding: '4px 10px', fontSize: 12 }}>
                        <Download size={13} /> Download Again
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
                    No manual downloads recorded yet. Click the Download icon on any file to download it to your device.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Offline Downloaded Library */}
      <div>
        <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <HardDrive size={16} color="#10B981" />
          <span>Synced Offline Copies on This Device ({offlineFiles.length})</span>
        </h3>
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                <th style={{ padding: '12px 18px' }}>Filename</th>
                <th style={{ padding: '12px 18px' }}>Size</th>
                <th style={{ padding: '12px 18px' }}>Status</th>
                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Open</th>
              </tr>
            </thead>
            <tbody>
              {offlineFiles.map(file => (
                <tr key={file.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '12px 18px', fontWeight: 600 }}>{file.name}</td>
                  <td style={{ padding: '12px 18px', color: 'var(--text-secondary)' }}>
                    {(file.size_bytes / (1024 * 1024)).toFixed(2)} MB
                  </td>
                  <td style={{ padding: '12px 18px' }}>
                    <span className="badge badge-green" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <CheckCircle size={11} /> Offline Ready
                    </span>
                  </td>
                  <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                    <button onClick={() => openById(file.id)} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}>
                      Open Offline
                    </button>
                  </td>
                </tr>
              ))}
              {offlineFiles.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
                    No offline files cached yet. Click "Sync Now" in the top bar to download all files for offline access.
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
