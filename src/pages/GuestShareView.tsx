import React, { useState, useEffect } from 'react';
import {
  Download,
  Lock,
  FileText,
  AlertCircle,
  HardDrive,
  CheckCircle
} from 'lucide-react';
import { api } from '../services/api.js';

interface GuestShareViewProps {
  shareToken: string;
}

export const GuestShareView: React.FC<GuestShareViewProps> = ({ shareToken }) => {
  const [shareData, setShareData] = useState<any | null>(null);
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    api.resolveSharedLink(shareToken)
      .then(data => {
        if (data.error) setErrorMsg(data.error);
        else setShareData(data);
      })
      .catch(err => setErrorMsg(err.message || 'Link invalid or expired'))
      .finally(() => setLoading(false));
  }, [shareToken]);

  const handleDownload = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setDownloading(true);
    setErrorMsg('');

    try {
      const blob = await api.downloadSharedFile(shareToken, password);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = shareData.item?.name || 'shared-file';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorMsg(err.message || 'Download authorization failed');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <p style={{ color: 'var(--text-muted)' }}>Verifying shared link permissions...</p>
      </div>
    );
  }

  if (errorMsg && !shareData) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', padding: 20 }}>
        <div className="glass-card" style={{ maxWidth: 460, padding: 36, textAlign: 'center' }}>
          <AlertCircle size={44} color="#EF4444" style={{ margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Link Unavailable</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>{errorMsg}</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', padding: 20 }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 480, padding: 36, textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: 14, background: 'linear-gradient(135deg, #3B82F6, #2563EB)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px', boxShadow: '0 8px 20px rgba(37,99,235,0.4)' }}>
          <FileText size={28} color="#FFF" />
        </div>

        <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 6 }}>{shareData?.item?.name}</h2>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 24 }}>
          {shareData?.item?.size_bytes ? `${(shareData.item.size_bytes / (1024 * 1024)).toFixed(2)} MB` : ''} • Shared securely via My File Keeper
        </div>

        {errorMsg && (
          <div style={{ padding: '10px 14px', background: 'rgba(239,68,68,0.15)', borderRadius: 8, color: '#FCA5A5', fontSize: 13, marginBottom: 16 }}>
            {errorMsg}
          </div>
        )}

        {shareData?.requires_password ? (
          <form onSubmit={handleDownload} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ position: 'relative' }}>
              <Lock size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="password"
                className="input"
                style={{ paddingLeft: 38 }}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password to access this file"
                required
              />
            </div>
            <button type="submit" disabled={downloading} className="btn btn-primary" style={{ height: 42 }}>
              <Download size={16} /> {downloading ? 'Decrypting & Downloading...' : 'Unlock & Download File'}
            </button>
          </form>
        ) : (
          <button onClick={() => handleDownload()} disabled={downloading} className="btn btn-primary" style={{ width: '100%', height: 42 }}>
            <Download size={16} /> {downloading ? 'Preparing Download...' : 'Download File'}
          </button>
        )}
      </div>
    </div>
  );
};
