import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

test('External Hard-Drive Backup Integrity Unit Tests', async (t) => {
  const testDest = path.resolve(process.cwd(), 'temp_test_backup_dest');
  if (!fs.existsSync(testDest)) {
    fs.mkdirSync(testDest, { recursive: true });
  }

  await t.test('1. Checksum verification: Identical hashes confirm bit-for-bit integrity', async () => {
    const data = Buffer.from('Independent backup snapshot bytes 2026!');
    const hash = crypto.createHash('sha256').update(data).digest('hex');

    const filePath = path.join(testDest, 'file1.dat');
    fs.writeFileSync(filePath, data);

    const readBack = fs.readFileSync(filePath);
    const readHash = crypto.createHash('sha256').update(readBack).digest('hex');
    assert.equal(readHash, hash);
  });

  await t.test('2. Manifest structure & cryptographic validation', async () => {
    const manifest = {
      backup_job_id: 'job-12345',
      destination: 'Samsung T7 1TB (E:)',
      created_at: new Date().toISOString(),
      files: [
        { id: 'f1', name: 'financials.xlsx', size_bytes: 4096, checksum: 'abc123sha256' }
      ]
    };

    const manifestJson = JSON.stringify(manifest);
    const manifestHash = crypto.createHash('sha256').update(manifestJson).digest('hex');

    assert.equal(manifestHash.length, 64);
    assert.equal(manifest.files.length, 1);
  });

  // Cleanup
  if (fs.existsSync(testDest)) {
    fs.rmSync(testDest, { recursive: true, force: true });
  }
});
