import React, { useState } from 'react';
import { Share2, Lock, Calendar, X, Copy, Check, Download } from 'lucide-react';
import { FileItem, api } from '../services/api.js';

interface ShareModalProps {
  file: FileItem | null;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ file, onClose }) => {
  if (!file) return null;

  const [password, setPassword] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [allowDownload, setAllowDownload] = useState(true);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.createSharedLink({
        item_type: 'file',
        item_id: file.id,
        password: password.trim() || undefined,
        allow_download: allowDownload,
        expires_in_hours: expiresInHours
      });

      const full = `${window.location.origin}/share/${res.share_token}`;
      setGeneratedUrl(full);
    } catch (err: any) {
      alert(`Failed to create share link: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (!generatedUrl) return;
    navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 460, padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Share2 size={20} color="#3B82F6" />
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>Share: {file.name}</h3>
          </div>
          <button onClick={onClose} className="btn btn-ghost" style={{ padding: 4 }}><X size={18} /></button>
        </div>

        {!generatedUrl ? (
          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Optional Password Protection</label>
              <input
                type="password"
                className="input"
                style={{ marginTop: 4 }}
                placeholder="Leave blank for public link"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Link Expiration</label>
              <select
                className="input"
                style={{ marginTop: 4 }}
                value={expiresInHours}
                onChange={e => setExpiresInHours(parseInt(e.target.value, 10))}
              >
                <option value={1}>1 hour</option>
                <option value={24}>24 hours (1 day)</option>
                <option value={168}>7 days</option>
                <option value={720}>30 days</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                id="allowDl"
                checked={allowDownload}
                onChange={e => setAllowDownload(e.target.checked)}
                style={{ accentColor: '#3B82F6' }}
              />
              <label htmlFor="allowDl" style={{ fontSize: 13, color: 'var(--text-primary)' }}>Allow recipient to download original file</label>
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary" style={{ marginTop: 8 }}>
              {loading ? 'Generating Link...' : 'Create Secure Share Link'}
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Anyone with this link can view or download according to your permissions:</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="text" readOnly value={generatedUrl} className="input" style={{ fontSize: 12 }} />
              <button onClick={copyToClipboard} className="btn btn-primary">
                {copied ? <Check size={16} /> : <Copy size={16} />}
              </button>
            </div>
            <button onClick={onClose} className="btn btn-secondary" style={{ width: '100%' }}>Done</button>
          </div>
        )}
      </div>
    </div>
  );
};
