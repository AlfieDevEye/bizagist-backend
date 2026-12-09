const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { sendError } = require('../utils/http-response');

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0, parts: 1 },
}).single('image');

function parseSingleImage(req, res, next) {
  imageUpload(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') return sendError(res, 413, 'UPLOAD_TOO_LARGE', 'Image must be 2 MB or smaller.');
      if (error.code === 'LIMIT_UNEXPECTED_FILE') return sendError(res, 400, 'UPLOAD_INVALID_FIELD', 'Upload exactly one file in the image field.');
      return sendError(res, 400, 'UPLOAD_INVALID_MULTIPART', 'Multipart request is invalid or contains extra fields.');
    }
    return sendError(res, 400, 'UPLOAD_INVALID_MULTIPART', 'Multipart request could not be read.');
  });
}

function createImageUploadRateLimiter() {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    keyGenerator: (req) => String(req.user?._id || 'unknown-admin'),
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      return sendError(res, 429, 'UPLOAD_RATE_LIMITED', 'Upload limit reached. Try again later.');
    },
  });
}

module.exports = { MAX_IMAGE_BYTES, parseSingleImage, createImageUploadRateLimiter };
