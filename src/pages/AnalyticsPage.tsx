import React, { useState, useEffect } from 'react';
import {
  BarChart2,
  HardDrive,
  PieChart,
  FileText,
  TrendingUp,
  Image,
  Video,
  Music,
  Lock,
  Layers
} from 'lucide-react';
import { api, FileItem } from '../services/api.js';

export const AnalyticsPage: React.FC = () => {
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAnalytics()
      .then(data => setAnalytics(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !analytics) {
    return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading storage analytics...</div>;
  }

  const { storage, categories, largest_files } = analytics;
  const totalMB = (storage.total_used_bytes / (1024 * 1024)).toFixed(1);
  const quotaGB = (storage.quota_bytes / (1024 * 1024 * 1024)).toFixed(1);

  const categoryEntries = Object.entries(categories || {}) as [string, { bytes: number; count: number }][];

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #8B5CF6, #6D28D9)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <BarChart2 size={20} color="#FFF" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Storage Analytics</h2>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
          Accurate breakdown of your personal cloud storage usage, category distributions, and largest files.
        </p>
      </div>

      {/* Main Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <div className="glass-card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>Total Cloud Used</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)' }}>{totalMB} MB</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>of {quotaGB} GB quota</div>
        </div>
        <div className="glass-card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>Total Cloud Files</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#3B82F6' }}>{storage.total_files_count}</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>across all categories</div>
        </div>
        <div className="glass-card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>Active Devices</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#10B981' }}>{analytics.active_devices}</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>synchronized library devices</div>
        </div>
        <div className="glass-card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>Recycle Bin</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: '#EF4444' }}>{storage.trash_files_count}</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{(storage.trash_bytes / (1024 * 1024)).toFixed(1)} MB recoverable</div>
        </div>
      </div>

      {/* Breakdown by Category */}
      <div className="glass-card" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Storage Breakdown by Category</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {categoryEntries.map(([cat, info]) => {
            const catMB = (info.bytes / (1024 * 1024)).toFixed(2);
            const pct = storage.total_used_bytes > 0 ? Math.round((info.bytes / storage.total_used_bytes) * 100) : 0;
            return (
              <div key={cat}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                  <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{cat} ({info.count} items)</span>
                  <span style={{ color: 'var(--text-secondary)' }}>{catMB} MB ({pct}%)</span>
                </div>
                <div style={{ height: 6, width: '100%', background: 'var(--bg-tertiary)', borderRadius: 9999, overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: '#8B5CF6', borderRadius: 9999 }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Largest Files Table */}
      <div>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Largest Files in Storage</h3>
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                <th style={{ padding: '12px 18px' }}>Filename</th>
                <th style={{ padding: '12px 18px' }}>Category</th>
                <th style={{ padding: '12px 18px' }}>Size</th>
                <th style={{ padding: '12px 18px' }}>Uploaded</th>
              </tr>
            </thead>
            <tbody>
              {(largest_files || []).map((file: FileItem) => (
                <tr key={file.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '12px 18px', fontWeight: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <FileText size={16} color="#3B82F6" />
                      <span>{file.name}</span>
                    </div>
                  </td>
                  <td style={{ padding: '12px 18px' }}><span className="badge badge-blue">{file.category}</span></td>
                  <td style={{ padding: '12px 18px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {(file.size_bytes / (1024 * 1024)).toFixed(2)} MB
                  </td>
                  <td style={{ padding: '12px 18px', color: 'var(--text-muted)' }}>
                    {new Date(file.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
