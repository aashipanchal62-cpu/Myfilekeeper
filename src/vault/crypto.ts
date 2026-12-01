// My File Keeper - Private Vault Client-Side Cryptographic Engine
// Zero-Knowledge Architecture using AES-256-GCM and PBKDF2-SHA256

export class VaultCrypto {
  private static ITERATIONS = 100000;

  // Helper: ArrayBuffer to Hex
  private static bufferToHex(buffer: ArrayBuffer): string {
    return Array.from(new Uint8Array(buffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Helper: Hex to Uint8Array
  private static hexToBytes(hex: string): Uint8Array {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return bytes;
  }

  // Derive AES-GCM key from password/PIN and salt
  private static async deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt as any,
        iterations: this.ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']
    );
  }

  // Initialize new Vault
  public static async initializeVault(pinOrPassword: string): Promise<{
    encryptedMasterKey: string;
    salt: string;
    iv: string;
    recoveryKey: string;
    recoveryEnvelope: string;
    recoverySalt: string;
    recoveryIv: string;
  }> {
    // 1. Generate random 256-bit Master Key
    const masterKey = await window.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );

    // 2. Derive key from user PIN
    const pinSalt = window.crypto.getRandomValues(new Uint8Array(16));
    const pinDerivedKey = await this.deriveKey(pinOrPassword, pinSalt);

    // 3. Wrap master key with PIN derived key
    const pinIv = window.crypto.getRandomValues(new Uint8Array(12));
    const rawMasterKey = await window.crypto.subtle.exportKey('raw', masterKey);

    const encryptedMasterKey = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: pinIv },
      pinDerivedKey,
      rawMasterKey
    );

    // 4. Generate random Recovery Key (32 bytes)
    const recoveryBytes = window.crypto.getRandomValues(new Uint8Array(32));
    const recoveryKey = this.bufferToHex(recoveryBytes.buffer);

    // 5. Wrap master key with Recovery Key
    const recoverySalt = window.crypto.getRandomValues(new Uint8Array(16));
    const recoveryDerivedKey = await this.deriveKey(recoveryKey, recoverySalt);
    const recoveryIv = window.crypto.getRandomValues(new Uint8Array(12));

    const recoveryEnvelope = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: recoveryIv },
      recoveryDerivedKey,
      rawMasterKey
    );

    return {
      encryptedMasterKey: this.bufferToHex(encryptedMasterKey),
      salt: this.bufferToHex(pinSalt.buffer),
      iv: this.bufferToHex(pinIv.buffer),
      recoveryKey,
      recoveryEnvelope: this.bufferToHex(recoveryEnvelope),
      recoverySalt: this.bufferToHex(recoverySalt.buffer),
      recoveryIv: this.bufferToHex(recoveryIv.buffer)
    };
  }

  // Unlock Vault Master Key using PIN/Password
  public static async unlockWithPin(pinOrPassword: string, envelope: {
    encryptedMasterKey: string;
    salt: string;
    iv: string;
  }): Promise<CryptoKey> {
    const saltBytes = this.hexToBytes(envelope.salt);
    const ivBytes = this.hexToBytes(envelope.iv);
    const encryptedKeyBytes = this.hexToBytes(envelope.encryptedMasterKey);

    const derivedKey = await this.deriveKey(pinOrPassword, saltBytes);

    try {
      const rawMasterKey = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivBytes as any },
        derivedKey,
        encryptedKeyBytes as any
      );

      return window.crypto.subtle.importKey(
        'raw',
        rawMasterKey,
        'AES-GCM',
        false,
        ['encrypt', 'decrypt']
      );
    } catch {
      throw new Error('Incorrect Vault PIN or Password.');
    }
  }

  // Recover Vault Master Key using Recovery Key
  public static async unlockWithRecoveryKey(recoveryKey: string, envelope: {
    recoveryEnvelope: string;
    recoverySalt: string;
    recoveryIv: string;
  }): Promise<CryptoKey> {
    const saltBytes = this.hexToBytes(envelope.recoverySalt);
    const ivBytes = this.hexToBytes(envelope.recoveryIv);
    const encryptedBytes = this.hexToBytes(envelope.recoveryEnvelope);

    const derivedKey = await this.deriveKey(recoveryKey.trim(), saltBytes);

    try {
      const rawMasterKey = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivBytes as any },
        derivedKey,
        encryptedBytes as any
      );

      return window.crypto.subtle.importKey(
        'raw',
        rawMasterKey,
        'AES-GCM',
        false,
        ['encrypt', 'decrypt']
      );
    } catch {
      throw new Error('Invalid Recovery Key.');
    }
  }

  // Encrypt a file (Buffer / Blob) using Master Key with unique random 12-byte IV
  public static async encryptFile(file: File | Blob, masterKey: CryptoKey): Promise<Blob> {
    const buffer = await file.arrayBuffer();
    const iv = window.crypto.getRandomValues(new Uint8Array(12));

    const ciphertext = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      masterKey,
      buffer
    );

    // Prepend IV (12 bytes) to ciphertext
    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertext), iv.length);

    return new Blob([combined], { type: 'application/octet-stream' });
  }

  // Decrypt a file Blob using Master Key
  public static async decryptFile(encryptedBlob: Blob, masterKey: CryptoKey, mimeType = 'application/octet-stream'): Promise<Blob> {
    const buffer = await encryptedBlob.arrayBuffer();
    if (buffer.byteLength < 12) {
      throw new Error('Corrupted encrypted file.');
    }

    const iv = new Uint8Array(buffer.slice(0, 12));
    const ciphertext = buffer.slice(12);

    try {
      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        masterKey,
        ciphertext
      );
      return new Blob([decrypted], { type: mimeType });
    } catch {
      throw new Error('Decryption failed. Invalid key or tampered data.');
    }
  }
}
