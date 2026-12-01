import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export interface AppConfig {
  PORT: number;
  HOST: string;
  JWT_SECRET: string;
  DATABASE_URL?: string;
  STORAGE_DRIVER: 'local' | 's3' | 'supabase';
  STORAGE_LOCAL_DIR: string;
  S3_ENDPOINT?: string;
  S3_REGION?: string;
  S3_BUCKET?: string;
  S3_ACCESS_KEY?: string;
  S3_SECRET_KEY?: string;
  MAX_UPLOAD_SIZE_BYTES: number;
  DEFAULT_QUOTA_BYTES: number;
  CORS_ORIGIN: string;
}

export const config: AppConfig = {
  PORT: parseInt(process.env.PORT || '4000', 10),
  HOST: process.env.HOST || '0.0.0.0',
  JWT_SECRET: process.env.JWT_SECRET || 'my-file-keeper-super-secure-production-secret-2026',
  DATABASE_URL: process.env.DATABASE_URL,
  STORAGE_DRIVER: (process.env.STORAGE_DRIVER as any) || 'local',
  STORAGE_LOCAL_DIR: process.env.STORAGE_LOCAL_DIR || path.resolve(process.cwd(), 'data', 'cloud-storage'),
  S3_ENDPOINT: process.env.S3_ENDPOINT,
  S3_REGION: process.env.S3_REGION || 'us-east-1',
  S3_BUCKET: process.env.S3_BUCKET || 'my-file-keeper-storage',
  S3_ACCESS_KEY: process.env.S3_ACCESS_KEY,
  S3_SECRET_KEY: process.env.S3_SECRET_KEY,
  MAX_UPLOAD_SIZE_BYTES: 10 * 1024 * 1024 * 1024, // 10 GB
  DEFAULT_QUOTA_BYTES: 50 * 1024 * 1024 * 1024, // 50 GB
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*'
};
