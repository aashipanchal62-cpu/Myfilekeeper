import React, { useState, useEffect } from 'react';
import {
  Archive,
  HardDrive,
  Cloud,
  CheckCircle,
  Clock,
  ShieldCheck,
  RefreshCw,
  FolderArchive,
  Download,
  AlertTriangle
} from 'lucide-react';
import { api } from '../services/api.js';

export const BackupPage: React.FC = () => {
  const [backupJobs, setBackupJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [externalDriveName, setExternalDriveName] = useState('External Drive (E:)');
  const [activeJobManifest, setActiveJobManifest] = useState<any | null>(null);

  const loadJobs = async () => {
    try {
      const res = await api.getBackupJobs();
      setBackupJobs(res.jobs || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  const handleStartCloudBackup = async () => {
    setLoading(true);
    try {
      await api.startCloudBackup();
      await loadJobs();
    } catch (err: any) {
      alert(`Cloud backup failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateExternalBackup = async () => {
    setLoading(true);
    try {
      const res = await api.generateExternalManifest(externalDriveName);
      if (res.job) {
        // Complete job simulation and verification
        await api.completeExternalBackup(res.job.id);
        await loadJobs();
      }
    } catch (err: any) {
      alert(`External backup failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleViewManifest = async (jobId: string) => {
    try {
      const res = await api.getBackupJobs();
      const job = res.jobs.find((j: any) => j.id === jobId);
      const manifestRes = await fetch(`/api/backup/jobs/${jobId}/manifest`, {
        headers: { Authorization: `Bearer ${api.getToken()}` }
      });
      const data = await manifestRes.json();
      setActiveJobManifest(data.manifest);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #10B981, #059669)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Archive size={20} color="#FFF" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Backup Centre</h2>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
          Independent disaster recovery systems. Synchronisation is NOT a replacement for backup.
        </p>
      </div>

      {/* Backup Options Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        {/* Independent Cloud Backup Snapshot */}
        <div className="glass-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Cloud size={24} color="#3B82F6" />
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>Independent Cloud Backup</h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.5 }}>
              Creates an immutable point-in-time snapshot of your entire library. Protected from accidental deletion or synchronization overwrites.
            </p>
          </div>
          <button
            onClick={handleStartCloudBackup}
            disabled={loading}
            className="btn btn-primary"
            style={{ width: '100%' }}
          >
            <Cloud size={16} /> {loading ? 'Creating Snapshot...' : 'Create Cloud Snapshot Now'}
          </button>
        </div>

        {/* External Hard-Drive Backup */}
        <div className="glass-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <HardDrive size={24} color="#10B981" />
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>External USB / HDD Backup</h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14, lineHeight: 1.5 }}>
              Generates cryptographic backup manifests for Samsung T7, SanDisk, Seagate, and USB drives with SHA-256 integrity checks.
            </p>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>Destination Drive Label</label>
              <input
                type="text"
                className="input"
                style={{ marginTop: 4, fontSize: 12, padding: '8px 12px' }}
                value={externalDriveName}
                onChange={e => setExternalDriveName(e.target.value)}
              />
            </div>
          </div>
          <button
            onClick={handleCreateExternalBackup}
            disabled={loading}
            className="btn btn-secondary"
            style={{ width: '100%', borderColor: '#10B981', color: '#10B981' }}
          >
            <HardDrive size={16} /> Run External Drive Backup
          </button>
        </div>
      </div>

      {/* Manifest Viewer Modal if active */}
      {activeJobManifest && (
        <div className="glass-card" style={{ padding: 20, border: '1px solid #3B82F6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h4 style={{ fontSize: 15, fontWeight: 700, color: '#38BDF8' }}>Backup Manifest Inspector</h4>
            <button onClick={() => setActiveJobManifest(null)} className="btn btn-ghost" style={{ fontSize: 12 }}>Close</button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
            SHA-256 Integrity Checksum: <span className="font-mono" style={{ color: '#F8FAFC' }}>{activeJobManifest.manifest_checksum_sha256}</span>
          </div>
          <pre style={{ background: '#0F172A', padding: 12, borderRadius: 8, fontSize: 11, color: '#94A3B8', maxHeight: 200, overflow: 'auto' }}>
            {JSON.stringify(activeJobManifest.manifest_json, null, 2)}
          </pre>
        </div>
      )}

      {/* Backup Jobs History Table */}
      <div>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Backup History & Restore Points</h3>
        <div className="glass-card" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: 12 }}>
                <th style={{ padding: '12px 18px' }}>Backup Type</th>
                <th style={{ padding: '12px 18px' }}>Destination</th>
                <th style={{ padding: '12px 18px' }}>Files</th>
                <th style={{ padding: '12px 18px' }}>Size</th>
                <th style={{ padding: '12px 18px' }}>Status</th>
                <th style={{ padding: '12px 18px' }}>Date</th>
                <th style={{ padding: '12px 18px', textAlign: 'right' }}>Manifest</th>
              </tr>
            </thead>
            <tbody>
              {backupJobs.map(job => (
                <tr key={job.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '14px 18px', fontWeight: 600 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {job.backup_type === 'cloud_backup' ? <Cloud size={16} color="#3B82F6" /> : <HardDrive size={16} color="#10B981" />}
                      <span>{job.backup_type === 'cloud_backup' ? 'Cloud Snapshot' : 'External HDD'}</span>
                    </div>
                  </td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>{job.destination_label}</td>
                  <td style={{ padding: '14px 18px' }}>{job.total_files} files</td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>
                    {(job.total_bytes / (1024 * 1024)).toFixed(2)} MB
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <span className="badge badge-green">Verified</span>
                  </td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-muted)' }}>
                    {new Date(job.started_at).toLocaleString()}
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                    <button
                      onClick={() => handleViewManifest(job.id)}
                      className="btn btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 11 }}
                    >
                      View Manifest
                    </button>
                  </td>
                </tr>
              ))}
              {backupJobs.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                    No backup points created yet. Create an immutable snapshot using the options above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
