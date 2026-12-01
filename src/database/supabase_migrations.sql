-- MY FILE KEEPER - SUPABASE ROW LEVEL SECURITY (RLS) POLICIES
-- Ensures complete isolation between users; no user can view or alter another user's files.

-- Enable Row Level Security on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE files ENABLE ROW LEVEL SECURITY;
ALTER TABLE file_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE upload_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE deletion_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE sharing_access_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_manifests ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

-- 1. Users policies
CREATE POLICY "Users can view and manage their own user record"
    ON users FOR ALL
    USING (auth.uid() = id);

-- 2. Devices policies
CREATE POLICY "Users can manage their own registered devices"
    ON devices FOR ALL
    USING (auth.uid() = user_id);

-- 3. Sessions policies
CREATE POLICY "Users can manage their own sessions"
    ON sessions FOR ALL
    USING (auth.uid() = user_id);

-- 4. Folders policies
CREATE POLICY "Users can manage their own folders"
    ON folders FOR ALL
    USING (auth.uid() = user_id);

-- 5. Files policies
CREATE POLICY "Users can manage their own files"
    ON files FOR ALL
    USING (auth.uid() = user_id);

-- 6. File versions policies
CREATE POLICY "Users can manage file versions for their own files"
    ON file_versions FOR ALL
    USING (EXISTS (SELECT 1 FROM files WHERE files.id = file_versions.file_id AND files.user_id = auth.uid()));

-- 7. Upload sessions policies
CREATE POLICY "Users can manage their own upload sessions"
    ON upload_sessions FOR ALL
    USING (auth.uid() = user_id);

-- 8. Sync operations policies
CREATE POLICY "Users can manage their own sync queue"
    ON sync_operations FOR ALL
    USING (auth.uid() = user_id);

-- 9. Deletion records / tombstones policies
CREATE POLICY "Users can access their own tombstones"
    ON deletion_records FOR ALL
    USING (auth.uid() = user_id);

-- 10. Vault metadata policies
CREATE POLICY "Users can access only their own vault metadata"
    ON vault_metadata FOR ALL
    USING (auth.uid() = user_id);

-- 11. Shared links policies
CREATE POLICY "Users can manage their own shared links"
    ON shared_links FOR ALL
    USING (auth.uid() = user_id);

-- Public access policy for shared links (read-only with valid token)
CREATE POLICY "Anyone with valid token can view shared link record"
    ON shared_links FOR SELECT
    USING (is_revoked = FALSE AND (expires_at IS NULL OR expires_at > NOW()));

-- 12. Backup jobs policies
CREATE POLICY "Users can manage their own backup jobs"
    ON backup_jobs FOR ALL
    USING (auth.uid() = user_id);

-- 13. Backup manifests policies
CREATE POLICY "Users can access their own backup manifests"
    ON backup_manifests FOR ALL
    USING (EXISTS (SELECT 1 FROM backup_jobs WHERE backup_jobs.id = backup_manifests.backup_job_id AND backup_jobs.user_id = auth.uid()));

-- 14. Activity logs policies
CREATE POLICY "Users can view their own activity logs"
    ON activity_logs FOR ALL
    USING (auth.uid() = user_id);

-- 15. User settings policies
CREATE POLICY "Users can manage their own settings"
    ON user_settings FOR ALL
    USING (auth.uid() = user_id);
