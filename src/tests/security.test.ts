import test from 'node:test';
import assert from 'node:assert/strict';
import { buildServer } from '../server.js';
import { AuthService } from '../authentication/auth.service.js';
import { db } from '../database/db.js';

test('My File Keeper - Security Test Suite', async (t) => {
  const app = await buildServer();
  const time = Date.now();

  // Create User A
  const userARes = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      login_id: `alice_${time}`,
      email: `alice_${time}@security.local`,
      password: 'AliceStrongPass123!',
      device_name: "Alice's Laptop"
    }
  });
  const userAData = JSON.parse(userARes.payload);
  const tokenA = userAData.tokens.accessToken;

  // Create User B
  const userBRes = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      login_id: `bob_${time}`,
      email: `bob_${time}@security.local`,
      password: 'BobStrongPass123!',
      device_name: "Bob's Phone"
    }
  });
  const userBData = JSON.parse(userBRes.payload);
  const tokenB = userBData.tokens.accessToken;

  // Create a file under User A
  const fileARes = await app.inject({
    method: 'POST',
    url: '/api/files/upload/init',
    headers: { authorization: `Bearer ${tokenA}` },
    payload: {
      filename: 'alice_private_confidential.txt',
      total_size: 512,
      chunk_size: 512,
      mime_type: 'text/plain'
    }
  });
  const fileAInit = JSON.parse(fileARes.payload);
  const compRes = await app.inject({
    method: 'POST',
    url: '/api/files/upload/complete',
    headers: { authorization: `Bearer ${tokenA}` },
    payload: { session_id: fileAInit.session_id, parts: [] }
  });
  const fileA = JSON.parse(compRes.payload).file;

  await t.test('1. Cross-Account Access Prevention: User B cannot access User A file', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/files/${fileA.id}/download`,
      headers: { authorization: `Bearer ${tokenB}` }
    });
    // Must return 404 Not Found to prevent enumeration or access
    assert.equal(res.statusCode, 404);
  });

  await t.test('2. Cross-Account Update Prevention: User B cannot delete or rename User A file', async () => {
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/files/${fileA.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { name: 'hacked.txt' }
    });
    assert.equal(patchRes.statusCode, 404);

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/files/${fileA.id}`,
      headers: { authorization: `Bearer ${tokenB}` }
    });
    assert.equal(delRes.statusCode, 404);
  });

  await t.test('3. Unauthenticated Access Rejection: Requests without valid token return 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/files'
    });
    assert.equal(res.statusCode, 401);
  });

  await t.test('4. Device Revocation Security: Revoked device token immediately rejected', async () => {
    // Revoke User B's device
    await app.inject({
      method: 'POST',
      url: `/api/auth/devices/${userBData.device.id}/revoke`,
      headers: { authorization: `Bearer ${tokenB}` }
    });

    // Attempt request with User B's token
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${tokenB}` }
    });
    assert.equal(res.statusCode, 401);
  });

  await t.test('5. Vault Isolation Security: Encrypted vault files excluded from regular file queries', async () => {
    // Setup vault for User A
    await app.inject({
      method: 'POST',
      url: '/api/vault/setup',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        encrypted_master_key: 'encKey',
        salt: 'salt1',
        iv: 'iv1',
        recovery_key_envelope: 'recKey',
        recovery_salt: 'recSalt',
        recovery_iv: 'recIv'
      }
    });

    // Query regular files
    const res = await app.inject({
      method: 'GET',
      url: '/api/files',
      headers: { authorization: `Bearer ${tokenA}` }
    });
    const regularFiles = JSON.parse(res.payload).files;
    const hasVault = regularFiles.some((f: any) => f.is_vault === true);
    assert.equal(hasVault, false);
  });

  await t.test('6. Vault Sharing Prohibition: Cannot create public shared link for Vault file', async () => {
    const vFile = await db.createFile({
      user_id: userAData.user.id,
      name: 'top_secret.pdf',
      extension: '.pdf',
      mime_type: 'application/pdf',
      category: 'others',
      size_bytes: 1024,
      checksum_sha256: 'sha256mock',
      storage_key: 'vault/mock',
      current_version_num: 1,
      is_vault: true,
      is_favorite: false
    });

    const shareRes = await app.inject({
      method: 'POST',
      url: '/api/sharing/create',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        item_type: 'file',
        item_id: vFile.id
      }
    });

    assert.equal(shareRes.statusCode, 403);
    const body = JSON.parse(shareRes.payload);
    assert.match(body.error, /Private Vault items cannot be shared/);
  });
});
