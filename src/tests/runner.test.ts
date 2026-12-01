import test from 'node:test';
import assert from 'node:assert/strict';
import { buildServer } from '../server.js';
import { AuthService } from '../authentication/auth.service.js';
import { db } from '../database/db.js';

test('My File Keeper Backend Integration Suite', async (t) => {
  let app: any;
  let userToken: string;
  let userId: string;
  let deviceId: string;
  let folderId: string;
  let fileId: string;

  app = await buildServer();

  await t.test('1. Health Check returns healthy', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.status, 'healthy');
    assert.equal(body.version, '3.0.0');
  });

  const uid = 'user_' + Date.now();
  await t.test('2. Registration creates user, device and auth tokens', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        login_id: uid,
        email: `${uid}@myfilekeeper.local`,
        password: 'Password123!',
        device_name: 'Workstation Alpha',
        device_type: 'desktop',
        client_type: 'pwa'
      }
    });

    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.payload);
    assert.equal(body.success, true);
    assert.equal(body.user.login_id, uid);
    assert.ok(body.tokens.accessToken);
    assert.ok(body.tokens.offlineUnlockToken);

    userToken = body.tokens.accessToken;
    userId = body.user.id;
    deviceId = body.device.id;
  });

  await t.test('3. Authenticates session and returns profile', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${userToken}` }
    });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.payload);
    assert.equal(body.user.id, userId);
    assert.equal(body.device.id, deviceId);
  });

  await t.test('4. Folder creation & hierarchy', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/folders',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { name: 'Finance Documents', color: '#10B981' }
    });
    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.payload);
    assert.equal(body.folder.name, 'Finance Documents');
    folderId = body.folder.id;
  });

  await t.test('5. Chunked upload initialization & completion', async () => {
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/files/upload/init',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        filename: 'tax_return_2026.pdf',
        total_size: 4096,
        chunk_size: 4096,
        mime_type: 'application/pdf',
        folder_id: folderId
      }
    });
    assert.equal(initRes.statusCode, 201);
    const initBody = JSON.parse(initRes.payload);

    const completeRes = await app.inject({
      method: 'POST',
      url: '/api/files/upload/complete',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        session_id: initBody.session_id,
        parts: [],
        folder_id: folderId
      }
    });
    assert.equal(completeRes.statusCode, 201);
    const compBody = JSON.parse(completeRes.payload);
    assert.equal(compBody.file.name, 'tax_return_2026.pdf');
    assert.equal(compBody.file.category, 'pdf');
    fileId = compBody.file.id;
  });

  await t.test('6. Secure sharing link with password protection', async () => {
    const shareRes = await app.inject({
      method: 'POST',
      url: '/api/sharing/create',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        item_type: 'file',
        item_id: fileId,
        password: 'VaultPass2026!',
        allow_download: true,
        expires_in_hours: 48
      }
    });
    assert.equal(shareRes.statusCode, 201);
    const shareBody = JSON.parse(shareRes.payload);
    assert.ok(shareBody.share_token);

    // Guest lookup
    const guestRes = await app.inject({
      method: 'GET',
      url: `/api/share/${shareBody.share_token}`
    });
    assert.equal(guestRes.statusCode, 200);
    const guestBody = JSON.parse(guestRes.payload);
    assert.equal(guestBody.requires_password, true);
    assert.equal(guestBody.item.name, 'tax_return_2026.pdf');
  });

  await t.test('7. Zero-Knowledge Private Vault envelope storage', async () => {
    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/vault/setup',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        encrypted_master_key: 'AES_GCM_ENCRYPTED_KEY_ENVELOPE_DATA',
        salt: 'randomSaltHex123',
        iv: 'randomIvHex123',
        recovery_key_envelope: 'RECOVERY_ENVELOPE_KEY_DATA',
        recovery_salt: 'recSaltHex',
        recovery_iv: 'recIvHex',
        auto_lock_minutes: 10
      }
    });
    assert.equal(setupRes.statusCode, 201);

    const metaRes = await app.inject({
      method: 'GET',
      url: '/api/vault/meta',
      headers: { authorization: `Bearer ${userToken}` }
    });
    assert.equal(metaRes.statusCode, 200);
    const metaBody = JSON.parse(metaRes.payload);
    assert.equal(metaBody.is_initialized, true);
    assert.equal(metaBody.auto_lock_minutes, 10);
  });

  await t.test('8. Independent Cloud Backup snapshot creation', async () => {
    const backupRes = await app.inject({
      method: 'POST',
      url: '/api/backup/cloud/start',
      headers: { authorization: `Bearer ${userToken}` }
    });
    assert.equal(backupRes.statusCode, 201);
    const backupBody = JSON.parse(backupRes.payload);
    assert.equal(backupBody.success, true);
    assert.equal(backupBody.job.status, 'completed');
  });

  await t.test('9. Storage analytics reporting', async () => {
    const analyticsRes = await app.inject({
      method: 'GET',
      url: '/api/analytics',
      headers: { authorization: `Bearer ${userToken}` }
    });
    assert.equal(analyticsRes.statusCode, 200);
    const analytics = JSON.parse(analyticsRes.payload);
    assert.ok(analytics.storage.quota_bytes > 0);
    assert.equal(analytics.devices_count, 1);
  });
});
