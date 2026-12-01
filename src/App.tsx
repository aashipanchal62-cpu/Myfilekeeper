import React, { useState, useEffect } from 'react';
import { Sidebar, NavSection } from './components/Sidebar.js';
import { Navbar } from './components/Navbar.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { FileManagerPage } from './pages/FileManagerPage.js';
import { MediaPage } from './pages/MediaPages.js';
import { OfflineSyncPage } from './pages/OfflineSyncPage.js';
import { VaultPage } from './pages/VaultPage.js';
import { SharingPage } from './pages/SharingPage.js';
import { BackupPage } from './pages/BackupPage.js';
import { AnalyticsPage } from './pages/AnalyticsPage.js';
import { ActivityPage } from './pages/ActivityPage.js';
import { SettingsPage } from './pages/SettingsPage.js';
import { DownloadsPage } from './pages/DownloadsPage.js';
import { AuthPage } from './pages/AuthPage.js';
import { GuestShareView } from './pages/GuestShareView.js';
import { MediaPlayerModal } from './media/MediaPlayerModal.js';
import { ShareModal } from './components/ShareModal.js';
import { NewFolderModal } from './components/NewFolderModal.js';
import { api, FileItem, FolderItem, UserProfile } from './services/api.js';
import { syncEngine } from './offline/sync-engine.js';
import { localDb } from './database/dexie.db.js';

export const App: React.FC = () => {
  // Check for guest share link route: /share/:token
  const path = window.location.pathname;
  if (path.startsWith('/share/')) {
    const shareToken = path.replace('/share/', '').trim();
    return <GuestShareView shareToken={shareToken} />;
  }

  // State
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [currentSection, setCurrentSection] = useState<NavSection>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('mfk_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('mfk_auto_sync');
    return saved !== 'false';
  });
  const [navHistory, setNavHistory] = useState<Array<{ section: NavSection; folderId: string | null }>>([]);
  const [isMobile, setIsMobile] = useState<boolean>(window.innerWidth <= 768);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(window.innerWidth > 768);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('mfk_theme', next);
      return next;
    });
  };

  const toggleAutoSync = () => {
    setAutoSyncEnabled(prev => {
      const next = !prev;
      localStorage.setItem('mfk_auto_sync', String(next));
      if (next && isOnline && user) {
        syncEngine.syncAll().catch(console.error);
      }
      return next;
    });
  };

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // File Manager State
  const [files, setFiles] = useState<FileItem[]>([]);
  const [trashFiles, setTrashFiles] = useState<FileItem[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [offlineReadyCount, setOfflineReadyCount] = useState<number>(0);

  // Modals & Viewers
  const [activeMediaFile, setActiveMediaFile] = useState<FileItem | null>(null);
  const [sharingFile, setSharingFile] = useState<FileItem | null>(null);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [fileInputRef, setFileInputRef] = useState<HTMLInputElement | null>(null);

  // Network & Automatic Syncing listener
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (autoSyncEnabled && user) {
        syncEngine.syncAll().then(() => loadLibrary()).catch(console.error);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [autoSyncEnabled, user]);

  // Automatic background sync on login and periodic interval
  useEffect(() => {
    if (!user || !isOnline || !autoSyncEnabled) return;
    syncEngine.syncAll().then(() => loadLibrary()).catch(console.error);
    const timer = setInterval(() => {
      if (navigator.onLine) {
        syncEngine.syncAll().then(() => loadLibrary()).catch(console.error);
      }
    }, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [user, isOnline, autoSyncEnabled]);

  // Navigation helpers & Browser Back (popstate) support
  const navigateTo = (section: NavSection, folderId: string | null = null) => {
    if (section === currentSection && folderId === currentFolderId) return;
    setNavHistory(prev => [...prev, { section: currentSection, folderId: currentFolderId }]);
    setCurrentSection(section);
    setCurrentFolderId(folderId);
    window.history.pushState({ section, folderId }, '');
  };

  const goBack = () => {
    if (activeMediaFile) {
      setActiveMediaFile(null);
      return;
    }
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavHistory(h => h.slice(0, -1));
      setCurrentSection(prev.section);
      setCurrentFolderId(prev.folderId);
    } else if (currentFolderId !== null) {
      setCurrentFolderId(null);
    } else if (currentSection !== 'dashboard') {
      setCurrentSection('dashboard');
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      goBack();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  });

  // Theme application
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Check auth session (online or offline cached)
  useEffect(() => {
    const cachedUser = localStorage.getItem('mfk_cached_user');
    if (!navigator.onLine && cachedUser) {
      setUser(JSON.parse(cachedUser));
      return;
    }

    if (api.getToken()) {
      api.getProfile()
        .then(data => {
          setUser(data.user);
          localStorage.setItem('mfk_cached_user', JSON.stringify(data.user));
        })
        .catch(() => {
          // Check offline cache if network/server unreachable
          if (cachedUser) {
            setUser(JSON.parse(cachedUser));
          } else {
            api.setToken(null);
          }
        });
    }
  }, []);

  // Load library files & folders
  const loadLibrary = async () => {
    if (!user) return;

    if (isOnline) {
      try {
        const [filesRes, trashRes, foldersRes] = await Promise.all([
          api.getFiles(),
          api.getFiles({ is_deleted: true }),
          api.getFolders()
        ]);
        setFiles(filesRes.files || []);
        setTrashFiles(trashRes.files || []);
        setFolders(foldersRes.folders || []);

        // Count offline ready files in IndexedDB
        const offlineList = await localDb.files.where('offline_ready').equals(1 as any).toArray();
        setOfflineReadyCount(offlineList.length);
      } catch (err) {
        console.warn('Network fetch failed, falling back to local IndexedDB store');
        loadFromIndexedDb();
      }
    } else {
      loadFromIndexedDb();
    }
  };

  const loadFromIndexedDb = async () => {
    const localFiles = await localDb.files.toArray();
    const localFolders = await localDb.folders.toArray();
    setFiles(localFiles.filter(f => !f.is_deleted) as any);
    setTrashFiles(localFiles.filter(f => f.is_deleted) as any);
    setFolders(localFolders as any);
    setOfflineReadyCount(localFiles.filter(f => f.offline_ready && !f.is_deleted).length);
  };

  useEffect(() => {
    loadLibrary();
  }, [user, isOnline]);

  // Upload handler
  const handleUploadFiles = async (fileList: FileList) => {
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      try {
        setUploadProgress(1);
        await api.uploadFile(file, currentFolderId, (pct) => {
          setUploadProgress(pct);
        });
      } catch (err: any) {
        alert(`Upload error for ${file.name}: ${err.message}`);
      }
    }
    setUploadProgress(null);
    await loadLibrary();
  };

  // Toggle Favorite
  const handleToggleFavorite = async (file: FileItem) => {
    try {
      const updated = await api.updateFile(file.id, { is_favorite: !file.is_favorite });
      setFiles(files.map(f => f.id === file.id ? { ...f, is_favorite: !file.is_favorite } : f));
    } catch (err) {
      console.error(err);
    }
  };

  // Delete file
  const handleDeleteFile = async (file: FileItem, permanent = false) => {
    if (permanent && !confirm(`Permanently delete "${file.name}"? This cannot be undone.`)) {
      return;
    }
    try {
      if (isOnline) {
        await api.deleteFile(file.id, permanent);
      } else {
        await syncEngine.queueOfflineOperation('delete_file', file.id, { item_type: 'file' });
      }
      if (permanent) {
        await localDb.files.delete(file.id);
        await localDb.fileBlobs.delete(file.id);
      } else {
        await localDb.files.update(file.id, { is_deleted: true });
      }
      await loadLibrary();
    } catch (err: any) {
      alert(`Failed to delete file: ${err.message || err}`);
    }
  };

  // Delete folder
  const handleDeleteFolder = async (folder: FolderItem) => {
    if (!confirm(`Delete folder "${folder.name}"?`)) return;
    try {
      await api.deleteFolder(folder.id, false);
      if (currentFolderId === folder.id) setCurrentFolderId(null);
      await loadLibrary();
    } catch (err: any) {
      alert(`Failed to delete folder: ${err.message || err}`);
    }
  };

  // Rename file
  const handleRenameFile = async (file: FileItem) => {
    const newName = prompt('Enter new file name:', file.name);
    if (!newName || !newName.trim() || newName.trim() === file.name) return;
    try {
      if (isOnline) {
        await api.updateFile(file.id, { name: newName.trim() });
      } else {
        await syncEngine.queueOfflineOperation('rename', file.id, { item_type: 'file', new_name: newName.trim() });
        await localDb.files.update(file.id, { name: newName.trim() });
      }
      await loadLibrary();
    } catch (err: any) {
      alert(`Failed to rename file: ${err.message || err}`);
    }
  };

  // Move file
  const handleMoveFile = async (file: FileItem) => {
    const folderChoices = folders.map((f, i) => `${i + 1}. ${f.name}`).join('\n');
    const choice = prompt(
      `Move "${file.name}" to which folder?\nEnter 0 for Root (All Files), or folder number:\n0. Root (All Files)\n${folderChoices}`,
      '0'
    );
    if (choice === null) return;
    const idx = parseInt(choice.trim(), 10);
    if (isNaN(idx) || idx < 0 || idx > folders.length) {
      alert('Invalid folder selection.');
      return;
    }
    const targetFolderId = idx === 0 ? null : folders[idx - 1].id;
    try {
      if (isOnline) {
        await api.updateFile(file.id, { folder_id: targetFolderId });
      } else {
        await syncEngine.queueOfflineOperation('move', file.id, { item_type: 'file', new_folder_id: targetFolderId });
        await localDb.files.update(file.id, { folder_id: targetFolderId });
      }
      await loadLibrary();
    } catch (err: any) {
      alert(`Failed to move file: ${err.message || err}`);
    }
  };

  // Batch operations for multi-select
  const handleBatchDeleteFiles = async (selected: FileItem[], permanent = false) => {
    if (permanent && !confirm(`Permanently delete ${selected.length} selected file(s)?`)) return;
    try {
      for (const file of selected) {
        if (isOnline) {
          await api.deleteFile(file.id, permanent);
        } else {
          await syncEngine.queueOfflineOperation('delete_file', file.id, { item_type: 'file' });
        }
        if (permanent) {
          await localDb.files.delete(file.id);
          await localDb.fileBlobs.delete(file.id);
        } else {
          await localDb.files.update(file.id, { is_deleted: true });
        }
      }
      await loadLibrary();
    } catch (err: any) {
      alert(`Batch delete failed: ${err.message || err}`);
    }
  };

  const handleBatchMoveFiles = async (selected: FileItem[]) => {
    const folderChoices = folders.map((f, i) => `${i + 1}. ${f.name}`).join('\n');
    const choice = prompt(
      `Move ${selected.length} selected file(s) to which folder?\n0. Root (All Files)\n${folderChoices}`,
      '0'
    );
    if (choice === null) return;
    const idx = parseInt(choice.trim(), 10);
    if (isNaN(idx) || idx < 0 || idx > folders.length) {
      alert('Invalid folder selection.');
      return;
    }
    const targetFolderId = idx === 0 ? null : folders[idx - 1].id;
    try {
      for (const file of selected) {
        if (isOnline) {
          await api.updateFile(file.id, { folder_id: targetFolderId });
        } else {
          await syncEngine.queueOfflineOperation('move', file.id, { item_type: 'file', new_folder_id: targetFolderId });
          await localDb.files.update(file.id, { folder_id: targetFolderId });
        }
      }
      await loadLibrary();
    } catch (err: any) {
      alert(`Batch move failed: ${err.message || err}`);
    }
  };

  const handleBatchRestoreFiles = async (selected: FileItem[]) => {
    try {
      for (const file of selected) {
        await api.restoreFile(file.id);
      }
      await loadLibrary();
    } catch (err: any) {
      alert(`Batch restore failed: ${err.message || err}`);
    }
  };

  // Restore file
  const handleRestoreFile = async (file: FileItem) => {
    try {
      await api.restoreFile(file.id);
      await loadLibrary();
    } catch (err) {
      console.error(err);
    }
  };

  // Logout
  const handleLogout = () => {
    api.setToken(null);
    setUser(null);
    localStorage.removeItem('mfk_cached_user');
  };

  const handleLogoutAll = async () => {
    try {
      await fetch('/api/auth/logout-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${api.getToken()}` }
      });
    } catch (err) {
      console.error(err);
    }
    handleLogout();
  };

  // If not authenticated, show Auth Page
  if (!user) {
    return (
      <AuthPage
        isOnline={isOnline}
        onAuthSuccess={(u) => setUser(u)}
      />
    );
  }

  // Filter files by global search
  const filteredFiles = searchQuery.trim()
    ? files.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : files;

  const storageUsed = files.filter(f => !f.is_deleted).reduce((acc, f) => acc + f.size_bytes, 0);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', background: 'var(--bg-primary)' }}>
      {/* Hidden File Input for Global Upload */}
      <input
        type="file"
        multiple
        ref={ref => setFileInputRef(ref)}
        style={{ display: 'none' }}
        onChange={e => e.target.files && handleUploadFiles(e.target.files)}
      />

      {/* Sidebar (19 navigation items) */}
      <Sidebar
        currentSection={currentSection}
        onNavigate={s => {
          navigateTo(s, null);
          if (isMobile) setIsSidebarOpen(false);
        }}
        storageUsedBytes={storageUsed}
        storageQuotaBytes={user.storage_quota_bytes || 53687091200}
        offlineReadyCount={offlineReadyCount}
        totalFilesCount={files.filter(f => !f.is_deleted).length}
        isOpen={isSidebarOpen}
        isMobile={isMobile}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Top Navbar */}
        <Navbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onUploadClick={() => fileInputRef?.click()}
          onNewFolderClick={() => setShowNewFolderModal(true)}
          onLogout={handleLogout}
          userLoginId={user.login_id}
          theme={theme}
          onToggleTheme={toggleTheme}
          isOnline={isOnline}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen(prev => !prev)}
          canGoBack={navHistory.length > 0 || currentFolderId !== null || currentSection !== 'dashboard' || activeMediaFile !== null}
          onGoBack={goBack}
        />

        {/* Upload Progress Bar if active */}
        {uploadProgress !== null && (
          <div style={{ background: '#1E293B', padding: '6px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Uploading & Chunking: {uploadProgress}%</span>
            <div style={{ flex: 1, height: 6, background: 'var(--bg-primary)', borderRadius: 9999, overflow: 'hidden' }}>
              <div style={{ width: `${uploadProgress}%`, height: '100%', background: '#3B82F6', transition: 'width 0.15s ease' }} />
            </div>
          </div>
        )}

        {/* View Router */}
        {currentSection === 'dashboard' && (
          <DashboardPage
            files={filteredFiles}
            folders={folders}
            storageUsedBytes={storageUsed}
            storageQuotaBytes={user.storage_quota_bytes || 53687091200}
            offlineReadyCount={offlineReadyCount}
            onNavigate={s => navigateTo(s, null)}
            onOpenFile={setActiveMediaFile}
            onShareFile={setSharingFile}
            onDeleteFile={handleDeleteFile}
            onToggleFavorite={handleToggleFavorite}
          />
        )}

        {currentSection === 'files' && (
          <FileManagerPage
            files={filteredFiles}
            folders={folders}
            currentFolderId={currentFolderId}
            onSelectFolder={fid => navigateTo('files', fid)}
            onOpenFile={setActiveMediaFile}
            onUploadFile={handleUploadFiles}
            onNewFolder={() => setShowNewFolderModal(true)}
            onShareFile={setSharingFile}
            onDeleteFile={handleDeleteFile}
            onToggleFavorite={handleToggleFavorite}
            onRenameFile={handleRenameFile}
            onMoveFile={handleMoveFile}
            onDeleteFolder={handleDeleteFolder}
            onBatchDeleteFiles={handleBatchDeleteFiles}
            onBatchMoveFiles={handleBatchMoveFiles}
          />
        )}

        {currentSection === 'favorites' && (
          <FileManagerPage
            files={filteredFiles.filter(f => f.is_favorite)}
            folders={[]}
            currentFolderId={null}
            onSelectFolder={() => {}}
            onOpenFile={setActiveMediaFile}
            onUploadFile={handleUploadFiles}
            onNewFolder={() => setShowNewFolderModal(true)}
            onShareFile={setSharingFile}
            onDeleteFile={handleDeleteFile}
            onToggleFavorite={handleToggleFavorite}
            onRenameFile={handleRenameFile}
            onMoveFile={handleMoveFile}
            onBatchDeleteFiles={handleBatchDeleteFiles}
            onBatchMoveFiles={handleBatchMoveFiles}
          />
        )}

        {currentSection === 'recent' && (
          <FileManagerPage
            files={[...filteredFiles].sort((a, b) => b.created_at.localeCompare(a.created_at))}
            folders={[]}
            currentFolderId={null}
            onSelectFolder={() => {}}
            onOpenFile={setActiveMediaFile}
            onUploadFile={handleUploadFiles}
            onNewFolder={() => setShowNewFolderModal(true)}
            onShareFile={setSharingFile}
            onDeleteFile={handleDeleteFile}
            onToggleFavorite={handleToggleFavorite}
            onRenameFile={handleRenameFile}
            onMoveFile={handleMoveFile}
            onBatchDeleteFiles={handleBatchDeleteFiles}
            onBatchMoveFiles={handleBatchMoveFiles}
          />
        )}

        {currentSection === 'recycle_bin' && (
          <FileManagerPage
            files={trashFiles}
            folders={[]}
            currentFolderId={null}
            onSelectFolder={() => {}}
            onOpenFile={setActiveMediaFile}
            onUploadFile={handleUploadFiles}
            onNewFolder={() => {}}
            onShareFile={() => {}}
            onDeleteFile={handleDeleteFile}
            onRestoreFile={handleRestoreFile}
            onToggleFavorite={() => {}}
            onRenameFile={() => {}}
            onMoveFile={() => {}}
            onBatchDeleteFiles={handleBatchDeleteFiles}
            onBatchRestoreFiles={handleBatchRestoreFiles}
            isTrashView={true}
          />
        )}

        {currentSection === 'downloads' && <DownloadsPage files={filteredFiles} onOpenFile={setActiveMediaFile} />}

        {currentSection === 'photos' && <MediaPage files={filteredFiles} category="photos" onOpenFile={setActiveMediaFile} />}
        {currentSection === 'videos' && <MediaPage files={filteredFiles} category="videos" onOpenFile={setActiveMediaFile} />}
        {currentSection === 'music' && <MediaPage files={filteredFiles} category="music" onOpenFile={setActiveMediaFile} />}
        {currentSection === 'pdfs' && <MediaPage files={filteredFiles} category="pdf" onOpenFile={setActiveMediaFile} />}
        {currentSection === 'documents' && <MediaPage files={filteredFiles} category="documents" onOpenFile={setActiveMediaFile} />}

        {currentSection === 'offline' && <OfflineSyncPage isOnline={isOnline} totalCloudFiles={files.filter(f => !f.is_deleted).length} autoSyncEnabled={autoSyncEnabled} onToggleAutoSync={toggleAutoSync} />}
        {currentSection === 'sync' && <OfflineSyncPage isOnline={isOnline} totalCloudFiles={files.filter(f => !f.is_deleted).length} autoSyncEnabled={autoSyncEnabled} onToggleAutoSync={toggleAutoSync} />}
        {currentSection === 'vault' && <VaultPage />}
        {currentSection === 'shared' && <SharingPage />}
        {currentSection === 'backup' && <BackupPage />}
        {currentSection === 'analytics' && <AnalyticsPage />}
        {currentSection === 'activity' && <ActivityPage />}
        {currentSection === 'settings' && (
          <SettingsPage
            user={user}
            theme={theme}
            onToggleTheme={toggleTheme}
            autoSyncEnabled={autoSyncEnabled}
            onToggleAutoSync={toggleAutoSync}
            onLogoutAll={handleLogoutAll}
          />
        )}
      </div>

      {/* Media Player Modal */}
      {activeMediaFile && (
        <MediaPlayerModal
          file={activeMediaFile}
          playlist={files.filter(f => f.category === activeMediaFile.category)}
          onClose={() => setActiveMediaFile(null)}
          onSelectFile={setActiveMediaFile}
        />
      )}

      {/* Share Modal */}
      {sharingFile && (
        <ShareModal
          file={sharingFile}
          onClose={() => setSharingFile(null)}
        />
      )}

      {/* New Folder Modal */}
      {showNewFolderModal && (
        <NewFolderModal
          parentId={currentFolderId}
          onClose={() => setShowNewFolderModal(false)}
          onFolderCreated={(folder) => setFolders([...folders, folder])}
        />
      )}
    </div>
  );
};
