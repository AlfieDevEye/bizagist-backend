const mongoose = require('mongoose');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const Like = require('../models/like.model');
const Comment = require('../models/comment.model');
const { loadEnvironment } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { configureCloudinary } = require('../config/cloudinary');
const { generateUniqueSlug, slugify } = require('../utils/slug');
const { deleteCloudinaryAssetIfUnreferenced } = require('../services/cloudinary-assets.service');
const { categories, articles: originalArticles } = require('./seed-data/content');
const { articles: batchOneArticles } = require('./seed-data/batch-01');
const { articles: generalArticles } = require('./seed-data/batch-general');

const EXPECTED_DATABASE = 'bizagist';
const CATEGORY_NAME_COLLATION = { locale: 'en', strength: 2 };
const articles = [...originalArticles, ...batchOneArticles, ...generalArticles]
  .sort((first, second) => first.daysAgo - second.daysAgo);

async function findOrGenerateSeedSlug(name, model, maxLength) {
  let seedMatch = null;
  const slug = await generateUniqueSlug(name, async (candidate) => {
    const existing = await model.findOne({ slug: candidate }).select('_id seeded').lean();
    if (!existing) return false;
    if (existing.seeded) {
      seedMatch = existing;
      return false;
    }
    return true;
  }, maxLength);
  return { slug, seedMatch };
}

async function seedContent({
  databaseName = mongoose.connection.name,
  userModel = User,
  categoryModel = Category,
  postModel = Post,
  now = new Date(),
} = {}) {
  if (databaseName !== EXPECTED_DATABASE) {
    const error = new Error('The connected database must be bizagist.');
    error.code = 'WRONG_DATABASE';
    throw error;
  }

  const admin = await userModel.findOne({ role: 'admin', isActive: true }).select('_id').lean();
  if (!admin) {
    const error = new Error('No active admin exists. Run npm.cmd run seed:admin before seeding content.');
    error.code = 'NO_ADMIN';
    throw error;
  }

  const nonSeedFeature = await postModel.exists({ featured: true, seeded: { $ne: true } });
  if (nonSeedFeature) {
    const error = new Error('A non-seeded post is already featured; content seed stopped without changes.');
    error.code = 'FEATURED_CONFLICT';
    throw error;
  }

  const stats = { categoriesCreated: 0, categoriesSkipped: 0, postsCreated: 0, postsSkipped: 0 };
  const categoryByKey = new Map();

  for (const source of categories) {
    const matches = await categoryModel.find({ $or: [{ slug: source.slug }, { name: source.name }] })
      .collation(CATEGORY_NAME_COLLATION)
      .sort({ seeded: -1, createdAt: 1 })
      .limit(1)
      .lean();
    const existing = matches[0];
    if (existing) {
      if (existing.seeded) categoryByKey.set(source.slug, existing);
      stats.categoriesSkipped += 1;
      continue;
    }

    const { slug } = await findOrGenerateSeedSlug(source.name, categoryModel, 100);
    const category = await categoryModel.create({ ...source, slug, seeded: true });
    categoryByKey.set(source.slug, category);
    stats.categoriesCreated += 1;
  }

  for (const article of articles) {
    const category = categoryByKey.get(article.category);
    if (!category) {
      stats.postsSkipped += 1;
      continue;
    }

    const existing = await postModel.findOne({
      $or: [
        { slug: slugify(article.title, 200) },
        { title: article.title },
      ],
    }).collation(CATEGORY_NAME_COLLATION).select('_id').lean();
    if (existing) {
      stats.postsSkipped += 1;
      continue;
    }

    const { slug } = await findOrGenerateSeedSlug(article.title, postModel, 200);
    const publishedAt = new Date(now.getTime() - article.daysAgo * 24 * 60 * 60 * 1000);
    const post = await postModel.create({
      title: article.title,
      slug,
      excerpt: article.excerpt,
      content: article.content,
      author: admin._id,
      category: category._id,
      tags: article.tags,
      likeCount: article.likeCount || 0,
      viewCount: article.viewCount || 0,
      featured: article.featured === true,
      status: 'published',
      seeded: true,
    });
    await postModel.updateOne({ _id: post._id }, { $set: { publishedAt } });
    stats.postsCreated += 1;
  }

  return stats;
}

async function removeSeedContent({
  databaseName = mongoose.connection.name,
  categoryModel = Category,
  postModel = Post,
  likeModel = Like,
  commentModel = Comment,
  cloudinaryClient = null,
  startSession = () => mongoose.startSession(),
} = {}) {
  if (databaseName !== EXPECTED_DATABASE) {
    const error = new Error('The connected database must be bizagist.');
    error.code = 'WRONG_DATABASE';
    throw error;
  }

  const stats = { postsRemoved: 0, likesRemoved: 0, commentsRemoved: 0, categoriesRemoved: 0, categoriesKept: 0, assetsRemoved: 0 };
  const publicIds = new Set();
  const session = await startSession();
  try {
    await session.withTransaction(async () => {
      const seededPosts = await postModel.find({ seeded: true }).select('_id coverImagePublicId').session(session).lean();
      const postIds = seededPosts.map((post) => post._id);
      for (const post of seededPosts) if (post.coverImagePublicId) publicIds.add(post.coverImagePublicId);
      if (postIds.length) {
        const likes = await likeModel.deleteMany({ post: { $in: postIds } }, { session });
        stats.likesRemoved = likes.deletedCount;
        const comments = await commentModel.deleteMany({ post: { $in: postIds } }, { session });
        stats.commentsRemoved = comments.deletedCount;
      }
      const posts = await postModel.deleteMany({ seeded: true }, { session });
      stats.postsRemoved = posts.deletedCount;

      const seededCategories = await categoryModel.find({ seeded: true }).session(session);
      for (const category of seededCategories) {
        const hasNonSeedPost = await postModel.exists({ category: category._id, seeded: { $ne: true } }).session(session);
        if (hasNonSeedPost) {
          stats.categoriesKept += 1;
          continue;
        }
        const result = await categoryModel.deleteOne({ _id: category._id, seeded: true }, { session });
        stats.categoriesRemoved += result.deletedCount;
      }
    });
  } finally {
    await session.endSession();
  }
  for (const publicId of publicIds) {
    const result = await deleteCloudinaryAssetIfUnreferenced({ publicId, postModel, cloudinaryClient });
    if (result.deleted) stats.assetsRemoved += 1;
  }
  return stats;
}

async function runSeedContent(remove = process.argv.includes('--remove')) {
  try {
    const env = loadEnvironment();
    await connectDatabase(env.MONGODB_URI);
    if (mongoose.connection.name !== EXPECTED_DATABASE) {
      console.error('Content seed stopped: the configured database must be bizagist; no changes made.');
      process.exitCode = 1;
      return;
    }
    console.log(`Database: ${EXPECTED_DATABASE}`);
    const cloudinaryClient = configureCloudinary(env);
    if (remove) {
      const stats = await removeSeedContent({ cloudinaryClient });
      console.log(`Seeded content removed: posts=${stats.postsRemoved}, likes=${stats.likesRemoved}, comments=${stats.commentsRemoved}, categories=${stats.categoriesRemoved}, categories kept=${stats.categoriesKept}, assets=${stats.assetsRemoved}.`);
    } else {
      const stats = await seedContent();
      console.log(`Seeded content: categories created=${stats.categoriesCreated}, categories skipped=${stats.categoriesSkipped}, posts created=${stats.postsCreated}, posts skipped=${stats.postsSkipped}.`);
    }
  } catch (error) {
    if (error.code === 'MISSING_ENV') console.error(error.message);
    else if (error.code === 'NO_ADMIN') console.error(error.message);
    else if (error.code === 'FEATURED_CONFLICT') console.error(error.message);
    else if (error.code === 'WRONG_DATABASE') console.error('Content seed stopped: the configured database must be bizagist; no changes made.');
    else if (error.code !== 'DB_CONNECTION_FAILED') console.error('Content seed failed; no connection details were printed.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) runSeedContent();

module.exports = { EXPECTED_DATABASE, articles, seedContent, removeSeedContent, runSeedContent };
