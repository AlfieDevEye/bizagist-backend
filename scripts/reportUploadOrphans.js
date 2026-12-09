const mongoose = require('mongoose');
const Post = require('../models/post.model');
const { loadEnvironment } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { configureCloudinary } = require('../config/cloudinary');
const { safeProviderCode } = require('../services/cloudinary-assets.service');

async function findOrphanedUploads({ cloudinaryClient, postModel = Post }) {
  if (!cloudinaryClient?.api?.resources) throw new Error('Cloudinary Admin API is unavailable.');
  const orphans = [];
  let nextCursor;
  do {
    const options = {
      type: 'upload', resource_type: 'image', prefix: 'bizagist/posts/', max_results: 500,
    };
    if (nextCursor) options.next_cursor = nextCursor;
    const page = await cloudinaryClient.api.resources(options);
    for (const asset of page.resources || []) {
      if (!await postModel.exists({ coverImagePublicId: asset.public_id })) orphans.push(asset.public_id);
    }
    nextCursor = page.next_cursor;
  } while (nextCursor);
  return orphans;
}

async function runOrphanReport() {
  try {
    const env = loadEnvironment();
    await connectDatabase(env.MONGODB_URI);
    if (mongoose.connection.name !== 'bizagist') {
      console.error('Orphan report stopped: the configured database must be bizagist.');
      process.exitCode = 1;
      return;
    }
    const cloudinaryClient = configureCloudinary(env);
    const orphans = await findOrphanedUploads({ cloudinaryClient });
    console.log(`Orphaned Cloudinary assets: ${orphans.length}`);
    for (const publicId of orphans) console.log(publicId);
  } catch (error) {
    if (error.code === 'MISSING_ENV') console.error(error.message);
    else if (error.code !== 'DB_CONNECTION_FAILED') console.error(`Orphan report failed: ${safeProviderCode(error)}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) runOrphanReport();

module.exports = { findOrphanedUploads, runOrphanReport };
