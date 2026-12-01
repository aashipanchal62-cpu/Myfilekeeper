# My File Keeper (v3.0 Production)

**My File Keeper** is a high-performance, secure personal cloud storage, offline file management, and independent disaster recovery platform.

Combining the power of **Google Drive**, **Google Photos**, **VLC-style media streaming**, and an **All-Files Offline System**, My File Keeper ensures your files are securely backed up in the cloud, while automatically cached to your authorized devices for seamless offline viewing, editing, and playback.

---

## 🌟 Key Features

1. **One Account, Multi-Device Cloud Sync**: Authorize desktop workstations, laptops, phones, and tablets with server-managed registration and instant device revocation.
2. **All-Files Offline System**: The platform automatically synchronizes and caches your entire cloud library into local IndexedDB storage (via Dexie.js) with accurate storage capacity detection.
3. **Chunked & Resumable Multipart Uploads**: Upload large files (up to 10 GB+) without loading them into memory. Every chunk is verified with SHA-256 checksums.
4. **Photo Gallery**: Google Photos-style timeline, albums, lightbox viewer, zoom, rotate, and slideshow.
5. **VLC-Style Video Player**: In-browser video streaming with byte-range requests, playback speed (0.5x–2.0x), volume control, and resume from last position.
6. **Persistent Music Player**: Audio player with seekbar, volume memory, playlist queuing, shuffle, and repeat.
7. **PDF & Document Reader**: Built-in PDF reader with page navigation, zoom, bookmarks, print, and text notes. Previews for text, code, and CSV documents.
8. **Private Encrypted Vault**: Zero-Knowledge client-side encryption using **AES-256-GCM** with **PBKDF2-SHA256** (100,000 iterations) key derivation. Vault files never leave your device unencrypted and are strictly segregated from search and public sharing.
9. **Secure File Sharing**: Generate expiring, password-protected links with view vs download permissions, rate-limiting, and instant revocation.
10. **Independent Cloud & External HDD Backup**: Independent snapshot creation separate from synchronization. Cryptographic backup manifests verify bit-for-bit integrity when copying to external USB hard drives or SSDs.

---

## 🏗️ System Architecture

```
my-file-keeper/
├── backend/                  # Fastify REST API, S3 Object Storage, Auth, DB
│   ├── src/
│   │   ├── authentication/  # Session tokens, device registration, password hashing
│   │   ├── database/        # PostgreSQL schema, Supabase RLS migrations, DB engine
│   │   ├── routes/          # Modular REST endpoints (Files, Folders, Sync, Vault, etc.)
│   │   ├── storage/         # S3-compatible cloud storage abstraction layer
│   │   ├── synchronization/ # Sync delta engine & conflict resolution
│   │   └── server.ts        # Fastify HTTP server
├── frontend/                 # React 18, TypeScript, Vite, PWA
│   ├── public/              # Manifest.json, Service Worker
│   └── src/
│       ├── components/      # Sidebar (all 19 items), Navbar, Modals
│       ├── database/        # Dexie IndexedDB offline schema
│       ├── media/           # Video, Photo, Music & PDF viewers
│       ├── offline/         # All-Files Offline Sync Engine
│       ├── pages/           # Dashboard, Files, Vault, Sharing, Backup, etc.
│       └── vault/           # Web Crypto AES-256-GCM Zero-Knowledge engine
├── desktop-companion/        # Windows external drive backup coordinator
│   ├── filesystem/          # Physical drive detection
│   └── backup/              # Bit-for-bit SHA-256 manifest engine
├── tests/                    # Vitest & Node test suites
└── documentation/            # Technical specifications, user manuals, and guides
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- Node.js v18+ or v20+ LTS

### 1. Start the Backend API
```bash
cd backend
npm install
npm run build
npm start
```
The server will start on `http://127.0.0.1:4000`.

### 2. Start the Frontend Application
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your web browser.

---

## 🔒 Security & Privacy Notice
- **Zero-Knowledge Vault**: The server stores only encrypted key envelopes. Your master key is derived client-side on your device.
- **Tombstones**: Deletions create cryptographic tombstones to prevent old offline devices from resurrecting removed files.
- **Isolated Backups**: Synchronization is not a backup; independent snapshot manifests ensure files are preserved regardless of synchronization activity.
