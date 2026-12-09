const { Readable } = require('node:stream');
const { randomUUID } = require('node:crypto');
const { detectImageType } = require('../utils/image-signature');
const { parseBizagistCloudinaryUrl } = require('../utils/cloudinary-url');

const CLOUDINARY_FOLDER = 'bizagist/posts';

function uploadImageBuffer({ buffer, cloudinaryClient, cloudName }) {
  const imageType = detectImageType(buffer);
  if (!imageType) {
    const error = new Error('Image type is not supported.');
    error.code = 'UNSUPPORTED_IMAGE_TYPE';
    throw error;
  }
  if (!cloudinaryClient?.uploader?.upload_stream) {
    const error = new Error('Cloudinary upload is unavailable.');
    error.code = 'CLOUDINARY_UNAVAILABLE';
    throw error;
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinaryClient.uploader.upload_stream({
      resource_type: 'image',
      asset_folder: CLOUDINARY_FOLDER,
      public_id: `${CLOUDINARY_FOLDER}/${randomUUID()}`,
      overwrite: false,
      unique_filename: false,
      use_filename: false,
      format: imageType.extension,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    }, (error, result) => {
      if (error) return reject(error);
      if (!result || !result.secure_url || !result.public_id) {
        const invalid = new Error('Cloudinary returned an incomplete upload result.');
        invalid.code = 'INVALID_CLOUDINARY_RESPONSE';
        return reject(invalid);
      }
      const parsed = parseBizagistCloudinaryUrl(result.secure_url, cloudName);
      if (!parsed || parsed.publicId !== result.public_id) {
        const invalid = new Error('Cloudinary returned an unexpected asset location.');
        invalid.code = 'INVALID_CLOUDINARY_RESPONSE';
        return reject(invalid);
      }
      return resolve({
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
      });
    });
    Readable.from([buffer]).pipe(stream);
  });
}

function safeProviderCode(error) {
  if (Number.isInteger(error?.http_code)) return String(error.http_code);
  if (typeof error?.code === 'string' && /^[A-Z0-9_-]{1,40}$/.test(error.code)) return error.code;
  return 'CLOUDINARY_ERROR';
}

async function deleteCloudinaryAssetIfUnreferenced({ publicId, postId, postModel, cloudinaryClient }) {
  if (!publicId || !cloudinaryClient?.uploader?.destroy) return { deleted: false, reason: 'unavailable' };
  const filter = { coverImagePublicId: publicId };
  if (postId) filter._id = { $ne: postId };
  try {
    if (await postModel.exists(filter)) return { deleted: false, reason: 'referenced' };
    const result = await cloudinaryClient.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
    if (result?.result !== 'ok' && result?.result !== 'not found') {
      console.error(`Cloudinary cleanup failed: ${safeProviderCode(result)}`);
      return { deleted: false, reason: 'provider-failure' };
    }
    return { deleted: result.result === 'ok', reason: result.result };
  } catch (error) {
    const code = error?.name === 'MongoServerError' || error?.name === 'MongooseError'
      ? 'REFERENCE_CHECK_FAILED'
      : safeProviderCode(error);
    console.error(`Cloudinary cleanup failed: ${code}`);
    return { deleted: false, reason: 'provider-failure' };
  }
}

module.exports = { CLOUDINARY_FOLDER, uploadImageBuffer, deleteCloudinaryAssetIfUnreferenced, safeProviderCode };
