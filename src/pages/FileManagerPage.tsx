import React, { useState } from 'react';
import {
  Folder as FolderIcon,
  FileText,
  Image,
  Video,
  Music,
  FileCode,
  Download,
  Share2,
  Trash2,
  Star,
  MoreVertical,
  LayoutGrid,
  List,
  ChevronRight,
  FolderPlus,
  Upload,
  ArrowUpDown,
  Edit3,
  FolderInput
} from 'lucide-react';
import { FileItem, FolderItem, api } from '../services/api.js';
import { recordDownloadHistory } from './DownloadsPage.js';
import { OfflinePhotoThumb } from '../components/OfflinePhotoThumb.js';

interface FileManagerPageProps {
  files: FileItem[];
  folders: FolderItem[];
  currentFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  onOpenFile: (file: FileItem) => void;
  onUploadFile: (files: FileList) => void;
  onNewFolder: () => void;
  onShareFile: (file: FileItem) => void;
  onDeleteFile: (file: FileItem, permanent?: boolean) => void;
  onRestoreFile?: (file: FileItem) => void;
  onToggleFavorite: (file: FileItem) => void;
  onRenameFile: (file: FileItem) => void;
  onMoveFile: (file: FileItem) => void;
  onDeleteFolder?: (folder: FolderItem) => void;
  onBatchDeleteFiles?: (files: FileItem[], permanent?: boolean) => void;
  onBatchMoveFiles?: (files: FileItem[]) => void;
  onBatchRestoreFiles?: (files: FileItem[]) => void;
  isTrashView?: boolean;
}

export const FileManagerPage: React.FC<FileManagerPageProps> = ({
  files,
  folders,
  currentFolderId,
  onSelectFolder,
  onOpenFile,
  onUploadFile,
  onNewFolder,
  onShareFile,
  onDeleteFile,
  onRestoreFile,
  onToggleFavorite,
  onRenameFile,
  onMoveFile,
  onDeleteFolder,
  onBatchDeleteFiles,
  onBatchMoveFiles,
  onBatchRestoreFiles,
  isTrashView = false
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'date'>('date');
  const [isDragging, setIsDragging] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Filter folders for current hierarchy level
  const currentFolders = folders.filter(f => {
    if (isTrashView) return false;
    return currentFolderId ? f.parent_id === currentFolderId : !f.parent_id;
  });

  // Filter files for current folder
  const currentFiles = files.filter(f => {
    if (isTrashView) return f.is_deleted;
    if (f.is_deleted) return false;
    return currentFolderId ? f.folder_id === currentFolderId : !f.folder_id;
  });

  // Sort files
  const sortedFiles = [...currentFiles].sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (sortBy === 'size') return b.size_bytes - a.size_bytes;
    return b.created_at.localeCompare(a.created_at);
  });

  // Breadcrumbs calculation
  const getBreadcrumbs = () => {
    const crumbs: { id: string | null; name: string }[] = [{ id: null, name: 'All Files' }];
    let curr = folders.find(f => f.id === currentFolderId);
    const pathSegments: { id: string; name: string }[] = [];
    while (curr) {
      pathSegments.unshift({ id: curr.id, name: curr.name });
      curr = folders.find(f => f.id === curr?.parent_id);
    }
    return [...crumbs, ...pathSegments];
  };

  const getFileIcon = (category: string) => {
    switch (category) {
      case 'photos': return <Image size={28} color="#60A5FA" />;
      case 'videos': return <Video size={28} color="#A78BFA" />;
      case 'music': return <Music size={28} color="#F472B6" />;
      case 'pdf': return <FileText size={28} color="#34D399" />;
      default: return <FileCode size={28} color="#FBBF24" />;
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFile(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        padding: '24px 32px',
        flex: 1,
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        position: 'relative'
      }}
    >
      {/* Drag & Drop Visual Overlay */}
      {isDragging && (
        <div style={{ position: 'absolute', inset: 12, background: 'rgba(59,130,246,0.15)', border: '2px dashed #3B82F6', borderRadius: 16, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div style={{ textAlign: 'center', background: 'var(--bg-secondary)', padding: '24px 40px', borderRadius: 16, boxShadow: 'var(--shadow-xl)' }}>
            <Upload size={40} color="#3B82F6" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>Drop files here to upload</h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Files will be chunked, verified with SHA-256 and synced</p>
          </div>
        </div>
      )}

      {/* Breadcrumb Navigation & Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        {/* Breadcrumb */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600 }}>
          {isTrashView ? (
            <span style={{ color: '#EF4444' }}>Recycle Bin</span>
          ) : (
            getBreadcrumbs().map((crumb, idx, arr) => (
              <React.Fragment key={crumb.id || 'root'}>
                <button
                  onClick={() => onSelectFolder(crumb.id)}
                  className="btn btn-ghost"
                  style={{
                    padding: '4px 8px',
                    color: idx === arr.length - 1 ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: idx === arr.length - 1 ? 700 : 500
                  }}
                >
                  {crumb.name}
                </button>
                {idx < arr.length - 1 && <ChevronRight size={14} color="var(--text-muted)" />}
              </React.Fragment>
            ))
          )}
        </div>

        {/* View Mode, Select All & Sort Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {sortedFiles.length > 0 && (
            <button
              onClick={() => {
                if (selectedIds.size === sortedFiles.length) setSelectedIds(new Set());
                else setSelectedIds(new Set(sortedFiles.map(f => f.id)));
              }}
              className="btn btn-secondary"
              style={{ padding: '6px 10px', fontSize: 12 }}
            >
              {selectedIds.size === sortedFiles.length && sortedFiles.length > 0 ? 'Deselect All' : 'Select All'}
            </button>
          )}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            className="input"
            style={{ width: 'auto', padding: '6px 12px', fontSize: 12, background: 'var(--bg-secondary)' }}
          >
            <option value="date">Sort by Date</option>
            <option value="name">Sort by Name</option>
            <option value="size">Sort by Size</option>
          </select>

          <div style={{ display: 'flex', background: 'var(--bg-secondary)', borderRadius: 8, padding: 2, border: '1px solid var(--border-color)' }}>
            <button
              onClick={() => setViewMode('grid')}
              className={`btn btn-ghost`}
              style={{ padding: 6, borderRadius: 6, background: viewMode === 'grid' ? 'var(--bg-tertiary)' : 'transparent' }}
            >
              <LayoutGrid size={16} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`btn btn-ghost`}
              style={{ padding: 6, borderRadius: 6, background: viewMode === 'list' ? 'var(--bg-tertiary)' : 'transparent' }}
            >
              <List size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Selection Action Bar */}
      {selectedIds.size > 0 && (
        <div className="glass-card" style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, border: '1px solid #3B82F6' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#3B82F6' }}>
            {selectedIds.size} item{selectedIds.size > 1 ? 's' : ''} selected
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {!isTrashView ? (
              <>
                {onBatchMoveFiles && (
                  <button
                    onClick={() => {
                      const picked = sortedFiles.filter(f => selectedIds.has(f.id));
                      onBatchMoveFiles(picked);
                      setSelectedIds(new Set());
                    }}
                    className="btn btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                  >
                    <FolderInput size={14} /> Move
                  </button>
                )}
                {onBatchDeleteFiles && (
                  <button
                    onClick={() => {
                      const picked = sortedFiles.filter(f => selectedIds.has(f.id));
                      onBatchDeleteFiles(picked, false);
                      setSelectedIds(new Set());
                    }}
                    className="btn btn-danger"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                  >
                    <Trash2 size={14} /> Delete Selected
                  </button>
                )}
              </>
            ) : (
              <>
                {onBatchRestoreFiles && (
                  <button
                    onClick={() => {
                      const picked = sortedFiles.filter(f => selectedIds.has(f.id));
                      onBatchRestoreFiles(picked);
                      setSelectedIds(new Set());
                    }}
                    className="btn btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                  >
                    Restore Selected
                  </button>
                )}
                {onBatchDeleteFiles && (
                  <button
                    onClick={() => {
                      const picked = sortedFiles.filter(f => selectedIds.has(f.id));
                      onBatchDeleteFiles(picked, true);
                      setSelectedIds(new Set());
                    }}
                    className="btn btn-danger"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                  >
                    Delete Permanently
                  </button>
                )}
              </>
            )}
            <button onClick={() => setSelectedIds(new Set())} className="btn btn-ghost" style={{ padding: '5px 10px', fontSize: 12 }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Folders Section (if any) */}
      {!isTrashView && currentFolders.length > 0 && (
        <div>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 10, letterSpacing: '0.5px' }}>
            Folders ({currentFolders.length})
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
            {currentFolders.map(folder => (
              <div
                key={folder.id}
                onClick={() => onSelectFolder(folder.id)}
                className="glass-card"
                style={{
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  cursor: 'pointer',
                  borderRadius: 12
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 8, background: `${folder.color || '#3B82F6'}20`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FolderIcon size={20} color={folder.color || '#3B82F6'} />
                </div>
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    {folder.name}
                  </div>
                </div>
                {onDeleteFolder && (
                  <button
                    onClick={e => { e.stopPropagation(); onDeleteFolder(folder); }}
                    className="btn btn-ghost"
                    style={{ padding: 4, color: '#EF4444' }}
                    title="Delete Folder"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Files Section */}
      <div>
        <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 12, letterSpacing: '0.5px' }}>
          Files ({sortedFiles.length})
        </h3>

        {sortedFiles.length === 0 ? (
          <div className="glass-card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
            No files in this location. Drag & drop files or click Upload above.
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid-files">
            {sortedFiles.map(file => {
              const isSelected = selectedIds.has(file.id);
              return (
              <div
                key={file.id}
                onClick={() => onOpenFile(file)}
                className="glass-card"
                style={{
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  cursor: 'pointer',
                  position: 'relative',
                  border: isSelected ? '2px solid #3B82F6' : undefined
                }}
              >
                {/* Selection Checkbox */}
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleSelect(file.id)}
                  onClick={e => e.stopPropagation()}
                  style={{ position: 'absolute', top: 10, left: 10, zIndex: 10, width: 17, height: 17, cursor: 'pointer', accentColor: '#3B82F6' }}
                  title="Select file"
                />
                {/* Thumbnail / Icon Container */}
                <div style={{ height: 110, width: '100%', borderRadius: 10, background: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
                  {file.category === 'photos' ? (
                    <OfflinePhotoThumb
                      fileId={file.id}
                      alt={file.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    getFileIcon(file.category)
                  )}

                  {file.is_favorite && (
                    <div style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,0.6)', borderRadius: '50%', padding: 4 }}>
                      <Star size={12} fill="#F59E0B" color="#F59E0B" />
                    </div>
                  )}
                </div>

                {/* File Meta */}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.name}>
                    {file.name}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    <span>{(file.size_bytes / (1024 * 1024)).toFixed(2)} MB</span>
                    <span>{new Date(file.created_at).toLocaleDateString()}</span>
                  </div>
                </div>

                {/* Card Action Bar */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4, borderTop: '1px solid var(--border-color)', paddingTop: 8 }} onClick={e => e.stopPropagation()}>
                  {!isTrashView ? (
                    <>
                      <button onClick={() => onToggleFavorite(file)} className="btn btn-ghost" style={{ padding: 4 }} title="Favorite">
                        <Star size={14} fill={file.is_favorite ? '#F59E0B' : 'none'} color={file.is_favorite ? '#F59E0B' : 'var(--text-muted)'} />
                      </button>
                      <button onClick={() => onRenameFile(file)} className="btn btn-ghost" style={{ padding: 4 }} title="Rename">
                        <Edit3 size={14} />
                      </button>
                      <button onClick={() => onMoveFile(file)} className="btn btn-ghost" style={{ padding: 4 }} title="Move to Folder">
                        <FolderInput size={14} />
                      </button>
                      <button onClick={() => onShareFile(file)} className="btn btn-ghost" style={{ padding: 4 }} title="Share">
                        <Share2 size={14} />
                      </button>
                      <a href={api.getDownloadUrl(file.id)} download={file.name} onClick={() => recordDownloadHistory(file)} className="btn btn-ghost" style={{ padding: 4 }} title="Download">
                        <Download size={14} />
                      </a>
                      <button onClick={() => onDeleteFile(file)} className="btn btn-ghost" style={{ padding: 4, color: '#EF4444' }} title="Move to Recycle Bin">
                        <Trash2 size={14} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => onRestoreFile?.(file)} className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: 11 }}>
                        Restore
                      </button>
                      <button onClick={() => onDeleteFile(file, true)} className="btn btn-danger" style={{ padding: '4px 8px', fontSize: 11 }}>
                        Delete Permanently
                      </button>
                    </>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        ) : (
          <div className="glass-card" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                  <th style={{ padding: '12px 12px', width: 36 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.size === sortedFiles.length && sortedFiles.length > 0}
                      onChange={() => {
                        if (selectedIds.size === sortedFiles.length) setSelectedIds(new Set());
                        else setSelectedIds(new Set(sortedFiles.map(f => f.id)));
                      }}
                      style={{ accentColor: '#3B82F6', cursor: 'pointer' }}
                    />
                  </th>
                  <th style={{ padding: '12px 18px' }}>Name</th>
                  <th style={{ padding: '12px 18px' }}>Category</th>
                  <th style={{ padding: '12px 18px' }}>Size</th>
                  <th style={{ padding: '12px 18px' }}>Date</th>
                  <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedFiles.map(file => (
                  <tr
                    key={file.id}
                    onClick={() => onOpenFile(file)}
                    style={{ borderBottom: '1px solid var(--border-color)', cursor: 'pointer', background: selectedIds.has(file.id) ? 'rgba(59,130,246,0.08)' : undefined }}
                  >
                    <td style={{ padding: '12px 12px' }} onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(file.id)}
                        onChange={() => toggleSelect(file.id)}
                        style={{ accentColor: '#3B82F6', cursor: 'pointer' }}
                      />
                    </td>
                    <td style={{ padding: '12px 18px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {getFileIcon(file.category)}
                        <span style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '12px 18px' }}><span className="badge badge-blue">{file.category}</span></td>
                    <td style={{ padding: '12px 18px', color: 'var(--text-secondary)' }}>{(file.size_bytes / (1024 * 1024)).toFixed(2)} MB</td>
                    <td style={{ padding: '12px 18px', color: 'var(--text-muted)' }}>{new Date(file.created_at).toLocaleDateString()}</td>
                    <td style={{ padding: '12px 18px', textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                        {!isTrashView ? (
                          <>
                            <button onClick={() => onToggleFavorite(file)} className="btn btn-ghost" style={{ padding: 6 }} title="Favorite">
                              <Star size={14} fill={file.is_favorite ? '#F59E0B' : 'none'} color={file.is_favorite ? '#F59E0B' : 'var(--text-muted)'} />
                            </button>
                            <button onClick={() => onRenameFile(file)} className="btn btn-ghost" style={{ padding: 6 }} title="Rename"><Edit3 size={14} /></button>
                            <button onClick={() => onMoveFile(file)} className="btn btn-ghost" style={{ padding: 6 }} title="Move"><FolderInput size={14} /></button>
                            <button onClick={() => onShareFile(file)} className="btn btn-ghost" style={{ padding: 6 }} title="Share"><Share2 size={14} /></button>
                            <a href={api.getDownloadUrl(file.id)} download={file.name} onClick={() => recordDownloadHistory(file)} className="btn btn-ghost" style={{ padding: 6 }} title="Download"><Download size={14} /></a>
                            <button onClick={() => onDeleteFile(file)} className="btn btn-ghost" style={{ padding: 6, color: '#EF4444' }} title="Move to Recycle Bin"><Trash2 size={14} /></button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => onRestoreFile?.(file)} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 11 }}>Restore</button>
                            <button onClick={() => onDeleteFile(file, true)} className="btn btn-danger" style={{ padding: '4px 10px', fontSize: 11 }}>Purge</button>
                          </>
                        )}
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
