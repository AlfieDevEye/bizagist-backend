const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');
const Post = require('../models/post.model');
const Category = require('../models/category.model');
const { loadEnvironment } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { configureCloudinary } = require('../config/cloudinary');
const {
  uploadImageBuffer,
  deleteCloudinaryAssetIfUnreferenced,
} = require('../services/cloudinary-assets.service');
const { detectImageType } = require('../utils/image-signature');
const { parseBizagistCloudinaryUrl } = require('../utils/cloudinary-url');
const { calculateReadTime } = require('../utils/read-time');
const { postUpdateSchema } = require('../validators/request.validators');
const { imageGroups } = require('./seed-data/image-groups');

const EXPECTED_DATABASE = 'bizagist';
const CACHE_PATH = path.join(__dirname, '.image-cache.json');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_UPLOADS = 30;
const PERSON_TAG = /\b(?:man|woman|men|women|people|person|boy|girl|child|kid|crowd|face)\b/i;
const IMAGE_HOST = /(^|\.)pixabay\.com$/i;

function makeError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function makeStageError(stage, reason, code = `${stage}_FAILED`) {
  const error = makeError(code);
  error.stage = stage;
  error.reason = reason;
  return error;
}

function safeNetworkCode(error) {
  const allowedCodes = new Set([
    'ENOTFOUND',
    'ETIMEDOUT',
    'ECONNRESET',
    'ECONNREFUSED',
    'EAI_AGAIN',
  ]);
  const code = error?.code || error?.cause?.code;
  return allowedCodes.has(code) ? code : 'NETWORK_ERROR';
}

function safePostSaveDiagnostic(error) {
  const name = typeof error?.name === 'string' && /^[A-Za-z][A-Za-z0-9]*$/.test(error.name)
    ? error.name
    : 'Error';
  let fields = [];
  if (error?.errors && typeof error.errors === 'object') {
    fields = Object.keys(error.errors);
  } else if (Array.isArray(error?.inner)) {
    fields = error.inner.map((item) => item.path);
  } else if (typeof error?.field === 'string') {
    fields = [error.field];
  } else if (typeof error?.path === 'string') {
    fields = [error.path];
  }
  const safeFields = [...new Set(fields.filter(
    (field) => typeof field === 'string' && /^[a-zA-Z0-9_.]+$/.test(field),
  ))];
  return `${name}${safeFields.length ? ` fields=${safeFields.join(',')}` : ''}`;
}

function safeMongooseDiagnostic(error) {
  const name = typeof error?.name === 'string' && /^[A-Za-z][A-Za-z0-9]*$/.test(error.name)
    ? error.name
    : 'MongooseError';
  const code = error?.code;
  if (
    (typeof code === 'number' && Number.isInteger(code))
    || (typeof code === 'string' && /^[A-Za-z0-9_]+$/.test(code))
  ) return `${name} code=${code}`;
  if (typeof error?.path === 'string' && /^[A-Za-z0-9_.]+$/.test(error.path)) {
    return `${name} path=${error.path}`;
  }
  return name;
}

async function findSeededPostsNeedingCovers(postModel = Post) {
  try {
    return await postModel.find({ seeded: true, coverImage: { $in: [null, ''] } })
      .sort({ featured: -1, publishedAt: -1, createdAt: -1, _id: 1 })
      .populate({ path: 'category', select: 'slug', model: Category })
      .lean();
  } catch (error) {
    throw makeStageError('FIND_POSTS', safeMongooseDiagnostic(error), 'FIND_POSTS_FAILED');
  }
}

function emptyCache() {
  return { version: 1, searches: {}, usedImageIds: [] };
}

function validateCache(cache) {
  if (
    !cache
    || cache.version !== 1
    || !cache.searches
    || typeof cache.searches !== 'object'
    || Array.isArray(cache.searches)
    || !Array.isArray(cache.usedImageIds)
  ) {
    throw makeError('IMAGE_CACHE_INVALID');
  }
  return cache;
}

function createImageCacheStore(cachePath = CACHE_PATH) {
  return {
    async load() {
      let raw;
      try {
        raw = await fs.readFile(cachePath, 'utf8');
      } catch (error) {
        if (error.code === 'ENOENT') return emptyCache();
        throw makeStageError('CACHE_IO', 'read failed', 'IMAGE_CACHE_READ_FAILED');
      }

      let cache;
      try {
        cache = JSON.parse(raw);
      } catch {
        throw makeStageError('CACHE_IO', 'invalid cache', 'IMAGE_CACHE_INVALID');
      }
      try {
        return validateCache(cache);
      } catch {
        throw makeStageError('CACHE_IO', 'invalid cache', 'IMAGE_CACHE_INVALID');
      }
    },
    async save(cache) {
      const temporaryPath = `${cachePath}.${process.pid}.tmp`;
      try {
        await fs.writeFile(temporaryPath, JSON.stringify(cache), 'utf8');
        await fs.rename(temporaryPath, cachePath);
      } catch {
        try {
          await fs.unlink(temporaryPath);
        } catch {
          // The original write error is the useful failure.
        }
        throw makeStageError('CACHE_IO', 'write failed', 'IMAGE_CACHE_WRITE_FAILED');
      }
    },
  };
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function createPacedRequest({ now = Date.now, wait = sleep } = {}) {
  let lastCompletedAt = null;
  return async function pacedRequest(operation) {
    if (lastCompletedAt !== null) {
      const remaining = 1000 - (now() - lastCompletedAt);
      if (remaining > 0) await wait(remaining);
    }
    try {
      return await operation();
    } finally {
      lastCompletedAt = now();
    }
  };
}

function parseMaxArgument(args = process.argv.slice(2)) {
  let rawValue = null;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--max') {
      if (rawValue !== null || index + 1 >= args.length) throw makeError('INVALID_MAX');
      rawValue = args[index + 1];
      index += 1;
    } else if (args[index].startsWith('--max=')) {
      if (rawValue !== null) throw makeError('INVALID_MAX');
      rawValue = args[index].slice('--max='.length);
    } else {
      throw makeError('INVALID_ARGUMENT');
    }
  }
  if (rawValue === null) return DEFAULT_MAX_UPLOADS;
  if (!/^\d+$/.test(rawValue)) throw makeError('INVALID_MAX');
  return Math.min(Number(rawValue), DEFAULT_MAX_UPLOADS);
}

function postLabel(post) {
  return typeof post.slug === 'string' && post.slug ? post.slug : String(post._id);
}

function hasPeopleTags(tags) {
  return typeof tags === 'string' && PERSON_TAG.test(tags);
}

function getPixabayUrl(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:'
      || !IMAGE_HOST.test(url.hostname)
      || url.username
      || url.password
      || url.port
    ) return null;
    return url;
  } catch {
    return null;
  }
}

async function readBoundedImageBody(body) {
  if (!body || typeof body.getReader !== 'function') return { invalid: true };
  const reader = body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      size += chunk.length;
      if (size > MAX_IMAGE_BYTES) {
        await reader.cancel();
        return { tooLarge: true };
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }
  return { buffer: Buffer.concat(chunks, size) };
}

function getFreshCachedHits(cache, group, now) {
  const entry = cache.searches[group.key];
  if (
    !entry
    || entry.query !== group.query
    || !Number.isFinite(entry.cachedAt)
    || now() < entry.cachedAt
    || now() - entry.cachedAt >= CACHE_TTL_MS
  ) return null;
  if (!Array.isArray(entry.response?.hits)) throw makeError('IMAGE_CACHE_INVALID');
  return entry.response.hits;
}

async function searchPixabay(group, {
  apiKey,
  fetchImpl,
  cache,
  cacheStore,
  now,
  pacedRequest,
  onSearch = () => {},
}) {
  let cachedHits;
  try {
    cachedHits = getFreshCachedHits(cache, group, now);
  } catch {
    throw makeStageError('CACHE_IO', 'invalid cache', 'IMAGE_CACHE_INVALID');
  }
  if (cachedHits) return { hits: cachedHits, rateLimited: false, searched: false };

  const url = new URL('https://pixabay.com/api/');
  url.searchParams.set('key', apiKey);
  url.searchParams.set('q', group.query);
  url.searchParams.set('image_type', 'photo');
  url.searchParams.set('orientation', 'horizontal');
  url.searchParams.set('safesearch', 'true');
  url.searchParams.set('per_page', '20');
  url.searchParams.set('min_width', '1000');

  let result;
  try {
    result = await pacedRequest(async () => {
      onSearch();
      const response = await fetchImpl(url.toString(), { method: 'GET', redirect: 'error' });
      if (response.status === 429) return { rateLimited: true };
      if (!response.ok) return { status: response.status };
      try {
        return { body: await response.json() };
      } catch {
        return { invalid: true };
      }
    });
  } catch (error) {
    throw makeStageError(
      'PIXABAY_SEARCH',
      safeNetworkCode(error),
      'PIXABAY_REQUEST_FAILED',
    );
  }

  if (result.rateLimited) return { hits: [], rateLimited: true, searched: true };
  if (result.status) {
    throw makeStageError('PIXABAY_SEARCH', `HTTP ${result.status}`, `PIXABAY_HTTP_${result.status}`);
  }
  if (result.invalid || !Array.isArray(result.body?.hits)) {
    throw makeStageError('PIXABAY_PARSE', 'invalid response', 'PIXABAY_RESPONSE_INVALID');
  }

  cache.searches[group.key] = {
    query: group.query,
    cachedAt: now(),
    response: result.body,
  };
  try {
    await cacheStore.save(cache);
  } catch (error) {
    if (error.stage === 'CACHE_IO') throw error;
    throw makeStageError('CACHE_IO', 'write failed', 'IMAGE_CACHE_WRITE_FAILED');
  }
  return { hits: result.body.hits, rateLimited: false, searched: true };
}

async function downloadPixabayImage(value, { fetchImpl, pacedRequest }) {
  const url = getPixabayUrl(value);
  if (!url) return { failed: true, reason: 'INVALID_URL' };

  try {
    return await pacedRequest(async () => {
      const response = await fetchImpl(url.toString(), { method: 'GET', redirect: 'error' });
      if (response.status === 429) return { rateLimited: true };
      if (!response.ok) return { failed: true, reason: `HTTP ${response.status}` };
      return readBoundedImageBody(response.body);
    }).catch((error) => ({ failed: true, reason: safeNetworkCode(error) }));
  } catch (error) {
    return { failed: true, reason: safeNetworkCode(error) };
  }
}

function escapeMarkdownText(value) {
  return value.replace(/([\\`*_{}\[\]()#+.!|>])/g, '\\$1');
}

function creditLineFor(hit) {
  if (typeof hit.user !== 'string' || !hit.user.trim()) return null;
  const user = hit.user.trim().replace(/\s+/g, ' ');
  return `Image: ${escapeMarkdownText(user)}, via Pixabay`;
}

function appendCredit(content, creditLine) {
  const lines = content.split(/\r?\n/);
  if (lines.includes(creditLine)) return content;
  return `${content.trimEnd()}\n\n${creditLine}`;
}

function matchedUpdate(result) {
  return result?.matchedCount ?? result?.n ?? 0;
}

async function cleanupUploadedAsset(publicId, { postModel, cloudinaryClient, pacedRequest }) {
  if (!publicId) return;
  await pacedRequest(() => deleteCloudinaryAssetIfUnreferenced({
    publicId,
    postModel,
    cloudinaryClient,
  }));
}

async function seedImages({
  databaseName = mongoose.connection.name,
  postModel = Post,
  groups = imageGroups,
  apiKey = process.env.PIXABAY_API_KEY,
  cloudName = process.env.CLOUDINARY_CLOUD_NAME,
  cloudinaryClient,
  fetchImpl = globalThis.fetch,
  uploadBuffer = uploadImageBuffer,
  cacheStore = createImageCacheStore(),
  now = Date.now,
  wait = sleep,
  max = DEFAULT_MAX_UPLOADS,
} = {}) {
  if (databaseName !== EXPECTED_DATABASE) {
    throw makeStageError('DB_VERIFY', 'database mismatch', 'WRONG_DATABASE');
  }
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw makeStageError('ENV_CHECK', 'missing PIXABAY_API_KEY', 'PIXABAY_API_KEY_MISSING');
  }
  if (!Number.isInteger(max) || max < 0) throw makeError('INVALID_MAX');
  const maxUploads = Math.min(max, DEFAULT_MAX_UPLOADS);
  let cache;
  try {
    cache = validateCache(await cacheStore.load());
  } catch (error) {
    if (error.stage === 'CACHE_IO') throw error;
    throw makeStageError('CACHE_IO', 'read failed', 'IMAGE_CACHE_READ_FAILED');
  }
  const pacedRequest = createPacedRequest({ now, wait });
  const posts = await findSeededPostsNeedingCovers(postModel);
  const groupsByCategory = new Map();
  for (const group of groups) {
    for (const category of group.categories) {
      const categoryGroups = groupsByCategory.get(category) || [];
      categoryGroups.push(group);
      groupsByCategory.set(category, categoryGroups);
    }
  }

  const matchedGroupKeys = new Set();
  const groupsByPost = new Map();
  const groupIndexesByCategory = new Map();
  let matchedPostCount = 0;
  for (const post of posts) {
    const categorySlug = post.category?.slug || post.categorySlug;
    const categoryGroups = groupsByCategory.get(categorySlug) || [];
    const groupIndex = groupIndexesByCategory.get(categorySlug) || 0;
    const group = categoryGroups.length ? categoryGroups[groupIndex % categoryGroups.length] : null;
    if (group) {
      groupsByPost.set(post, group);
      groupIndexesByCategory.set(categorySlug, groupIndex + 1);
      matchedGroupKeys.add(group.key);
      matchedPostCount += 1;
    }
  }
  console.log(`Posts needing covers: ${posts.length}`);
  console.log(`Group keys matched: ${[...matchedGroupKeys].join(', ') || 'none'}`);
  if (!posts.length) console.log('No seeded posts need covers.');
  if (posts.length && !matchedGroupKeys.size) {
    console.log('No image groups match the categories of the uncovered seeded posts.');
  } else if (matchedPostCount < posts.length) {
    console.log(`No group matches the category of ${posts.length - matchedPostCount} uncovered seeded post(s).`);
  }

  const hitsByGroup = new Map();
  const nextHitByGroup = new Map();
  const usedImageIds = new Set(cache.usedImageIds.map(String));
  const stats = {
    database: EXPECTED_DATABASE,
    postsConsidered: posts.length,
    postsNeedingCovers: posts.length,
    searchesMade: 0,
    postsCovered: 0,
    cloudinaryUploads: 0,
    skippedExisting: 0,
    skippedNonSeeded: 0,
    skippedPeople: 0,
    skippedInvalidImages: 0,
    downloadFailures: 0,
    uploadFailures: 0,
    validationFailures: 0,
    updateConflicts: 0,
    noImagePosts: [],
    maxUploads,
    maxReached: false,
    rateLimited: false,
    unprocessedPosts: 0,
  };

  for (let postIndex = 0; postIndex < posts.length; postIndex += 1) {
    const post = posts[postIndex];
    if (!post.seeded) {
      stats.skippedNonSeeded += 1;
      continue;
    }
    if (post.coverImage) {
      stats.skippedExisting += 1;
      continue;
    }
    if (stats.cloudinaryUploads >= maxUploads) {
      stats.maxReached = true;
      stats.unprocessedPosts = posts.slice(postIndex).filter((item) => item.seeded && !item.coverImage).length;
      break;
    }

    const group = groupsByPost.get(post);
    if (!group) {
      stats.noImagePosts.push(postLabel(post));
      continue;
    }

    let groupSearch = hitsByGroup.get(group.key);
    if (!groupSearch) {
      groupSearch = await searchPixabay(group, {
        apiKey: apiKey.trim(),
        fetchImpl,
        cache,
        cacheStore,
        now,
        pacedRequest,
        onSearch: () => {
          stats.searchesMade += 1;
          console.log(`Searches made: ${stats.searchesMade}`);
        },
      });
      hitsByGroup.set(group.key, groupSearch);
    }
    if (groupSearch.rateLimited) {
      stats.rateLimited = true;
      stats.unprocessedPosts = posts.slice(postIndex).filter((item) => item.seeded && !item.coverImage).length;
      break;
    }

    let assigned = false;
    let rateLimited = false;
    const hits = groupSearch.hits;
    let nextHit = nextHitByGroup.get(group.key) || 0;
    while (nextHit < hits.length) {
      const hit = hits[nextHit];
      nextHit += 1;
      nextHitByGroup.set(group.key, nextHit);

      const imageId = hit?.id == null ? '' : String(hit.id);
      if (!imageId || usedImageIds.has(imageId)) continue;
      if (hasPeopleTags(hit.tags)) {
        stats.skippedPeople += 1;
        continue;
      }
      const creditLine = creditLineFor(hit);
      if (!creditLine) {
        stats.skippedInvalidImages += 1;
        continue;
      }

      const creditedContent = appendCredit(String(post.content || ''), creditLine);
      let payload;
      try {
        payload = postUpdateSchema.validateSync({
          content: creditedContent,
          coverImageAlt: group.alt,
        }, { abortEarly: false, strict: true });
      } catch (error) {
        stats.validationFailures += 1;
        console.error(`Image seed warning (POST_SAVE: ${safePostSaveDiagnostic(error)}).`);
        break;
      }

      const downloaded = await downloadPixabayImage(hit.largeImageURL, { fetchImpl, pacedRequest });
      if (downloaded.rateLimited) {
        rateLimited = true;
        break;
      }
      if (downloaded.failed) {
        stats.downloadFailures += 1;
        console.error(`Image seed warning (IMAGE_DOWNLOAD: ${downloaded.reason}).`);
        continue;
      }
      if (downloaded.tooLarge) {
        console.error('Image seed warning (IMAGE_VALIDATE: size).');
        stats.skippedInvalidImages += 1;
        continue;
      }
      if (downloaded.invalid || !detectImageType(downloaded.buffer)) {
        console.error('Image seed warning (IMAGE_VALIDATE: type).');
        stats.skippedInvalidImages += 1;
        continue;
      }

      let uploaded;
      try {
        uploaded = await pacedRequest(() => uploadBuffer({
          buffer: downloaded.buffer,
          cloudinaryClient,
          cloudName,
        }));
      } catch (error) {
        const status = Number(error?.http_code || error?.status || error?.statusCode);
        const code = (typeof error?.code === 'string' && /^[A-Za-z0-9_]+$/.test(error.code))
          ? error.code
          : Number.isInteger(error?.code)
            ? String(error.code)
          : Number.isInteger(status) && status >= 100 && status <= 599
            ? String(status)
            : 'UPLOAD_FAILED';
        if (status === 429) {
          rateLimited = true;
          console.error('Image seed warning (CLOUDINARY_UPLOAD: 429).');
          break;
        }
        stats.uploadFailures += 1;
        console.error(`Image seed warning (CLOUDINARY_UPLOAD: ${code}).`);
        continue;
      }
      stats.cloudinaryUploads += 1;
      const asset = parseBizagistCloudinaryUrl(uploaded?.url, cloudName);
      if (!asset || asset.publicId !== uploaded.publicId) {
        if (uploaded?.publicId) await cleanupUploadedAsset(uploaded.publicId, { postModel, cloudinaryClient, pacedRequest });
        stats.uploadFailures += 1;
        console.error('Image seed warning (CLOUDINARY_UPLOAD: INVALID_RESPONSE).');
        continue;
      }

      try {
        payload = postUpdateSchema.validateSync({
          ...payload,
          coverImage: uploaded.url,
        }, { abortEarly: false, strict: true });
      } catch (error) {
        await cleanupUploadedAsset(asset.publicId, { postModel, cloudinaryClient, pacedRequest });
        stats.validationFailures += 1;
        console.error(`Image seed warning (POST_SAVE: ${safePostSaveDiagnostic(error)}).`);
        continue;
      }

      if (!usedImageIds.has(imageId)) {
        cache.usedImageIds.push(imageId);
        usedImageIds.add(imageId);
        try {
          await cacheStore.save(cache);
        } catch {
          await cleanupUploadedAsset(asset.publicId, { postModel, cloudinaryClient, pacedRequest });
          throw makeStageError('CACHE_IO', 'write failed', 'IMAGE_CACHE_WRITE_FAILED');
        }
      }

      let updateResult;
      try {
        updateResult = await postModel.updateOne({
          _id: post._id,
          seeded: true,
          content: post.content,
          $or: [{ coverImage: null }, { coverImage: '' }],
        }, {
          $set: {
            ...payload,
            coverImagePublicId: asset.publicId,
            readTimeMinutes: calculateReadTime(payload.content),
          },
        }, { runValidators: true });
      } catch (error) {
        await cleanupUploadedAsset(asset.publicId, { postModel, cloudinaryClient, pacedRequest });
        throw makeStageError(
          'POST_SAVE',
          safePostSaveDiagnostic(error),
          'POST_UPDATE_FAILED',
        );
      }

      if (!matchedUpdate(updateResult)) {
        stats.updateConflicts += 1;
        await cleanupUploadedAsset(asset.publicId, { postModel, cloudinaryClient, pacedRequest });
        break;
      }

      stats.postsCovered += 1;
      console.log(`Images assigned: ${stats.postsCovered}`);
      assigned = true;
      break;
    }

    if (rateLimited) {
      stats.rateLimited = true;
      stats.unprocessedPosts = posts.slice(postIndex).filter((item) => item.seeded && !item.coverImage).length;
      break;
    }
    if (!assigned && !stats.noImagePosts.includes(postLabel(post))) stats.noImagePosts.push(postLabel(post));
  }

  return stats;
}

function printReport(stats) {
  console.log(`Database: ${stats.database}`);
  console.log(
    `Progress: posts needing covers=${stats.postsNeedingCovers}, `
    + `searches made=${stats.searchesMade}, images assigned=${stats.postsCovered}.`,
  );
  console.log(
    `Image seed: considered=${stats.postsConsidered}, covered=${stats.postsCovered}, `
    + `Cloudinary uploads=${stats.cloudinaryUploads}, existing covers skipped=${stats.skippedExisting}, `
    + `people-tagged images skipped=${stats.skippedPeople}, invalid images skipped=${stats.skippedInvalidImages}, `
    + `download failures=${stats.downloadFailures}, upload failures=${stats.uploadFailures}, `
    + `validation failures=${stats.validationFailures}, update conflicts=${stats.updateConflicts}, `
    + `rate limited=${stats.rateLimited}, max=${stats.maxUploads}.`,
  );
  if (stats.noImagePosts.length) {
    console.log(`No images available for seeded posts: ${stats.noImagePosts.join(', ')}`);
  }
  if (stats.unprocessedPosts) console.log(`Unprocessed seeded posts: ${stats.unprocessedPosts}`);
}

async function runSeedImages(args = process.argv.slice(2)) {
  let connected = false;
  let stage = 'ENV_CHECK';
  try {
    const max = parseMaxArgument(args);
    let env;
    try {
      env = loadEnvironment();
    } catch (error) {
      const missingKey = error.code === 'MISSING_ENV'
        ? error.message.match(/Missing required environment variable: ([A-Z0-9_]+)/)?.[1]
        : null;
      throw makeStageError(
        'ENV_CHECK',
        missingKey ? `missing ${missingKey}` : 'configuration invalid',
        error.code || 'ENV_CHECK_FAILED',
      );
    }
    const apiKey = process.env.PIXABAY_API_KEY;
    if (typeof apiKey !== 'string' || !apiKey.trim()) {
      throw makeStageError('ENV_CHECK', 'missing PIXABAY_API_KEY', 'PIXABAY_API_KEY_MISSING');
    }

    stage = 'DB_VERIFY';
    try {
      await connectDatabase(env.MONGODB_URI);
    } catch {
      throw makeStageError('DB_VERIFY', 'connection failed', 'DB_CONNECTION_FAILED');
    }
    connected = true;
    if (mongoose.connection.name !== EXPECTED_DATABASE) {
      throw makeStageError('DB_VERIFY', 'database mismatch', 'WRONG_DATABASE');
    }
    let cloudinaryClient;
    try {
      cloudinaryClient = configureCloudinary(env);
    } catch (error) {
      const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
        ? error.code
        : 'CONFIGURATION_FAILED';
      throw makeStageError('CLOUDINARY_UPLOAD', code, 'CLOUDINARY_CONFIG_FAILED');
    }
    stage = 'FIND_POSTS';
    const stats = await seedImages({
      databaseName: mongoose.connection.name,
      cloudinaryClient,
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey,
      max,
    });
    printReport(stats);
    return stats;
  } catch (error) {
    const failureStage = error.stage || stage;
    let reason = error.reason || 'operation failed';
    if (failureStage === 'PIXABAY_SEARCH' && /^HTTP \d{3}$/.test(reason)) {
      reason = `HTTP ${reason.slice(5)}`;
    }
    console.error(`Image seed stopped (${failureStage}: ${reason}).`);
    process.exitCode = 1;
    return null;
  } finally {
    if (connected) await mongoose.disconnect();
  }
}

if (require.main === module) runSeedImages();

module.exports = {
  CACHE_TTL_MS,
  DEFAULT_MAX_UPLOADS,
  EXPECTED_DATABASE,
  MAX_IMAGE_BYTES,
  appendCredit,
  createImageCacheStore,
  createPacedRequest,
  findSeededPostsNeedingCovers,
  hasPeopleTags,
  parseMaxArgument,
  printReport,
  safeNetworkCode,
  safePostSaveDiagnostic,
  seedImages,
};
