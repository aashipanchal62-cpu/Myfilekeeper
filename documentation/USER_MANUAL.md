# MY FILE KEEPER - COMPLETE USER MANUAL

Welcome to **My File Keeper** — your personal cloud storage, offline file management, and secure media ecosystem.

---

## 1. Navigating Your Library

### The 19 Primary Sections:
1. **Dashboard**: Storage meter, quick-access category tiles, recent files, and device synchronization status.
2. **All Files**: Full folder hierarchy, breadcrumb navigation, grid/list view toggle, and search.
3. **Photos**: Dedicated Google Photos-style gallery with timeline grouping and zoomable lightbox.
4. **Videos**: VLC-style video player supporting range requests and playback speed controls.
5. **Music**: High-fidelity audio player with persistent playback memory and playlist queuing.
6. **PDFs**: Built-in document viewer with page navigation, zoom, bookmarks, and note taking.
7. **Documents**: Instant preview for office spreadsheets, text notes, and code files.
8. **Downloads**: Centralized hub for downloaded assets.
9. **Offline Library**: Instant access to all files cached locally in your browser/device database.
10. **Private Vault**: Zero-Knowledge client-side encrypted repository (AES-256-GCM).
11. **Shared Files**: Manage your active public links, password-protected links, and access counts.
12. **Sync Centre**: Monitor automatic library synchronization, device capacity, and offline queues.
13. **Backup Centre**: Create independent cloud snapshots and execute external hard drive backups.
14. **Favourites**: Quick access to starred files and folders.
15. **Recent Files**: Files sorted chronologically by upload date.
16. **Recycle Bin**: Recover soft-deleted files or permanently purge them.
17. **Analytics**: Real-time storage consumption charts, quota usage, and largest files breakdown.
18. **Activity History**: Searchable security audit trail of all actions performed on your account.
19. **Settings**: Appearance (Dark/Light), authorized device list, and session management.

---

## 2. All-Files Offline System

My File Keeper operates on the policy that **all cloud files are automatically downloaded to your authorized devices for offline availability**:
- When you upload or modify files on one device, other authorized devices automatically download the updated files upon connecting.
- If you lose internet connectivity, you can continue viewing photos, streaming videos, listening to music, and reading PDFs seamlessly from the local IndexedDB cache.
- Any changes made while offline (e.g. creating folders or renaming items) are placed in the **Offline Operation Queue** and pushed automatically when your connection is restored.

---

## 3. Using the Private Vault

1. Open **Private Vault** in the sidebar.
2. If first time: Create a 4–8 digit PIN or strong password.
3. **Crucial:** Copy and securely save the **Master Recovery Key** displayed on the screen.
4. Once unlocked: Click **Encrypt & Add File** to select confidential documents. Files are encrypted client-side using AES-256-GCM before being transmitted.
5. To download: Click **Decrypt & Export**. The file is decrypted locally in your browser memory.
6. Click **Lock Vault** or leave idle to automatically lock the vault after inactivity.

---

## 4. Secure Sharing

1. From the File Manager or Dashboard, click the **Share** icon on any file.
2. Optional: Set a password for access.
3. Set an expiration period (1 hour, 24 hours, 7 days, 30 days).
4. Choose whether the recipient is permitted to download the original file or view only.
5. Click **Create Secure Share Link** and share the URL (`/share/:token`).
6. Revoke access at any time from the **Shared Files** tab.
