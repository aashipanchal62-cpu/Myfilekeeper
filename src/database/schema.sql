-- MY FILE KEEPER - COMPLETE POSTGRESQL / SUPABASE DATABASE SCHEMA
-- Version: 3.0 Production Specification
-- Supports: Row Level Security (RLS), UUIDs, Foreign Keys, Audit Logs, and Storage Metadata

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    login_id VARCHAR(64) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'active', -- active, suspended, pending_verification
    storage_quota_bytes BIGINT NOT NULL DEFAULT 53687091200, -- 50 GB default quota
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_login_id ON users(login_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ============================================================================
-- 2. DEVICES TABLE (Server-managed device registration & revocation)
-- ============================================================================
CREATE TABLE IF NOT EXISTS devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_name VARCHAR(128) NOT NULL,
    device_type VARCHAR(64) NOT NULL, -- desktop, mobile, tablet, browser
    client_type VARCHAR(64) NOT NULL, -- pwa, browser, tauri_desktop
    public_key TEXT,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_at TIMESTAMPTZ,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices(user_id);
CREATE INDEX IF NOT EXISTS idx_devices_revoked ON devices(is_revoked);

-- ============================================================================
-- 3. SESSIONS TABLE (Revocable auth sessions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_device ON sessions(device_id);

-- ============================================================================
-- 4. FOLDERS TABLE (Hierarchical file system structure)
-- ============================================================================
CREATE TABLE IF NOT EXISTS folders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES folders(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    color VARCHAR(32) DEFAULT '#3B82F6',
    is_vault BOOLEAN NOT NULL DEFAULT FALSE,
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_folders_user ON folders(user_id);
CREATE INDEX IF NOT EXISTS idx_folders_parent ON folders(parent_id);
CREATE INDEX IF NOT EXISTS idx_folders_deleted ON folders(is_deleted);
CREATE INDEX IF NOT EXISTS idx_folders_vault ON folders(is_vault);

-- ============================================================================
-- 5. FILES TABLE (Metadata & Cloud Storage pointers)
-- ============================================================================
CREATE TABLE IF NOT EXISTS files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    folder_id UUID REFERENCES folders(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    extension VARCHAR(32) NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    category VARCHAR(32) NOT NULL, -- photos, videos, music, pdf, documents, archives, others
    size_bytes BIGINT NOT NULL,
    checksum_sha256 VARCHAR(64) NOT NULL,
    storage_key VARCHAR(512) NOT NULL,
    current_version_num INT NOT NULL DEFAULT 1,
    is_vault BOOLEAN NOT NULL DEFAULT FALSE,
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id);
CREATE INDEX IF NOT EXISTS idx_files_folder ON files(folder_id);
CREATE INDEX IF NOT EXISTS idx_files_category ON files(category);
CREATE INDEX IF NOT EXISTS idx_files_checksum ON files(checksum_sha256);
CREATE INDEX IF NOT EXISTS idx_files_deleted ON files(is_deleted);
CREATE INDEX IF NOT EXISTS idx_files_vault ON files(is_vault);

-- ============================================================================
-- 6. FILE VERSIONS TABLE (Version history & snapshot tracking)
-- ============================================================================
CREATE TABLE IF NOT EXISTS file_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    version_num INT NOT NULL,
    storage_key VARCHAR(512) NOT NULL,
    size_bytes BIGINT NOT NULL,
    checksum_sha256 VARCHAR(64) NOT NULL,
    created_by_device UUID REFERENCES devices(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_file_version UNIQUE (file_id, version_num)
);

CREATE INDEX IF NOT EXISTS idx_file_versions_file ON file_versions(file_id);

-- ============================================================================
-- 7. UPLOAD SESSIONS TABLE (Chunked & Multipart transfers)
-- ============================================================================
CREATE TABLE IF NOT EXISTS upload_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_id UUID REFERENCES files(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    total_size BIGINT NOT NULL,
    chunk_size INT NOT NULL,
    total_chunks INT NOT NULL,
    completed_chunks INT NOT NULL DEFAULT 0,
    storage_upload_id VARCHAR(255),
    temp_storage_prefix VARCHAR(512) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'in_progress', -- in_progress, completed, failed, cancelled
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upload_sessions_user ON upload_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_upload_sessions_status ON upload_sessions(status);

-- ============================================================================
-- 8. SYNC OPERATIONS TABLE (Idempotent sync queue & conflict tracking)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sync_operations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    file_id UUID REFERENCES files(id) ON DELETE SET NULL,
    folder_id UUID REFERENCES folders(id) ON DELETE SET NULL,
    operation_type VARCHAR(64) NOT NULL, -- create_file, update_file, delete_file, create_folder, rename, move
    payload JSONB NOT NULL,
    version_id INT,
    status VARCHAR(32) NOT NULL DEFAULT 'pending', -- pending, processing, completed, conflicted, failed
    retry_count INT NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_ops_user_device ON sync_operations(user_id, device_id);
CREATE INDEX IF NOT EXISTS idx_sync_ops_status ON sync_operations(status);

-- ============================================================================
-- 9. DELETION RECORDS / TOMBSTONES (Prevents resurrection by offline devices)
-- ============================================================================
CREATE TABLE IF NOT EXISTS deletion_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_type VARCHAR(32) NOT NULL, -- file, folder
    item_id UUID NOT NULL,
    tombstone_hash VARCHAR(64) NOT NULL,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    purge_after TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

CREATE INDEX IF NOT EXISTS idx_tombstones_user_item ON deletion_records(user_id, item_id);

-- ============================================================================
-- 10. PRIVATE VAULT METADATA TABLE (Zero-Knowledge Key Envelope)
-- ============================================================================
CREATE TABLE IF NOT EXISTS vault_metadata (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    encrypted_master_key TEXT NOT NULL,
    salt VARCHAR(128) NOT NULL,
    iv VARCHAR(64) NOT NULL,
    kdf_algorithm VARCHAR(32) NOT NULL DEFAULT 'PBKDF2-SHA256',
    iterations INT NOT NULL DEFAULT 100000,
    recovery_key_envelope TEXT NOT NULL,
    recovery_salt VARCHAR(128) NOT NULL,
    recovery_iv VARCHAR(64) NOT NULL,
    is_initialized BOOLEAN NOT NULL DEFAULT TRUE,
    auto_lock_minutes INT NOT NULL DEFAULT 10,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_metadata_user ON vault_metadata(user_id);

-- ============================================================================
-- 11. SHARED LINKS TABLE (Secure public/protected links)
-- ============================================================================
CREATE TABLE IF NOT EXISTS shared_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_type VARCHAR(32) NOT NULL, -- file, folder
    item_id UUID NOT NULL,
    share_token_hash VARCHAR(128) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    allow_download BOOLEAN NOT NULL DEFAULT TRUE,
    allow_view BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMPTZ,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    access_count INT NOT NULL DEFAULT 0,
    max_access_count INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shared_links_token ON shared_links(share_token_hash);
CREATE INDEX IF NOT EXISTS idx_shared_links_user ON shared_links(user_id);

-- ============================================================================
-- 12. SHARING ACCESS LOGS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS sharing_access_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shared_link_id UUID NOT NULL REFERENCES shared_links(id) ON DELETE CASCADE,
    ip_address VARCHAR(45) NOT NULL,
    user_agent TEXT,
    action VARCHAR(32) NOT NULL, -- view, download, auth_failed
    accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sharing_logs_link ON sharing_access_logs(shared_link_id);

-- ============================================================================
-- 13. BACKUP JOBS TABLE (Independent Cloud and External HDD Backups)
-- ============================================================================
CREATE TABLE IF NOT EXISTS backup_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    backup_type VARCHAR(32) NOT NULL, -- cloud_backup, external_hdd, external_ssd, usb_drive
    destination_label VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'started', -- started, in_progress, completed, failed, cancelled
    total_files INT NOT NULL DEFAULT 0,
    total_bytes BIGINT NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS idx_backup_jobs_user ON backup_jobs(user_id);

-- ============================================================================
-- 14. BACKUP MANIFESTS TABLE (Integrity records for independent recovery)
-- ============================================================================
CREATE TABLE IF NOT EXISTS backup_manifests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    backup_job_id UUID UNIQUE NOT NULL REFERENCES backup_jobs(id) ON DELETE CASCADE,
    manifest_json JSONB NOT NULL,
    manifest_checksum_sha256 VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 15. ACTIVITY LOGS TABLE (Comprehensive security audit trail)
-- ============================================================================
CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
    action VARCHAR(64) NOT NULL, -- upload, download, rename, move, delete, restore, vault_access, share_created, backup_completed
    entity_type VARCHAR(32) NOT NULL, -- file, folder, vault, share, backup, device
    entity_id VARCHAR(64),
    entity_name VARCHAR(255),
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_user ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON activity_logs(action);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at);

-- ============================================================================
-- 16. USER SETTINGS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme VARCHAR(16) NOT NULL DEFAULT 'dark',
    font_size VARCHAR(16) NOT NULL DEFAULT 'medium',
    auto_sync_all BOOLEAN NOT NULL DEFAULT TRUE,
    bandwidth_limit_kbps INT DEFAULT 0, -- 0 for unlimited
    notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    settings_json JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
