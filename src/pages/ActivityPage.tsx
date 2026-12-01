import React, { useState, useEffect } from 'react';
import {
  History,
  Upload,
  Download,
  Trash2,
  Share2,
  Lock,
  Archive,
  RefreshCw,
  Smartphone,
  Filter
} from 'lucide-react';
import { api } from '../services/api.js';

export const ActivityPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [filterAction, setFilterAction] = useState<string>('');

  const loadLogs = async () => {
    try {
      const res = await api.getActivityLogs(filterAction || undefined);
      setLogs(res.logs || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [filterAction]);

  const getActionIcon = (action: string) => {
    if (action.includes('upload')) return <Upload size={16} color="#3B82F6" />;
    if (action.includes('delete')) return <Trash2 size={16} color="#EF4444" />;
    if (action.includes('share')) return <Share2 size={16} color="#10B981" />;
    if (action.includes('vault')) return <Lock size={16} color="#F43F5E" />;
    if (action.includes('backup')) return <Archive size={16} color="#8B5CF6" />;
    return <History size={16} color="#94A3B8" />;
  };

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #64748B, #475569)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <History size={20} color="#FFF" />
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Activity History</h2>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Security audit trail of all operations executed on your account. Passwords and decrypted contents are never logged.
          </p>
        </div>

        {/* Filter Dropdown */}
        <select
          value={filterAction}
          onChange={e => setFilterAction(e.target.value)}
          className="input"
          style={{ width: 'auto', padding: '6px 14px', fontSize: 13 }}
        >
          <option value="">All Actions</option>
          <option value="upload">Uploads</option>
          <option value="create_folder">Folder Creation</option>
          <option value="create_share_link">File Sharing</option>
          <option value="vault_file_uploaded">Vault Encryption</option>
          <option value="cloud_backup_created">Backups</option>
          <option value="move_to_trash">Deletions</option>
        </select>
      </div>

      {/* Log Feed */}
      <div className="glass-card" style={{ overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
              <th style={{ padding: '12px 18px' }}>Action</th>
              <th style={{ padding: '12px 18px' }}>Target Item</th>
              <th style={{ padding: '12px 18px' }}>Type</th>
              <th style={{ padding: '12px 18px' }}>Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {logs.map(log => (
              <tr key={log.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '12px 18px', fontWeight: 600 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 28, height: 28, borderRadius: 6, background: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {getActionIcon(log.action)}
                    </div>
                    <span style={{ textTransform: 'capitalize' }}>{log.action.replace(/_/g, ' ')}</span>
                  </div>
                </td>
                <td style={{ padding: '12px 18px', color: 'var(--text-primary)' }}>
                  {log.entity_name || log.entity_id || 'System'}
                </td>
                <td style={{ padding: '12px 18px' }}>
                  <span className="badge badge-blue">{log.entity_type}</span>
                </td>
                <td style={{ padding: '12px 18px', color: 'var(--text-muted)' }}>
                  {new Date(log.created_at).toLocaleString()}
                </td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={4} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                  No activity records logged for this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
