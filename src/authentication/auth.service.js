"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const db_js_1 = require("../database/db.js");
const config_js_1 = require("../config.js");
class AuthService {
    static ITERATIONS = 100000;
    static KEYLEN = 64;
    static DIGEST = 'sha512';
    static hashPassword(password) {
        const salt = crypto_1.default.randomBytes(16).toString('hex');
        const hash = crypto_1.default.pbkdf2Sync(password, salt, this.ITERATIONS, this.KEYLEN, this.DIGEST).toString('hex');
        return `${salt}:${this.ITERATIONS}:${hash}`;
    }
    static verifyPassword(password, storedHash) {
        try {
            const [salt, iterStr, originalHash] = storedHash.split(':');
            const iterations = parseInt(iterStr, 10);
            const computedHash = crypto_1.default.pbkdf2Sync(password, salt, iterations, this.KEYLEN, this.DIGEST).toString('hex');
            return crypto_1.default.timingSafeEqual(Buffer.from(computedHash, 'hex'), Buffer.from(originalHash, 'hex'));
        }
        catch {
            return false;
        }
    }
    static generateToken() {
        return crypto_1.default.randomBytes(32).toString('hex');
    }
    static hashToken(token) {
        return crypto_1.default.createHash('sha256').update(token).digest('hex');
    }
    static async register(params) {
        const existing = await db_js_1.db.findUserByEmailOrLogin(params.email);
        if (existing) {
            throw new Error('An account with this email already exists.');
        }
        const existingLogin = await db_js_1.db.findUserByEmailOrLogin(params.login_id);
        if (existingLogin) {
            throw new Error('This Login ID is already taken. Please choose another.');
        }
        const passwordHash = this.hashPassword(params.password);
        const user = await db_js_1.db.createUser({
            login_id: params.login_id.trim(),
            email: params.email.toLowerCase().trim(),
            password_hash: passwordHash,
            status: 'active',
            storage_quota_bytes: config_js_1.config.DEFAULT_QUOTA_BYTES
        });
        const device = await db_js_1.db.registerDevice({
            user_id: user.id,
            device_name: params.device_name || 'My Device',
            device_type: params.device_type || 'desktop',
            client_type: params.client_type || 'pwa',
            public_key: params.public_key
        });
        const rawToken = this.generateToken();
        const tokenHash = this.hashToken(rawToken);
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const session = await db_js_1.db.createSession({
            user_id: user.id,
            device_id: device.id,
            token_hash: tokenHash,
            expires_at: expiresAt
        });
        // Offline unlock token with device-specific HMAC signature
        const offlinePayload = JSON.stringify({ userId: user.id, deviceId: device.id, exp: Date.now() + 90 * 24 * 60 * 60 * 1000 });
        const offlineSig = crypto_1.default.createHmac('sha256', config_js_1.config.JWT_SECRET).update(offlinePayload).digest('hex');
        const offlineUnlockToken = Buffer.from(offlinePayload).toString('base64') + '.' + offlineSig;
        await db_js_1.db.logActivity({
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
    static async login(params) {
        const user = await db_js_1.db.findUserByEmailOrLogin(params.identifier);
        if (!user) {
            throw new Error('Invalid login credentials.');
        }
        if (!this.verifyPassword(params.password, user.password_hash)) {
            throw new Error('Invalid login credentials.');
        }
        let device;
        if (params.device_id) {
            device = await db_js_1.db.getDeviceById(params.device_id);
            if (device && device.user_id === user.id && !device.is_revoked) {
                await db_js_1.db.updateDeviceHeartbeat(device.id);
            }
            else {
                device = undefined;
            }
        }
        if (!device) {
            device = await db_js_1.db.registerDevice({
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
        const session = await db_js_1.db.createSession({
            user_id: user.id,
            device_id: device.id,
            token_hash: tokenHash,
            expires_at: expiresAt
        });
        const offlinePayload = JSON.stringify({ userId: user.id, deviceId: device.id, exp: Date.now() + 90 * 24 * 60 * 60 * 1000 });
        const offlineSig = crypto_1.default.createHmac('sha256', config_js_1.config.JWT_SECRET).update(offlinePayload).digest('hex');
        const offlineUnlockToken = Buffer.from(offlinePayload).toString('base64') + '.' + offlineSig;
        await db_js_1.db.logActivity({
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
    static async authenticateSession(token) {
        const tokenHash = this.hashToken(token);
        const session = await db_js_1.db.getSessionByTokenHash(tokenHash);
        if (!session || session.is_revoked)
            return null;
        if (new Date(session.expires_at).getTime() < Date.now()) {
            return null;
        }
        const device = await db_js_1.db.getDeviceById(session.device_id);
        if (!device || device.is_revoked) {
            return null;
        }
        const user = await db_js_1.db.findUserById(session.user_id);
        if (!user || user.status !== 'active') {
            return null;
        }
        // Update heartbeat
        await db_js_1.db.updateDeviceHeartbeat(device.id);
        return { user, device, session };
    }
}
exports.AuthService = AuthService;
