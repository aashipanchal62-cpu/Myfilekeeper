# MY FILE KEEPER - INSTALLATION & DEPLOYMENT GUIDE

## 1. Local Development Setup

### Prerequisites
- Node.js 18.x or 20.x LTS installed.
- (Optional) PostgreSQL database or Supabase project. If omitted, My File Keeper runs out-of-the-box using the embedded database and storage drivers.

### Step 1: Clone or Copy Project
```bash
cd my-file-keeper
```

### Step 2: Install Backend Dependencies & Start Server
```bash
cd backend
npm install
npm run build
npm start
```
The Fastify API server will be available at `http://127.0.0.1:4000`.

### Step 3: Install Frontend Dependencies & Start Development Server
```bash
cd ../frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your web browser.

---

## 2. Production Deployment

### Option A: Self-Hosted Docker / VPS
1. Build the frontend production assets:
   ```bash
   cd frontend
   npm run build
   ```
   This generates the optimized static bundle in `frontend/dist`.

2. The backend server automatically serves `frontend/dist` when `NODE_ENV=production`:
   ```bash
   cd ../backend
   npm run build
   NODE_ENV=production PORT=4000 node dist/server.js
   ```

### Option B: Supabase & AWS S3 / Cloudflare R2
1. Configure environment variables in `.env`:
   ```env
   DATABASE_URL=postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres
   STORAGE_DRIVER=s3
   S3_ENDPOINT=https://your-account-id.r2.cloudflarestorage.com
   S3_BUCKET=my-file-keeper-storage
   S3_ACCESS_KEY=[ACCESS_KEY]
   S3_SECRET_KEY=[SECRET_KEY]
   ```
2. Apply the database schema and Row Level Security policies:
   - Run `backend/src/database/schema.sql` in your Supabase SQL editor.
   - Run `backend/src/database/supabase_migrations.sql` to enable RLS.

---

## 3. PWA Installation on Mobile & Desktop

1. Open `http://localhost:3000` (or your production HTTPS domain) in Chrome, Edge, or Safari.
2. In the browser address bar, click the **Install App** icon (or tap **Add to Home Screen** on iOS / Android).
3. The application will install as a native standalone PWA with offline caching and background sync capabilities.
