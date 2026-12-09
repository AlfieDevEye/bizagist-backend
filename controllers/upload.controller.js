const { uploadImageBuffer } = require('../services/cloudinary-assets.service');
const { sendError } = require('../utils/http-response');

function createUploadController({ cloudinaryClient, cloudName }) {
  async function uploadImage(req, res) {
    if (!req.file) return sendError(res, 400, 'UPLOAD_NO_FILE', 'Choose one image in the image field.');
    try {
      const result = await uploadImageBuffer({ buffer: req.file.buffer, cloudinaryClient, cloudName });
      return res.status(201).json(result);
    } catch (error) {
      if (error.code === 'UNSUPPORTED_IMAGE_TYPE') {
        return sendError(res, 415, 'UPLOAD_UNSUPPORTED_TYPE', 'Only JPG, PNG, and WebP images are allowed.');
      }
      console.error('Cloudinary image upload failed.');
      return sendError(res, 502, 'UPLOAD_FAILED', 'Image upload failed. Check the upload configuration and try again.');
    }
  }
  return { uploadImage };
}

module.exports = { createUploadController };
