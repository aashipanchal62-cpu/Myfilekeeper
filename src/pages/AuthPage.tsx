import React, { useState } from 'react';
import {
  HardDrive,
  Lock,
  Mail,
  User,
  Smartphone,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
  WifiOff
} from 'lucide-react';
import { api } from '../services/api.js';

interface AuthPageProps {
  onAuthSuccess: (user: any, device: any) => void;
  isOnline: boolean;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onAuthSuccess, isOnline }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [loginId, setLoginId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deviceName, setDeviceName] = useState(
    navigator.userAgent.includes('Mobile') ? 'Mobile Device' : 'Desktop Workstation'
  );
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      if (mode === 'register') {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        if (!termsAccepted) {
          throw new Error('You must accept terms and conditions.');
        }

        const data = await api.register({
          login_id: loginId.trim(),
          email: email.trim(),
          password,
          device_name: deviceName.trim(),
          device_type: navigator.userAgent.includes('Mobile') ? 'mobile' : 'desktop',
          client_type: 'pwa'
        });

        // Store offline unlock token for future offline unlocking
        if (data.tokens?.offlineUnlockToken) {
          localStorage.setItem('mfk_offline_token', data.tokens.offlineUnlockToken);
          localStorage.setItem('mfk_cached_user', JSON.stringify(data.user));
          localStorage.setItem('mfk_cached_device', JSON.stringify(data.device));
        }

        onAuthSuccess(data.user, data.device);
      } else {
        // If offline, check if previously authorized device can unlock locally
        if (!isOnline) {
          const offlineToken = localStorage.getItem('mfk_offline_token');
          const cachedUser = localStorage.getItem('mfk_cached_user');
          const cachedDevice = localStorage.getItem('mfk_cached_device');

          if (offlineToken && cachedUser && cachedDevice) {
            onAuthSuccess(JSON.parse(cachedUser), JSON.parse(cachedDevice));
            return;
          } else {
            throw new Error('Device not previously authorized for offline unlock. Connect to internet first.');
          }
        }

        const data = await api.login({
          identifier: identifier.trim(),
          password,
          device_name: deviceName.trim(),
          device_type: navigator.userAgent.includes('Mobile') ? 'mobile' : 'desktop',
          client_type: 'pwa'
        });

        if (data.tokens?.offlineUnlockToken) {
          localStorage.setItem('mfk_offline_token', data.tokens.offlineUnlockToken);
          localStorage.setItem('mfk_cached_user', JSON.stringify(data.user));
          localStorage.setItem('mfk_cached_device', JSON.stringify(data.device));
        }

        onAuthSuccess(data.user, data.device);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', padding: 20 }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 440, padding: 36 }}>
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: 'linear-gradient(135deg, #3B82F6, #2563EB)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', boxShadow: '0 8px 24px rgba(37,99,235,0.4)' }}>
            <HardDrive size={28} color="#FFF" />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.4px' }}>MY FILE KEEPER</h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            {mode === 'login' ? 'Sign in to access your synchronized library' : 'Create your personal cloud storage account'}
          </p>
        </div>

        {!isOnline && (
          <div style={{ padding: '10px 14px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, color: '#FCA5A5', fontSize: 12, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <WifiOff size={16} />
            <span>Offline Mode: Previously authorized devices can unlock locally.</span>
          </div>
        )}

        {errorMsg && (
          <div style={{ padding: '10px 14px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 10, color: '#FCA5A5', fontSize: 13, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'register' ? (
            <>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Login ID</label>
                <div style={{ position: 'relative', marginTop: 4 }}>
                  <User size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    className="input"
                    style={{ paddingLeft: 38 }}
                    placeholder="Choose a unique Login ID"
                    value={loginId}
                    onChange={e => setLoginId(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Email Address</label>
                <div style={{ position: 'relative', marginTop: 4 }}>
                  <Mail size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="email"
                    className="input"
                    style={{ paddingLeft: 38 }}
                    placeholder="you@domain.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
            </>
          ) : (
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Login ID or Email</label>
              <div style={{ position: 'relative', marginTop: 4 }}>
                <User size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  className="input"
                  style={{ paddingLeft: 38 }}
                  placeholder="Enter your Login ID or Email"
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Password</label>
            <div style={{ position: 'relative', marginTop: 4 }}>
              <Lock size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type={showPassword ? 'text' : 'password'}
                className="input"
                style={{ paddingLeft: 38, paddingRight: 38 }}
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="btn btn-ghost"
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', padding: 4 }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input"
                  style={{ marginTop: 4 }}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Device Name for Authorization</label>
                <div style={{ position: 'relative', marginTop: 4 }}>
                  <Smartphone size={16} color="var(--text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    className="input"
                    style={{ paddingLeft: 38 }}
                    value={deviceName}
                    onChange={e => setDeviceName(e.target.value)}
                    required
                  />
                </div>
              </div>
            </>
          )}

          <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: '100%', height: 42, marginTop: 8 }}>
            {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create My Account'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: 20 }}>
          <button
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErrorMsg(''); }}
            className="btn btn-ghost"
            style={{ fontSize: 13, color: '#3B82F6' }}
          >
            {mode === 'login' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    </div>
  );
};
