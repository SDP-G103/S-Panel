import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

const rawUploadDir = process.env.UPLOAD_DIR?.trim().replace(/^"|"$/g, '') || './uploads/slips';
const uploadDir = path.resolve(process.cwd(), rawUploadDir);

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Strict Whitelist of MIME types and corresponding extensions
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const MIME_TO_EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    // Generate cryptographically secure random UUID - Never use user input in filename (anti-path-traversal)
    const randomName = crypto.randomUUID();
    const ext = MIME_TO_EXT_MAP[file.mimetype] || '.jpg';
    cb(null, `slip-${randomName}${ext}`);
  },
});

export const uploadSlip = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // Strictly 5MB max file size
    files: 1, // Only 1 file per upload
  },
  fileFilter: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname).toLowerCase();

    // Check MIME type against strict whitelist (rejects image/svg+xml and all non-standard types)
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Invalid file type. Only JPEG, PNG, and WebP images are permitted.'));
    }

    // Check file extension against whitelist
    if (!ALLOWED_EXTENSIONS.has(rawExt)) {
      return cb(new Error('Invalid file extension. Only .jpg, .jpeg, .png, and .webp are permitted.'));
    }

    cb(null, true);
  },
});
