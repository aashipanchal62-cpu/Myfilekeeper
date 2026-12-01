import React, { useState } from 'react';
import {
  Search,
  Upload,
  RefreshCw,
  Wifi,
  WifiOff,
  Sun,
  Moon,
  User,
  LogOut,
  FolderPlus,
  PanelLeftOpen,
  PanelLeftClose,
  ArrowLeft
} from 'lucide-react';
import { syncEngine } from '../offline/sync-engine.js';

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onUploadClick: () => void;
  onNewFolderClick: () => void;
  onLogout: () => void;
  userLoginId: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isOnline: boolean;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  canGoBack?: boolean;
  onGoBack?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  onSearchChange,
  onUploadClick,
  onNewFolderClick,
  onLogout,
  userLoginId,
  theme,
  onToggleTheme,
  isOnline,
  isSidebarOpen,
  onToggleSidebar,
  canGoBack,
  onGoBack
}) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string>('');

  const triggerManualSync = async () => {
    if (isSyncing || !isOnline) return;
    setIsSyncing(true);
    setSyncMessage('Syncing...');

    syncEngine.syncAll(({ status, syncedFiles, totalFiles }) => {
      if (status === 'downloading_files') {
        setSyncMessage(`${syncedFiles}/${totalFiles}`);
      } else if (status === 'completed') {
        setSyncMessage('Synced');
        setTimeout(() => setSyncMessage(''), 2500);
      }
    }).finally(() => {
      setIsSyncing(false);
    });
  };

  return (
    <header style={{ minHeight: 64, position: 'sticky', top: 0, zIndex: 30, borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 20px', flexShrink: 0, flexWrap: 'wrap', gap: 12 }}>
      {/* Left: Sidebar Toggle + Back + Global Search Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 180 }}>
        <button
          onClick={onToggleSidebar}
          className="btn btn-secondary"
          style={{ width: 38, height: 38, padding: 0, flexShrink: 0 }}
          title={isSidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
        >
          {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>

        {canGoBack && onGoBack && (
          <button
            onClick={onGoBack}
            className="btn btn-secondary"
            style={{ height: 38, padding: '0 10px', flexShrink: 0 }}
            title="Go Back"
          >
            <ArrowLeft size={16} />
            <span className="hide-on-mobile">Back</span>
          </button>
        )}

        <div style={{ position: 'relative', width: '420px', maxWidth: '100%', flex: 1 }}>
          <Search size={17} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            className="input"
            placeholder="Search files, photos, audio..."
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            style={{ paddingLeft: 38, background: 'var(--bg-primary)', height: 38, fontSize: 13 }}
          />
        </div>
      </div>

      {/* Right Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {/* Connectivity Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 20, background: isOnline ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)', color: isOnline ? '#10B981' : '#EF4444', fontSize: 12, fontWeight: 600 }}>
          {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
          <span className="hide-on-mobile">{isOnline ? 'Online' : 'Offline Mode'}</span>
        </div>

        {/* Sync Now Button */}
        <button
          onClick={triggerManualSync}
          disabled={!isOnline || isSyncing}
          className="btn btn-secondary"
          style={{ height: 36, padding: '0 12px', fontSize: 13 }}
          title="Synchronize all files for offline availability"
        >
          <RefreshCw size={15} className={isSyncing ? 'animate-spin' : ''} />
          <span className="hide-on-mobile">{syncMessage || 'Sync Now'}</span>
        </button>

        {/* New Folder */}
        <button
          onClick={onNewFolderClick}
          className="btn btn-secondary"
          style={{ height: 36, padding: '0 12px', fontSize: 13 }}
          title="New Folder"
        >
          <FolderPlus size={15} />
          <span className="hide-on-mobile">New Folder</span>
        </button>

        {/* Upload Button */}
        <button
          onClick={onUploadClick}
          className="btn btn-primary"
          style={{ height: 36, padding: '0 14px', fontSize: 13 }}
          title="Upload"
        >
          <Upload size={15} />
          <span className="hide-on-mobile">Upload</span>
        </button>

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          className="btn btn-ghost"
          style={{ width: 36, height: 36, padding: 0, borderRadius: '50%' }}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        {/* User Pill & Logout */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 8, borderLeft: '1px solid var(--border-color)' }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#3B82F6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF', fontWeight: 700, fontSize: 13 }}>
            {userLoginId.charAt(0).toUpperCase()}
          </div>
          <span className="hide-on-mobile" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{userLoginId}</span>
          <button
            onClick={onLogout}
            className="btn btn-ghost"
            style={{ width: 32, height: 32, padding: 0, color: 'var(--text-muted)' }}
            title="Log Out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </header>
  );
};
