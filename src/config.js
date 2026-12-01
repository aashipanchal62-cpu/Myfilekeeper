"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config();
exports.config = {
    PORT: parseInt(process.env.PORT || '4000', 10),
    HOST: process.env.HOST || '0.0.0.0',
    JWT_SECRET: process.env.JWT_SECRET || 'my-file-keeper-super-secure-production-secret-2026',
    DATABASE_URL: process.env.DATABASE_URL,
    STORAGE_DRIVER: process.env.STORAGE_DRIVER || 'local',
    STORAGE_LOCAL_DIR: process.env.STORAGE_LOCAL_DIR || path_1.default.resolve(process.cwd(), 'data', 'cloud-storage'),
    S3_ENDPOINT: process.env.S3_ENDPOINT,
    S3_REGION: process.env.S3_REGION || 'us-east-1',
    S3_BUCKET: process.env.S3_BUCKET || 'my-file-keeper-storage',
    S3_ACCESS_KEY: process.env.S3_ACCESS_KEY,
    S3_SECRET_KEY: process.env.S3_SECRET_KEY,
    MAX_UPLOAD_SIZE_BYTES: 10 * 1024 * 1024 * 1024, // 10 GB
    DEFAULT_QUOTA_BYTES: 50 * 1024 * 1024 * 1024, // 50 GB
    CORS_ORIGIN: process.env.CORS_ORIGIN || '*'
};
