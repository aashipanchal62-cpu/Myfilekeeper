import React, { useState } from 'react';
import {
  Image,
  Video,
  Music,
  FileText,
  Play,
  Download,
  Calendar,
  Grid,
  Maximize2,
  Volume2
} from 'lucide-react';
import { FileItem, api } from '../services/api.js';
import { OfflinePhotoThumb } from '../components/OfflinePhotoThumb.js';

interface MediaPageProps {
  files: FileItem[];
  category: 'photos' | 'videos' | 'music' | 'pdf' | 'documents';
  onOpenFile: (file: FileItem) => void;
}

export const MediaPage: React.FC<MediaPageProps> = ({ files, category, onOpenFile }) => {
  const [filterMonth, setFilterMonth] = useState<string>('all');

  const mediaFiles = files.filter(f => {
    if (f.is_deleted || f.is_vault) return false;
    if (category === 'documents') return f.category === 'documents' || f.category === 'spreadsheets' || f.category === 'presentations';
    return f.category === category;
  });

  // Group by month/year for timeline view
  const groupedTimeline: Record<string, FileItem[]> = {};
  for (const f of mediaFiles) {
    const d = new Date(f.created_at);
    const key = `${d.toLocaleString('default', { month: 'long' })} ${d.getFullYear()}`;
    if (!groupedTimeline[key]) groupedTimeline[key] = [];
    groupedTimeline[key].push(f);
  }

  const titles: Record<string, string> = {
    photos: 'Photo Gallery',
    videos: 'Video Library',
    music: 'Music & Audio',
    pdf: 'PDF Books & Documents',
    documents: 'Office & Text Documents'
  };

  return (
    <div style={{ padding: '24px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>{titles[category]}</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>{mediaFiles.length} items in your personal cloud collection</p>
        </div>
      </div>

      {mediaFiles.length === 0 ? (
        <div className="glass-card" style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>
          No {category} found. Upload your media from the top bar or drag and drop files.
        </div>
      ) : category === 'photos' ? (
        /* Google Photos Timeline Style */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
          {Object.entries(groupedTimeline).map(([monthYear, items]) => (
            <div key={monthYear}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700, color: '#60A5FA', marginBottom: 12 }}>
                <Calendar size={16} />
                <span>{monthYear}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>({items.length} photos)</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
                {items.map(file => (
                  <div
                    key={file.id}
                    onClick={() => onOpenFile(file)}
                    className="glass-card"
                    style={{
                      aspectRatio: '1',
                      borderRadius: 12,
                      overflow: 'hidden',
                      cursor: 'pointer',
                      position: 'relative'
                    }}
                  >
                    <OfflinePhotoThumb
                      fileId={file.id}
                      alt={file.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.2s ease' }}
                    />
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 40%)', opacity: 0.8, display: 'flex', alignItems: 'flex-end', padding: 8 }}>
                      <span style={{ fontSize: 11, color: '#FFF', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{file.name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : category === 'videos' ? (
        /* Video Gallery with Duration & Seek Preview */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {mediaFiles.map(file => (
            <div
              key={file.id}
              onClick={() => onOpenFile(file)}
              className="glass-card"
              style={{
                borderRadius: 14,
                overflow: 'hidden',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              <div style={{ height: 150, background: '#0F172A', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(59,130,246,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px rgba(37,99,235,0.5)' }}>
                  <Play size={22} color="#FFF" style={{ marginLeft: 3 }} />
                </div>
              </div>
              <div style={{ padding: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {file.name}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                  <span>{(file.size_bytes / (1024 * 1024)).toFixed(1)} MB</span>
                  <span>{new Date(file.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : category === 'music' ? (
        /* Audio Tracks Playlist Table */
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                <th style={{ padding: '12px 18px', width: 40 }}>#</th>
                <th style={{ padding: '12px 18px' }}>Title</th>
                <th style={{ padding: '12px 18px' }}>Size</th>
                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Play</th>
              </tr>
            </thead>
            <tbody>
              {mediaFiles.map((file, idx) => (
                <tr
                  key={file.id}
                  onClick={() => onOpenFile(file)}
                  style={{ borderBottom: '1px solid var(--border-color)', cursor: 'pointer' }}
                >
                  <td style={{ padding: '14px 18px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                  <td style={{ padding: '14px 18px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(236,72,153,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Music size={16} color="#EC4899" />
                      </div>
                      <span>{file.name}</span>
                    </div>
                  </td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>{(file.size_bytes / (1024 * 1024)).toFixed(2)} MB</td>
                  <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                    <button className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12, borderRadius: 8 }}>
                      <Play size={12} fill="#FFF" /> Play
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* PDF and Documents Grid */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          {mediaFiles.map(file => (
            <div
              key={file.id}
              onClick={() => onOpenFile(file)}
              className="glass-card"
              style={{ padding: 18, borderRadius: 14, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(16,185,129,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FileText size={24} color="#10B981" />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {file.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  {(file.size_bytes / (1024 * 1024)).toFixed(2)} MB • {file.extension.toUpperCase()}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
