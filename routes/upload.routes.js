const express = require('express');
const { createUploadController } = require('../controllers/upload.controller');
const { parseSingleImage, createImageUploadRateLimiter } = require('../middleware/image-upload.middleware');

function createUploadRouter({ cloudinaryClient, cloudName }) {
  const router = express.Router();
  const controller = createUploadController({ cloudinaryClient, cloudName });
  router.post('/images', createImageUploadRateLimiter(), parseSingleImage, controller.uploadImage);
  return router;
}

module.exports = { createUploadRouter };
