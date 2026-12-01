import React, { useState, useEffect } from 'react';
import {
  Settings,
  Smartphone,
  Monitor,
  ShieldCheck,
  Sun,
  Moon,
  Trash2,
  Lock,
  User,
  LogOut
} from 'lucide-react';
import { api, DeviceInfo, UserProfile } from '../services/api.js';

interface SettingsPageProps {
  user: UserProfile | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  autoSyncEnabled: boolean;
  onToggleAutoSync: () => void;
  onLogoutAll: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  user,
  theme,
  onToggleTheme,
  autoSyncEnabled,
  onToggleAutoSync,
  onLogoutAll
}) => {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [fontSize, setFontSize] = useState<'small' | 'medium' | 'large'>('medium');

  const loadDevices = async () => {
    try {
      const res = await api.getDevices();
      setDevices(res.devices || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const handleRevokeDevice = async (deviceId: string) => {
    if (!confirm('Revoking this device will immediately invalidate its offline and online sessions. Proceed?')) return;
    try {
      await api.revokeDevice(deviceId);
      await loadDevices();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div style={{ padding: '28px 32px', flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 900 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #475569, #334155)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Settings size={20} color="#FFF" />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Application Settings</h2>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
          Manage your account profile, authorized devices, and appearance preferences.
        </p>
      </div>

      {/* Account Info Card */}
      <div className="glass-card" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <User size={18} color="#3B82F6" /> Account Profile
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, fontSize: 13 }}>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Login ID</div>
            <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)', marginTop: 2 }}>{user?.login_id}</div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Email Address</div>
            <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)', marginTop: 2 }}>{user?.email}</div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Storage Quota</div>
            <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)', marginTop: 2 }}>
              {((user?.storage_quota_bytes || 0) / (1024 * 1024 * 1024)).toFixed(0)} GB High-Performance Cloud
            </div>
          </div>
        </div>
      </div>

      {/* Appearance Card */}
      <div className="glass-card" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Appearance & Display</h3>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Theme Mode</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Currently using {theme} mode</div>
          </div>
          <button onClick={onToggleTheme} className="btn btn-secondary">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode</span>
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, paddingTop: 18, borderTop: '1px solid var(--border-color)' }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Automatic Offline Syncing</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Automatically download all cloud files to this device whenever online
            </div>
          </div>
          <button onClick={onToggleAutoSync} className={`btn ${autoSyncEnabled ? 'btn-primary' : 'btn-secondary'}`}>
            <span>{autoSyncEnabled ? 'Enabled (ON)' : 'Disabled (OFF)'}</span>
          </button>
        </div>
      </div>

      {/* Registered Multi-Device List */}
      <div className="glass-card" style={{ padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>Authorized Multi-Device Sessions</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              Server-managed device registration. Revoking a device immediately invalidates its tokens upon reconnect.
            </p>
          </div>
          <button onClick={onLogoutAll} className="btn btn-danger" style={{ fontSize: 12, padding: '6px 12px' }}>
            <LogOut size={14} /> Log Out All Devices
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {devices.map(device => (
            <div
              key={device.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                borderRadius: 10,
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {device.device_type === 'mobile' ? <Smartphone size={20} color="#3B82F6" /> : <Monitor size={20} color="#10B981" />}
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{device.device_name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    Client: {device.client_type} • Registered: {new Date(device.registered_at).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div>
                {device.is_revoked ? (
                  <span className="badge badge-rose">Revoked</span>
                ) : (
                  <button
                    onClick={() => handleRevokeDevice(device.id)}
                    className="btn btn-ghost"
                    style={{ fontSize: 12, color: '#EF4444' }}
                  >
                    Revoke Access
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
