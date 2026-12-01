import React from 'react';
import {
  LayoutDashboard,
  FolderOpen,
  Image,
  Video,
  Music,
  FileText,
  FileCode,
  Download,
  WifiOff,
  Lock,
  Share2,
  RefreshCw,
  Archive,
  Star,
  Clock,
  Trash2,
  BarChart2,
  History,
  Settings,
  HardDrive,
  PanelLeftClose
} from 'lucide-react';

export type NavSection =
  | 'dashboard'
  | 'files'
  | 'photos'
  | 'videos'
  | 'music'
  | 'pdfs'
  | 'documents'
  | 'downloads'
  | 'offline'
  | 'vault'
  | 'shared'
  | 'sync'
  | 'backup'
  | 'favorites'
  | 'recent'
  | 'recycle_bin'
  | 'analytics'
  | 'activity'
  | 'settings';

interface SidebarProps {
  currentSection: NavSection;
  onNavigate: (section: NavSection) => void;
  storageUsedBytes: number;
  storageQuotaBytes: number;
  offlineReadyCount: number;
  totalFilesCount: number;
  isOpen: boolean;
  isMobile: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentSection,
  onNavigate,
  storageUsedBytes,
  storageQuotaBytes,
  offlineReadyCount,
  totalFilesCount,
  isOpen,
  isMobile,
  onClose
}) => {
  const navItems: { id: NavSection; label: string; icon: React.ReactNode; badge?: string }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'files', label: 'All Files', icon: <FolderOpen size={18} /> },
    { id: 'photos', label: 'Photos', icon: <Image size={18} /> },
    { id: 'videos', label: 'Videos', icon: <Video size={18} /> },
    { id: 'music', label: 'Music', icon: <Music size={18} /> },
    { id: 'pdfs', label: 'PDFs', icon: <FileText size={18} /> },
    { id: 'documents', label: 'Documents', icon: <FileCode size={18} /> },
    { id: 'downloads', label: 'Downloads', icon: <Download size={18} /> },
    { id: 'offline', label: 'Offline Library', icon: <WifiOff size={18} />, badge: `${offlineReadyCount}` },
    { id: 'vault', label: 'Private Vault', icon: <Lock size={18} /> },
    { id: 'shared', label: 'Shared Files', icon: <Share2 size={18} /> },
    { id: 'sync', label: 'Sync Centre', icon: <RefreshCw size={18} /> },
    { id: 'backup', label: 'Backup Centre', icon: <Archive size={18} /> },
    { id: 'favorites', label: 'Favourites', icon: <Star size={18} /> },
    { id: 'recent', label: 'Recent Files', icon: <Clock size={18} /> },
    { id: 'recycle_bin', label: 'Recycle Bin', icon: <Trash2 size={18} /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart2 size={18} /> },
    { id: 'activity', label: 'Activity History', icon: <History size={18} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={18} /> }
  ];

  const quotaGB = (storageQuotaBytes / (1024 * 1024 * 1024)).toFixed(1);
  const usedGB = (storageUsedBytes / (1024 * 1024 * 1024)).toFixed(2);
  const percentUsed = Math.min(100, Math.round((storageUsedBytes / (storageQuotaBytes || 1)) * 100));

  return (
    <>
      {isMobile && isOpen && (
        <div
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.55)',
            zIndex: 45
          }}
        />
      )}
      <aside
        style={{
          width: isOpen ? 260 : 0,
          minWidth: isOpen ? 260 : 0,
          height: '100vh',
          position: isMobile ? 'fixed' : 'sticky',
          top: 0,
          left: 0,
          zIndex: isMobile ? 50 : 20,
          background: 'var(--bg-secondary)',
          borderRight: isOpen ? '1px solid var(--border-color)' : 'none',
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
          overflow: 'hidden',
          transition: 'width 0.2s ease, min-width 0.2s ease',
          whiteSpace: 'nowrap'
        }}
      >
        {/* Brand Header */}
        <div style={{ padding: '18px 16px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #3B82F6, #2563EB)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(37,99,235,0.4)', flexShrink: 0 }}>
              <HardDrive size={20} color="#FFF" />
            </div>
            <div>
              <h1 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>MY FILE KEEPER</h1>
              <div style={{ fontSize: 11, color: '#3B82F6', fontWeight: 600 }}>v3.0 Production</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="btn btn-ghost"
            style={{ width: 30, height: 30, padding: 0, borderRadius: 8 }}
            title="Hide sidebar"
          >
            <PanelLeftClose size={17} />
          </button>
        </div>

      {/* Nav List */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 10px' }}>
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {navItems.map(item => {
            const isActive = currentSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: 'none',
                  background: isActive ? 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(37,99,235,0.25))' : 'transparent',
                  color: isActive ? '#60A5FA' : 'var(--text-secondary)',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: 13,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ color: isActive ? '#3B82F6' : 'var(--text-muted)' }}>{item.icon}</span>
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="badge badge-blue" style={{ fontSize: 10 }}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Storage Meter Widget in Sidebar */}
      <div style={{ padding: 16, borderTop: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.1)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
          <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Storage</span>
          <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{usedGB} / {quotaGB} GB</span>
        </div>
        <div style={{ height: 6, width: '100%', background: 'var(--bg-tertiary)', borderRadius: 9999, overflow: 'hidden' }}>
          <div style={{ width: `${percentUsed}%`, height: '100%', background: percentUsed > 90 ? '#EF4444' : '#3B82F6', borderRadius: 9999, transition: 'width 0.3s ease' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
          <span>{totalFilesCount} cloud files</span>
          <span style={{ color: '#10B981' }}>{offlineReadyCount} offline</span>
        </div>
      </div>
    </aside>
    </>
  );
};
