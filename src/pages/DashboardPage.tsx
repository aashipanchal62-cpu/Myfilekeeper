import React from 'react';
import {
  Folder,
  Image,
  Video,
  Music,
  FileText,
  FileCode,
  Lock,
  HardDrive,
  Wifi,
  ShieldCheck,
  Clock,
  ArrowRight,
  TrendingUp,
  Download,
  Share2,
  Trash2,
  Star
} from 'lucide-react';
import { FileItem, FolderItem, api } from '../services/api.js';
import { NavSection } from '../components/Sidebar.js';
import { recordDownloadHistory } from './DownloadsPage.js';

interface DashboardPageProps {
  files: FileItem[];
  folders: FolderItem[];
  storageUsedBytes: number;
  storageQuotaBytes: number;
  offlineReadyCount: number;
  onNavigate: (section: NavSection) => void;
  onOpenFile: (file: FileItem) => void;
  onShareFile: (file: FileItem) => void;
  onDeleteFile: (file: FileItem) => void;
  onToggleFavorite: (file: FileItem) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  files,
  folders,
  storageUsedBytes,
  storageQuotaBytes,
  offlineReadyCount,
  onNavigate,
  onOpenFile,
  onShareFile,
  onDeleteFile,
  onToggleFavorite
}) => {
  const quotaGB = (storageQuotaBytes / (1024 * 1024 * 1024)).toFixed(1);
  const usedGB = (storageUsedBytes / (1024 * 1024 * 1024)).toFixed(2);
  const percentUsed = Math.min(100, Math.round((storageUsedBytes / (storageQuotaBytes || 1)) * 100));

  const offlinePercent = files.length > 0 ? Math.round((offlineReadyCount / files.length) * 100) : 100;

  // Recent files (last 6)
  const recentFiles = [...files]
    .filter(f => !f.is_vault && !f.is_deleted)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);

  // Category counts
  const photosCount = files.filter(f => f.category === 'photos').length;
  const videosCount = files.filter(f => f.category === 'videos').length;
  const musicCount = files.filter(f => f.category === 'music').length;
  const pdfCount = files.filter(f => f.category === 'pdf').length;
  const docCount = files.filter(f => f.category === 'documents' || f.category === 'spreadsheets').length;

  const quickCategories = [
    { title: 'Photos', count: photosCount, icon: <Image size={24} color="#60A5FA" />, section: 'photos' as NavSection, color: '#3B82F6' },
    { title: 'Videos', count: videosCount, icon: <Video size={24} color="#A78BFA" />, section: 'videos' as NavSection, color: '#8B5CF6' },
    { title: 'Music', count: musicCount, icon: <Music size={24} color="#F472B6" />, section: 'music' as NavSection, color: '#EC4899' },
    { title: 'PDFs', count: pdfCount, icon: <FileText size={24} color="#34D399" />, section: 'pdfs' as NavSection, color: '#10B981' },
    { title: 'Documents', count: docCount, icon: <FileCode size={24} color="#FBBF24" />, section: 'documents' as NavSection, color: '#F59E0B' },
    { title: 'Private Vault', count: 'Encrypted', icon: <Lock size={24} color="#FB7185" />, section: 'vault' as NavSection, color: '#F43F5E' },
  ];

  return (
    <div style={{ padding: '28px 32px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Top Banner & Overview */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
        {/* Storage Card */}
        <div className="glass-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>Cloud Storage Used</span>
              <HardDrive size={18} color="#3B82F6" />
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 6 }}>
              {usedGB} <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--text-muted)' }}>/ {quotaGB} GB</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
              {percentUsed}% of account quota allocated
            </div>
          </div>
          <div>
            <div style={{ height: 8, width: '100%', background: 'var(--bg-tertiary)', borderRadius: 9999, overflow: 'hidden' }}>
              <div style={{ width: `${percentUsed}%`, height: '100%', background: percentUsed > 90 ? '#EF4444' : 'linear-gradient(90deg, #3B82F6, #60A5FA)', borderRadius: 9999 }} />
            </div>
          </div>
        </div>

        {/* Offline Availability Card */}
        <div className="glass-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>All-Files Offline System</span>
              <span className="badge badge-green" style={{ fontSize: 10 }}>Auto-Sync Enabled</span>
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#10B981', marginBottom: 6 }}>
              {offlinePercent}% Ready
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
              {offlineReadyCount} of {files.length} library files downloaded locally
            </div>
          </div>
          <button onClick={() => onNavigate('sync')} className="btn btn-secondary" style={{ width: '100%', fontSize: 12, padding: '7px 0' }}>
            Open Sync Centre <ArrowRight size={14} />
          </button>
        </div>

        {/* Multi-Device & Backup Status */}
        <div className="glass-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)' }}>Backup & Multi-Device</span>
              <ShieldCheck size={18} color="#10B981" />
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
              Independent Recovery Ready
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
              Cloud snapshots and External USB/HDD backup supported
            </div>
          </div>
          <button onClick={() => onNavigate('backup')} className="btn btn-secondary" style={{ width: '100%', fontSize: 12, padding: '7px 0' }}>
            Manage Backups <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Quick Access Categories */}
      <div>
        <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 14, color: 'var(--text-primary)' }}>Quick Access</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 14 }}>
          {quickCategories.map(cat => (
            <div
              key={cat.title}
              onClick={() => onNavigate(cat.section)}
              className="glass-card"
              style={{
                padding: '18px 16px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                borderRadius: 14
              }}
            >
              <div style={{ width: 44, height: 44, borderRadius: 12, background: `rgba(255,255,255,0.05)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {cat.icon}
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{cat.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cat.count} items</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Files Table */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>Recent Files</h2>
          <button onClick={() => onNavigate('files')} className="btn btn-ghost" style={{ fontSize: 13, color: '#3B82F6' }}>
            View All Files <ArrowRight size={14} />
          </button>
        </div>

        {recentFiles.length === 0 ? (
          <div className="glass-card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            No files uploaded yet. Drag and drop files to get started!
          </div>
        ) : (
          <div className="glass-card" style={{ overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12, fontWeight: 600 }}>
                  <th style={{ padding: '12px 18px' }}>Name</th>
                  <th style={{ padding: '12px 18px' }}>Category</th>
                  <th style={{ padding: '12px 18px' }}>Size</th>
                  <th style={{ padding: '12px 18px' }}>Uploaded</th>
                  <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentFiles.map(file => (
                  <tr
                    key={file.id}
                    style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s ease', cursor: 'pointer' }}
                    onClick={() => onOpenFile(file)}
                  >
                    <td style={{ padding: '14px 18px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <FileText size={16} color="#3B82F6" />
                        <span style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 18px' }}>
                      <span className="badge badge-blue">{file.category}</span>
                    </td>
                    <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>
                      {(file.size_bytes / (1024 * 1024)).toFixed(2)} MB
                    </td>
                    <td style={{ padding: '14px 18px', color: 'var(--text-muted)' }}>
                      {new Date(file.created_at).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '14px 18px', textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                        <button
                          onClick={() => onToggleFavorite(file)}
                          className="btn btn-ghost"
                          style={{ padding: 6, color: file.is_favorite ? '#F59E0B' : 'var(--text-muted)' }}
                          title="Favorite"
                        >
                          <Star size={15} fill={file.is_favorite ? '#F59E0B' : 'none'} />
                        </button>
                        <button
                          onClick={() => onShareFile(file)}
                          className="btn btn-ghost"
                          style={{ padding: 6 }}
                          title="Share"
                        >
                          <Share2 size={15} />
                        </button>
                        <a
                          href={api.getDownloadUrl(file.id)}
                          download={file.name}
                          onClick={() => recordDownloadHistory(file)}
                          className="btn btn-ghost"
                          style={{ padding: 6 }}
                          title="Download"
                        >
                          <Download size={15} />
                        </a>
                        <button
                          onClick={() => onDeleteFile(file)}
                          className="btn btn-ghost"
                          style={{ padding: 6, color: '#EF4444' }}
                          title="Delete"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
