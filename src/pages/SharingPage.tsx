import React, { useState, useEffect } from 'react';
import {
  Share2,
  Lock,
  Calendar,
  Eye,
  Download,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert
} from 'lucide-react';
import { api } from '../services/api.js';

export const SharingPage: React.FC = () => {
  const [links, setLinks] = useState<any[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadLinks = async () => {
    try {
      const res = await api.getSharedLinks();
      setLinks(res.shared_links || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadLinks();
  }, []);

  const handleCopy = (shareToken: string, linkId: string) => {
    const fullUrl = `${window.location.origin}/share/${shareToken}`;
    navigator.clipboard.writeText(fullUrl);
    setCopiedId(linkId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleRevoke = async (linkId: string) => {
    if (!confirm('Are you sure you want to revoke this link? Anyone with the URL will immediately lose access.')) return;
    try {
      await api.revokeSharedLink(linkId);
      await loadLinks();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #3B82F6, #2563EB)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Share2 size={20} color="#FFF" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Secure File Sharing</h2>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
          Manage your protected public links. Links can be revoked at any time. Vault items are strictly prohibited from public sharing.
        </p>
      </div>

      <div className="glass-card" style={{ overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
              <th style={{ padding: '12px 18px' }}>Shared Item ID</th>
              <th style={{ padding: '12px 18px' }}>Security</th>
              <th style={{ padding: '12px 18px' }}>Expires</th>
              <th style={{ padding: '12px 18px' }}>Access Count</th>
              <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {links.map(link => (
              <tr key={link.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '14px 18px', fontWeight: 600 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="badge badge-blue">{link.item_type}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-secondary)' }}>{link.item_id.substring(0, 8)}...</span>
                  </div>
                </td>
                <td style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {link.password_hash ? (
                      <span className="badge badge-amber" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Lock size={10} /> Password
                      </span>
                    ) : (
                      <span className="badge badge-blue">Public Link</span>
                    )}
                    {link.allow_download && (
                      <span className="badge badge-green" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Download size={10} /> Download
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>
                  {link.expires_at ? new Date(link.expires_at).toLocaleDateString() : 'Never'}
                </td>
                <td style={{ padding: '14px 18px', color: 'var(--text-primary)', fontWeight: 600 }}>
                  {link.access_count} views
                </td>
                <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                      onClick={() => handleCopy(link.share_token, link.id)}
                      className="btn btn-secondary"
                      style={{ padding: '6px 12px', fontSize: 12 }}
                      title="Copy Public Link"
                    >
                      {copiedId === link.id ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                      {copiedId === link.id ? 'Copied!' : 'Copy Link'}
                    </button>
                    <button
                      onClick={() => handleRevoke(link.id)}
                      className="btn btn-ghost"
                      style={{ padding: 6, color: '#EF4444' }}
                      title="Revoke Link Access"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {links.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                  You have no active shared links. Share any file or folder from the All Files manager.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
