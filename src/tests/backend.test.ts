import { describe, it, expect, beforeAll } from 'vitest';
import { buildServer } from '../server.js';
import { AuthService } from '../authentication/auth.service.js';
import { db } from '../database/db.js';

describe('My File Keeper - Backend Core Test Suite', () => {
  let app: any;
  let userToken: string;
  let userId: string;
  let deviceId: string;
  let folderId: string;
  let fileId: string;

  beforeAll(async () => {
    app = await buildServer();
  });

  it('Health Check endpoint should return healthy', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/health'
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('healthy');
    expect(body.version).toBe('3.0.0');
  });

  it('Should successfully register a new user and device', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        login_id: 'testuser',
        email: 'test@myfilekeeper.local',
        password: 'Password123!',
        device_name: 'Test Workstation',
        device_type: 'desktop',
        client_type: 'pwa'
      }
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.success).toBe(true);
    expect(body.user.login_id).toBe('testuser');
    expect(body.tokens.accessToken).toBeDefined();

    userToken = body.tokens.accessToken;
    userId = body.user.id;
    deviceId = body.device.id;
  });

  it('Should authenticate session and return current user profile', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: {
        authorization: `Bearer ${userToken}`
      }
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.user.id).toBe(userId);
    expect(body.device.id).toBe(deviceId);
  });

  it('Should create a folder and subfolder', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/folders',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { name: 'Documents', color: '#10B981' }
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.folder.name).toBe('Documents');
    folderId = body.folder.id;

    // Subfolder
    const subRes = await app.inject({
      method: 'POST',
      url: '/api/folders',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { name: 'Projects', parent_id: folderId }
    });
    expect(subRes.statusCode).toBe(201);
  });

  it('Should handle chunked multipart upload session and completion', async () => {
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/files/upload/init',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        filename: 'report.pdf',
        total_size: 1024,
        chunk_size: 1024,
        mime_type: 'application/pdf',
        folder_id: folderId
      }
    });

    expect(initRes.statusCode).toBe(201);
    const initBody = JSON.parse(initRes.payload);
    const sessionId = initBody.session_id;

    // Direct completion test with mock part
    const completeRes = await app.inject({
      method: 'POST',
      url: '/api/files/upload/complete',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        session_id: sessionId,
        parts: [],
        folder_id: folderId
      }
    });

    expect(completeRes.statusCode).toBe(201);
    const compBody = JSON.parse(completeRes.payload);
    expect(compBody.file.name).toBe('report.pdf');
    expect(compBody.file.category).toBe('pdf');
    fileId = compBody.file.id;
  });

  it('Should create a secure sharing link and verify public guest access', async () => {
    const shareRes = await app.inject({
      method: 'POST',
      url: '/api/sharing/create',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        item_type: 'file',
        item_id: fileId,
        password: 'SharePassword!',
        allow_download: true,
        expires_in_hours: 24
      }
    });

    expect(shareRes.statusCode).toBe(201);
    const shareBody = JSON.parse(shareRes.payload);
    const token = shareBody.share_token;

    // Guest resolves link info
    const guestRes = await app.inject({
      method: 'GET',
      url: `/api/share/${token}`
    });
    expect(guestRes.statusCode).toBe(200);
    const guestBody = JSON.parse(guestRes.payload);
    expect(guestBody.requires_password).toBe(true);
    expect(guestBody.item.name).toBe('report.pdf');
  });

  it('Should initialize Vault with Zero-Knowledge envelopes', async () => {
    const vaultRes = await app.inject({
      method: 'POST',
      url: '/api/vault/setup',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        encrypted_master_key: 'cipherTextEncryptedMasterKeyBase64',
        salt: 'randomSaltHex',
        iv: 'randomIvHex',
        recovery_key_envelope: 'cipherTextRecoveryEnvelopeBase64',
        recovery_salt: 'recoverySaltHex',
        recovery_iv: 'recoveryIvHex',
        auto_lock_minutes: 15
      }
    });

    expect(vaultRes.statusCode).toBe(201);

    const metaRes = await app.inject({
      method: 'GET',
      url: '/api/vault/meta',
      headers: { authorization: `Bearer ${userToken}` }
    });
    expect(metaRes.statusCode).toBe(200);
    const metaBody = JSON.parse(metaRes.payload);
    expect(metaBody.is_initialized).toBe(true);
    expect(metaBody.auto_lock_minutes).toBe(15);
  });

  it('Should trigger an independent cloud backup snapshot and generate manifest', async () => {
    const backupRes = await app.inject({
      method: 'POST',
      url: '/api/backup/cloud/start',
      headers: { authorization: `Bearer ${userToken}` }
    });

    expect(backupRes.statusCode).toBe(201);
    const backupBody = JSON.parse(backupRes.payload);
    expect(backupBody.success).toBe(true);
    expect(backupBody.job.status).toBe('completed');
    expect(backupBody.manifest_checksum).toBeDefined();
  });

  it('Should return accurate storage analytics', async () => {
    const analyticsRes = await app.inject({
      method: 'GET',
      url: '/api/analytics',
      headers: { authorization: `Bearer ${userToken}` }
    });

    expect(analyticsRes.statusCode).toBe(200);
    const analytics = JSON.parse(analyticsRes.payload);
    expect(analytics.storage.quota_bytes).toBeGreaterThan(0);
    expect(analytics.devices_count).toBe(1);
    expect(analytics.backups.cloud_backups_count).toBe(1);
  });
});
