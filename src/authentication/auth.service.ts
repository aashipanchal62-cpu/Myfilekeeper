import crypto from 'crypto';
import { db, User, Device, Session } from '../database/db.js';
import { config } from '../config.js';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  offlineUnlockToken: string;
  expiresIn: number;
}

export class AuthService {
  private static ITERATIONS = 100000;
  private static KEYLEN = 64;
  private static DIGEST = 'sha512';

  public static hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, this.ITERATIONS, this.KEYLEN, this.DIGEST).toString('hex');
    return `${salt}:${this.ITERATIONS}:${hash}`;
  }

  public static verifyPassword(password: string, storedHash: string): boolean {
    try {
      const [salt, iterStr, originalHash] = storedHash.split(':');
      const iterations = parseInt(iterStr, 10);
      const computedHash = crypto.pbkdf2Sync(password, salt, iterations, this.KEYLEN, this.DIGEST).toString('hex');
      return crypto.timingSafeEqual(Buffer.from(computedHash, 'hex'), Buffer.from(originalHash, 'hex'));
    } catch {
      return false;
    }
  }

  public static generateToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  public static hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  public static async register(params: {
    login_id: string;
    email: string;
    password: string;
    device_name: string;
    device_type: 'desktop' | 'mobile' | 'tablet' | 'browser';
    client_type: 'pwa' | 'browser' | 'tauri_desktop';
    public_key?: string;
  }): Promise<{ user: User; device: Device; session: Session; tokens: AuthTokens }> {
    const existing = await db.findUserByEmailOrLogin(params.email);
    if (existing) {
      throw new Error('An account with this email already exists.');
    }
    const existingLogin = await db.findUserByEmailOrLogin(params.login_id);
    if (existingLogin) {
      throw new Error('This Login ID is already taken. Please choose another.');
    }

    const passwordHash = this.hashPassword(params.password);
    const user = await db.createUser({
      login_id: params.login_id.trim(),
      email: params.email.toLowerCase().trim(),
      password_hash: passwordHash,
      status: 'active',
      storage_quota_bytes: config.DEFAULT_QUOTA_BYTES
    });

    const device = await db.registerDevice({
      user_id: user.id,
      device_name: params.device_name || 'My Device',
      device_type: params.device_type || 'desktop',
      client_type: params.client_type || 'pwa',
      public_key: params.public_key
    });

    const rawToken = this.generateToken();
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const session = await db.createSession({
      user_id: user.id,
      device_id: device.id,
      token_hash: tokenHash,
      expires_at: expiresAt
    });

    // Offline unlock token with device-specific HMAC signature
    const offlinePayload = JSON.stringify({ userId: user.id, deviceId: device.id, exp: Date.now() + 90 * 24 * 60 * 60 * 1000 });
    const offlineSig = crypto.createHmac('sha256', config.JWT_SECRET).update(offlinePayload).digest('hex');
    const offlineUnlockToken = Buffer.from(offlinePayload).toString('base64') + '.' + offlineSig;

    await db.logActivity({
      user_id: user.id,
      device_id: device.id,
      action: 'register',
      entity_type: 'device',
      entity_id: device.id,
      entity_name: device.device_name,
      details: { email: user.email, client_type: device.client_type }
    });

    return {
      user,
      device,
      session,
      tokens: {
        accessToken: rawToken,
        refreshToken: this.generateToken(),
        offlineUnlockToken,
        expiresIn: 30 * 24 * 60 * 60
      }
    };
  }

  public static async login(params: {
    identifier: string; // login_id or email
    password: string;
    device_id?: string;
    device_name?: string;
    device_type?: 'desktop' | 'mobile' | 'tablet' | 'browser';
    client_type?: 'pwa' | 'browser' | 'tauri_desktop';
    public_key?: string;
  }): Promise<{ user: User; device: Device; session: Session; tokens: AuthTokens }> {
    const user = await db.findUserByEmailOrLogin(params.identifier);
    if (!user) {
      throw new Error('Invalid login credentials.');
    }

    if (!this.verifyPassword(params.password, user.password_hash)) {
      throw new Error('Invalid login credentials.');
    }

    let device: Device | undefined;
    if (params.device_id) {
      device = await db.getDeviceById(params.device_id);
      if (device && device.user_id === user.id && !device.is_revoked) {
        await db.updateDeviceHeartbeat(device.id);
      } else {
        device = undefined;
      }
    }

    if (!device) {
      device = await db.registerDevice({
        user_id: user.id,
        device_name: params.device_name || 'Authorized Device',
        device_type: params.device_type || 'desktop',
        client_type: params.client_type || 'pwa',
        public_key: params.public_key
      });
    }

    const rawToken = this.generateToken();
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const session = await db.createSession({
      user_id: user.id,
      device_id: device.id,
      token_hash: tokenHash,
      expires_at: expiresAt
    });

    const offlinePayload = JSON.stringify({ userId: user.id, deviceId: device.id, exp: Date.now() + 90 * 24 * 60 * 60 * 1000 });
    const offlineSig = crypto.createHmac('sha256', config.JWT_SECRET).update(offlinePayload).digest('hex');
    const offlineUnlockToken = Buffer.from(offlinePayload).toString('base64') + '.' + offlineSig;

    await db.logActivity({
      user_id: user.id,
      device_id: device.id,
      action: 'login',
      entity_type: 'device',
      entity_id: device.id,
      entity_name: device.device_name,
      details: { client_type: device.client_type }
    });

    return {
      user,
      device,
      session,
      tokens: {
        accessToken: rawToken,
        refreshToken: this.generateToken(),
        offlineUnlockToken,
        expiresIn: 30 * 24 * 60 * 60
      }
    };
  }

  public static async authenticateSession(token: string): Promise<{ user: User; device: Device; session: Session } | null> {
    const tokenHash = this.hashToken(token);
    const session = await db.getSessionByTokenHash(tokenHash);
    if (!session || session.is_revoked) return null;

    if (new Date(session.expires_at).getTime() < Date.now()) {
      return null;
    }

    const device = await db.getDeviceById(session.device_id);
    if (!device || device.is_revoked) {
      return null;
    }

    const user = await db.findUserById(session.user_id);
    if (!user || user.status !== 'active') {
      return null;
    }

    // Update heartbeat
    await db.updateDeviceHeartbeat(device.id);

    return { user, device, session };
  }
}
