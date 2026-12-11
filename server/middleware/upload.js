const multer = require('multer');
const path = require('path');
const { STORAGE_PROVIDER, LOCAL_UPLOAD_DIR } = require('../services/storageService');

const MAX_MB = Number(process.env.MAX_FILE_SIZE_MB || 25);

const allowedExtensions = new Set([
  '.pdf', '.zip', '.tar', '.gz', '.rar', '.7z',
  '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx',
  '.txt', '.md', '.csv', '.json',
  '.js', '.jsx', '.ts', '.tsx', '.py', '.java', '.c', '.cpp', '.html', '.css',
  '.png', '.jpg', '.jpeg', '.webp', '.svg',
]);

const storage =
  STORAGE_PROVIDER === 's3'
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination: (_req, _file, cb) => {
          cb(null, LOCAL_UPLOAD_DIR);
        },
        filename: (_req, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase();
          const base = path
            .basename(file.originalname, ext)
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 50);
          cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}-${base}${ext}`);
        },
      });

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_MB * 1024 * 1024,
    files: 8,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ext || allowedExtensions.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File type "${ext}" is not permitted. Allowed: documents, archives, code, images.`));
    }
  },
});

module.exports = upload;
