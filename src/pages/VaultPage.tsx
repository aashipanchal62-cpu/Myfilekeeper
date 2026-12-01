import React, { useState, useEffect } from 'react';
import {
  Lock,
  Unlock,
  Key,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Download,
  Trash2,
  Eye,
  EyeOff,
  AlertCircle,
  FileText
} from 'lucide-react';
import { VaultCrypto } from '../vault/crypto.js';
import { api, FileItem } from '../services/api.js';

export const VaultPage: React.FC = () => {
  const [isInitialized, setIsInitialized] = useState<boolean | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null);
  const [vaultFiles, setVaultFiles] = useState<FileItem[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Setup form state
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [recoveryKeyDisplay, setRecoveryKeyDisplay] = useState('');

  // Unlock form state
  const [unlockPin, setUnlockPin] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');

  // Check vault status from backend
  const checkStatus = async () => {
    try {
      const meta = await api.getVaultMeta();
      setIsInitialized(meta.is_initialized);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to check vault status');
    }
  };

  useEffect(() => {
    checkStatus();
  }, []);

  // Fetch encrypted vault files once unlocked
  const loadVaultFiles = async () => {
    if (!isUnlocked) return;
    try {
      const res = await api.getVaultFiles();
      setVaultFiles(res.files || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (isUnlocked) {
      loadVaultFiles();
    }
  }, [isUnlocked]);

  // Setup Handler
  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4) {
      setErrorMsg('PIN / Password must be at least 4 characters.');
      return;
    }
    if (pin !== confirmPin) {
      setErrorMsg('PINs do not match.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const result = await VaultCrypto.initializeVault(pin);
      await api.setupVault({
        encrypted_master_key: result.encryptedMasterKey,
        salt: result.salt,
        iv: result.iv,
        recovery_key_envelope: result.recoveryEnvelope,
        recovery_salt: result.recoverySalt,
        recovery_iv: result.recoveryIv,
        auto_lock_minutes: 10
      });

      setRecoveryKeyDisplay(result.recoveryKey);
      setIsInitialized(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'Setup failed');
    } finally {
      setLoading(false);
    }
  };

  // Unlock Handler
  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const meta = await api.getVaultMeta();
      if (!meta.is_initialized) throw new Error('Vault not initialized');

      let unlockedKey: CryptoKey;
      if (useRecovery) {
        unlockedKey = await VaultCrypto.unlockWithRecoveryKey(recoveryInput, {
          recoveryEnvelope: meta.recovery_key_envelope,
          recoverySalt: meta.recovery_salt,
          recoveryIv: meta.recovery_iv
        });
      } else {
        unlockedKey = await VaultCrypto.unlockWithPin(unlockPin, {
          encryptedMasterKey: meta.encrypted_master_key,
          salt: meta.salt,
          iv: meta.iv
        });
      }

      setMasterKey(unlockedKey);
      setIsUnlocked(true);
      setUnlockPin('');
      setRecoveryInput('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to unlock Private Vault');
    } finally {
      setLoading(false);
    }
  };

  // Lock Handler
  const handleLock = () => {
    setMasterKey(null);
    setIsUnlocked(false);
    setVaultFiles([]);
  };

  // Client-Side Encrypt and Upload
  const handleEncryptAndUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0 || !masterKey) return;
    const file = e.target.files[0];
    setLoading(true);
    setErrorMsg('');

    try {
      const encryptedBlob = await VaultCrypto.encryptFile(file, masterKey);
      await api.uploadVaultFile(encryptedBlob, file.name);
      await loadVaultFiles();
    } catch (err: any) {
      setErrorMsg(err.message || 'Encryption or upload failed');
    } finally {
      setLoading(false);
    }
  };

  // Client-Side Decrypt and Download
  const handleDecryptAndDownload = async (file: FileItem) => {
    if (!masterKey) return;
    setLoading(true);
    try {
      const encryptedBlob = await api.downloadVaultFileBlob(file.id);
      const decryptedBlob = await VaultCrypto.decryptFile(encryptedBlob, masterKey, file.mime_type);

      const url = URL.createObjectURL(decryptedBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`Decryption failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Delete Vault File
  const handleDeleteVaultFile = async (fileId: string) => {
    if (!confirm('Are you sure you want to permanently delete this encrypted Vault file?')) return;
    try {
      const res = await fetch(`/api/vault/files/${fileId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${api.getToken()}` }
      });
      if (res.ok) {
        setVaultFiles(vaultFiles.filter(f => f.id !== fileId));
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #F43F5E, #E11D48)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Lock size={20} color="#FFF" />
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Private Encrypted Vault</h2>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            End-to-end client-side encryption using AES-256-GCM. Files are encrypted on your device before cloud storage.
          </p>
        </div>

        {isUnlocked && (
          <button onClick={handleLock} className="btn btn-secondary" style={{ color: '#F43F5E', borderColor: '#F43F5E' }}>
            <Lock size={15} /> Lock Vault
          </button>
        )}
      </div>

      {errorMsg && (
        <div style={{ padding: '12px 16px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, color: '#FCA5A5', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Case 1: Vault Not Initialized -> Initial Setup */}
      {isInitialized === false && !recoveryKeyDisplay && (
        <div className="glass-card" style={{ maxWidth: 520, margin: '20px auto', padding: 32 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Setup Private Vault</h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>
            Create a secure Master PIN or Password. This key never leaves your device unencrypted.
          </p>

          <form onSubmit={handleSetup} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Enter Master PIN / Password</label>
              <div style={{ position: 'relative', marginTop: 6 }}>
                <input
                  type={showPin ? 'text' : 'password'}
                  className="input"
                  value={pin}
                  onChange={e => setPin(e.target.value)}
                  placeholder="Enter 4-8 digit PIN or strong password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  className="btn btn-ghost"
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', padding: 4 }}
                >
                  {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Confirm PIN / Password</label>
              <input
                type={showPin ? 'text' : 'password'}
                className="input"
                style={{ marginTop: 6 }}
                value={confirmPin}
                onChange={e => setConfirmPin(e.target.value)}
                placeholder="Confirm your PIN"
                required
              />
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary" style={{ marginTop: 8 }}>
              {loading ? 'Deriving Keys...' : 'Initialize & Encrypt Vault'}
            </button>
          </form>
        </div>
      )}

      {/* Display Recovery Key after setup */}
      {recoveryKeyDisplay && (
        <div className="glass-card" style={{ maxWidth: 580, margin: '20px auto', padding: 32, border: '1px solid #10B981' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#10B981', marginBottom: 12 }}>
            <ShieldCheck size={24} />
            <h3 style={{ fontSize: 18, fontWeight: 700 }}>Vault Initialized Successfully</h3>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            IMPORTANT: Save your Master Recovery Key in a secure place. If you forget your PIN, this is the only way to recover your encrypted files.
          </p>
          <div style={{ padding: 14, background: '#0F172A', borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)', fontFamily: 'monospace', fontSize: 13, wordBreak: 'break-all', color: '#38BDF8', marginBottom: 20 }}>
            {recoveryKeyDisplay}
          </div>
          <button onClick={() => setRecoveryKeyDisplay('')} className="btn btn-primary" style={{ width: '100%' }}>
            I Have Saved My Recovery Key
          </button>
        </div>
      )}

      {/* Case 2: Vault Initialized but Locked -> Unlock Modal */}
      {isInitialized && !isUnlocked && !recoveryKeyDisplay && (
        <div className="glass-card" style={{ maxWidth: 440, margin: '40px auto', padding: 32, textAlign: 'center' }}>
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(244,63,94,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Lock size={32} color="#F43F5E" />
          </div>
          <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>Vault is Locked</h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 24 }}>
            {useRecovery ? 'Enter your 64-character Emergency Recovery Key' : 'Enter your Master PIN / Password to decrypt'}
          </p>

          <form onSubmit={handleUnlock} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {!useRecovery ? (
              <input
                type="password"
                className="input"
                style={{ textAlign: 'center', letterSpacing: 4, fontSize: 18 }}
                value={unlockPin}
                onChange={e => setUnlockPin(e.target.value)}
                placeholder="••••"
                autoFocus
                required
              />
            ) : (
              <textarea
                className="input"
                style={{ fontFamily: 'monospace', fontSize: 12, height: 80 }}
                value={recoveryInput}
                onChange={e => setRecoveryInput(e.target.value)}
                placeholder="Paste recovery key hex string"
                required
              />
            )}

            <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: '100%' }}>
              <Unlock size={16} /> {loading ? 'Decrypting Key...' : 'Unlock Vault'}
            </button>
          </form>

          <div style={{ marginTop: 18 }}>
            <button
              onClick={() => { setUseRecovery(!useRecovery); setErrorMsg(''); }}
              className="btn btn-ghost"
              style={{ fontSize: 12, color: 'var(--text-muted)' }}
            >
              {useRecovery ? 'Use Master PIN instead' : 'Lost PIN? Use Recovery Key'}
            </button>
          </div>
        </div>
      )}

      {/* Case 3: Vault Unlocked -> File Manager */}
      {isUnlocked && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Action Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#10B981', fontSize: 13, fontWeight: 600 }}>
              <ShieldCheck size={18} />
              <span>Decryption session active (AES-256-GCM Master Key Loaded)</span>
            </div>

            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <Upload size={16} /> Encrypt & Add File
              <input type="file" onChange={handleEncryptAndUpload} style={{ display: 'none' }} />
            </label>
          </div>

          {/* Files List */}
          <div className="glass-card" style={{ overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                  <th style={{ padding: '12px 18px' }}>Filename</th>
                  <th style={{ padding: '12px 18px' }}>Encrypted Size</th>
                  <th style={{ padding: '12px 18px' }}>Algorithm</th>
                  <th style={{ padding: '12px 18px' }}>Date Added</th>
                  <th style={{ padding: '12px 18px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {vaultFiles.map(file => (
                  <tr key={file.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '14px 18px', fontWeight: 600 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Lock size={16} color="#F43F5E" />
                        <span>{file.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>
                      {(file.size_bytes / (1024 * 1024)).toFixed(2)} MB
                    </td>
                    <td style={{ padding: '14px 18px' }}>
                      <span className="badge badge-purple">AES-256-GCM</span>
                    </td>
                    <td style={{ padding: '14px 18px', color: 'var(--text-muted)' }}>
                      {new Date(file.created_at).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                        <button
                          onClick={() => handleDecryptAndDownload(file)}
                          className="btn btn-secondary"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                          title="Decrypt with Master Key and Download"
                        >
                          <Download size={14} /> Decrypt & Export
                        </button>
                        <button
                          onClick={() => handleDeleteVaultFile(file.id)}
                          className="btn btn-ghost"
                          style={{ padding: 6, color: '#EF4444' }}
                          title="Permanently Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {vaultFiles.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                      Your Private Vault is empty. Click "Encrypt & Add File" to securely store confidential documents.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
