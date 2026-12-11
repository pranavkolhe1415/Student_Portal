const fs = require('fs');
const path = require('path');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const STORAGE_PROVIDER = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
const LOCAL_UPLOAD_DIR = path.resolve(__dirname, '..', process.env.LOCAL_UPLOAD_DIR || 'uploads');

if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
  fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
}

let s3Client = null;
function getS3Client() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: process.env.AWS_REGION || 'us-east-1',
      credentials:
        process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
          ? {
              accessKeyId: process.env.AWS_ACCESS_KEY_ID,
              secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
            }
          : undefined,
    });
  }
  return s3Client;
}

/**
 * Normalizes a Multer file into a consistent storage descriptor.
 * Automatically uploads to AWS S3 if STORAGE_PROVIDER=s3, otherwise stores locally.
 */
async function persistUploadedFile(file, folder = 'general') {
  if (!file) return null;

  if (STORAGE_PROVIDER === 's3') {
    const bucket = process.env.AWS_S3_BUCKET;
    if (!bucket) {
      throw new Error('AWS_S3_BUCKET must be configured when STORAGE_PROVIDER=s3');
    }
    const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const key = `${folder}/${safeName}`;
    const body = file.buffer || fs.readFileSync(file.path);

    await getS3Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: file.mimetype,
      })
    );

    if (file.path && fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }

    return {
      filename: safeName,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      url: `https://${bucket}.s3.${process.env.AWS_REGION || 'us-east-1'}.amazonaws.com/${key}`,
      storageKey: key,
    };
  }

  // Local Multer storage
  const relativeUrl = `/uploads/${file.filename}`;
  return {
    filename: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    url: relativeUrl,
    storageKey: file.filename,
  };
}

async function persistUploadedFiles(files = [], folder = 'general') {
  const results = [];
  for (const file of files) {
    const entry = await persistUploadedFile(file, folder);
    if (entry) results.push(entry);
  }
  return results;
}

async function removeStoredFile(storageKey) {
  if (!storageKey) return;
  if (STORAGE_PROVIDER === 's3') {
    const bucket = process.env.AWS_S3_BUCKET;
    if (!bucket) return;
    await getS3Client().send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      })
    );
    return;
  }

  const target = path.join(LOCAL_UPLOAD_DIR, path.basename(storageKey));
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}

module.exports = {
  STORAGE_PROVIDER,
  LOCAL_UPLOAD_DIR,
  persistUploadedFile,
  persistUploadedFiles,
  removeStoredFile,
};
