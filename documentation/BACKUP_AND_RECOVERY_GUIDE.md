# MY FILE KEEPER - BACKUP AND DISASTER RECOVERY GUIDE

## 1. Principles of Independent Backup

> [!IMPORTANT]
> **Synchronization is NOT backup.**
> If a file is accidentally deleted or corrupted on a device, synchronization will propagate that change to the cloud and other devices. Independent backups preserve historical point-in-time snapshots that are completely immune to live library modifications.

---

## 2. Cloud Backup Snapshots

### How to Create a Cloud Snapshot:
1. Navigate to **Backup Centre** in the sidebar.
2. Under **Independent Cloud Backup**, click **Create Cloud Snapshot Now**.
3. The platform creates an immutable record containing all files in your library at that exact instant.
4. An integrity checksum (SHA-256) is computed and stored with the manifest.

### Retention & Restoration:
- Snapshots are retained according to your account retention configuration.
- To restore: Locate the snapshot in **Backup History** and click **Restore File / Folder**.

---

## 3. External Hard Drive & SSD Backups

### Supported Media:
- USB Flash Drives
- External Portable HDDs (Seagate, Western Digital, Toshiba)
- High-Speed External SSDs (Samsung T7/T9, SanDisk Extreme, Crucial X8)

### Step-by-Step External Backup Procedure:
1. Connect your external drive to your workstation via USB-C or USB-A.
2. In **Backup Centre**, locate the **External USB / HDD Backup** card.
3. Verify or enter the drive label (e.g. `Samsung T7 (E:)`).
4. Click **Run External Drive Backup**.
5. The engine will:
   - Create a dedicated folder: `mfk_backup_<timestamp>/`.
   - Copy each file with byte-by-byte SHA-256 verification.
   - Write the cryptographic manifest `mfk-backup-manifest.json`.
   - Record the backup completion in the central database.

### Verifying External Backup Integrity:
Every file written to the external drive is hashed and compared against the cloud storage checksum. If even a single bit differs due to cable disconnection or drive corruption, the engine halts and reports the exact filename.

---

## 4. Private Vault Disaster Recovery

> [!WARNING]
> Because Private Vault uses Zero-Knowledge client-side encryption, lost PINs cannot be reset by server administrators.

### If you forget your Vault Master PIN:
1. Click **Lost PIN? Use Recovery Key** on the Vault unlock screen.
2. Enter your 64-character Master Recovery Key (saved during initial setup).
3. The client-side cryptographic engine decrypts the recovery envelope and recovers your Master Encryption Key.
4. You can then configure a new PIN without losing any of your encrypted files.
