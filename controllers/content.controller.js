const mongoose = require('mongoose');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const User = require('../models/user.model');
const Like = require('../models/like.model');
const Comment = require('../models/comment.model');
const { generateUniqueSlug } = require('../utils/slug');
const { sendError } = require('../utils/http-response');
const { deleteCloudinaryAssetIfUnreferenced } = require('../services/cloudinary-assets.service');

const publicCategory = (item) => ({ id: String(item._id), name: item.name, slug: item.slug, description: item.description, group: item.group });
const isId = (value) => mongoose.isValidObjectId(value);
const duplicate = (error) => error?.code === 11000;
const categoryNameCollation = { locale: 'en', strength: 2 };

async function categoryNameInUse(name, exceptId = null) {
  const filter = { name };
  if (exceptId) filter._id = { $ne: exceptId };
  return Category.findOne(filter).collation(categoryNameCollation).select('_id').lean();
}

async function addLikedByMe(posts, userId) {
  if (!posts.length) return [];
  let liked = new Set();
  if (userId) {
    const rows = await Like.find({ user: userId, post: { $in: posts.map((post) => post._id) } }).select('post -_id').lean();
    liked = new Set(rows.map((row) => String(row.post)));
  }
  return posts.map((post) => serializePost(post, liked.has(String(post._id))));
}

function serializePost(post, likedByMe = false, includeContent = false) {
  const author = post.author && typeof post.author === 'object' ? { name: post.author.name } : null;
  const category = post.category && typeof post.category === 'object'
    ? { name: post.category.name, slug: post.category.slug, group: post.category.group }
    : null;
  const output = {
    id: String(post._id), title: post.title, slug: post.slug, excerpt: post.excerpt,
    author, category, tags: post.tags, coverImage: post.coverImage || null,
    coverImageAlt: post.coverImageAlt || null, readTimeMinutes: post.readTimeMinutes,
    viewCount: post.viewCount, likeCount: post.likeCount, commentCount: post.commentCount, likedByMe,
    featured: post.featured, status: post.status, publishedAt: post.publishedAt,
    createdAt: post.createdAt, updatedAt: post.updatedAt,
  };
  if (includeContent) output.content = post.content;
  return output;
}

function pagination(res, page, limit, total, items) {
  return res.json({ items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}

function createCategoryController() {
  async function list(req, res) {
    const groups = await Promise.all(['sport', 'general'].map((group) => Category.find({ group }).sort({ name: 1 }).lean()));
    return res.json({ items: groups.flat().map(publicCategory) });
  }
  async function posts(req, res) {
    const category = await Category.findOne({ slug: req.params.slug }).select('_id').lean();
    if (!category) return sendError(res, 404, 'NOT_FOUND', 'Category not found.');
    const { page, limit } = req.validatedQuery;
    const filter = { category: category._id, status: 'published' };
    const [total, rows] = await Promise.all([
      Post.countDocuments(filter),
      Post.find(filter).sort({ publishedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('author', Post.publicAuthorProjection()).populate('category', 'name slug group').lean(),
    ]);
    return pagination(res, page, limit, total, await addLikedByMe(rows, req.user?._id));
  }
  return { list, posts };
}

function createAdminCategoryController() {
  async function create(req, res) {
    const values = req.validatedBody;
    if (await categoryNameInUse(values.name)) return sendError(res, 409, 'CATEGORY_NAME_IN_USE', 'A category with this name already exists.');
    try {
      const slug = await generateUniqueSlug(values.name, (candidate) => Category.exists({ slug: candidate }), 100);
      const category = await Category.create({ ...values, slug });
      return res.status(201).json({ category: publicCategory(category) });
    } catch (error) { if (duplicate(error)) return sendError(res, 409, 'SLUG_IN_USE', 'Category slug is already in use.'); throw error; }
  }
  async function update(req, res) {
    const category = await Category.findById(req.params.id);
    if (!category) return sendError(res, 404, 'NOT_FOUND', 'Category not found.');
    const name = req.validatedBody.name ?? category.name;
    if (await categoryNameInUse(name, category._id)) return sendError(res, 409, 'CATEGORY_NAME_IN_USE', 'A category with this name already exists.');
    Object.assign(category, req.validatedBody);
    try { await category.save(); return res.json({ category: publicCategory(category) }); }
    catch (error) { if (duplicate(error)) return sendError(res, 409, 'SLUG_IN_USE', 'Category slug is already in use.'); throw error; }
  }
  async function remove(req, res) {
    const category = await Category.findById(req.params.id);
    if (!category) return sendError(res, 404, 'NOT_FOUND', 'Category not found.');
    if (await Post.exists({ category: category._id })) return sendError(res, 409, 'CATEGORY_IN_USE', 'Category has posts and cannot be deleted.');
    await category.deleteOne();
    return res.status(204).end();
  }
  return { create, update, remove };
}

function createPostController({ jwtSecret, isProduction }) {
  async function list(req, res) {
    const { page, limit, q, search, category, group, tag, featured, sort } = req.validatedQuery;
    const filter = { status: 'published' };
    if (category) {
      const categoryRecord = await Category.findOne({ slug: category }).select('_id').lean();
      if (!categoryRecord) return pagination(res, page, limit, 0, []);
      filter.category = categoryRecord._id;
    }
    if (group) {
      const ids = await Category.find({ group }).distinct('_id');
      filter.category = filter.category ? { $in: ids.filter((id) => String(id) === String(filter.category)) } : { $in: ids };
    }
    if (tag) filter.tags = tag;
    if (featured !== undefined) filter.featured = featured;
    const term = q || search;
    if (term) filter.$text = { $search: term };
    let query = Post.find(filter);
    if (sort === 'popular') {
      const recentFilter = { ...filter, publishedAt: { $gte: new Date(Date.now() - 7 * 86400000) } };
      const recentCount = await Post.countDocuments(recentFilter);
      if (recentCount >= 5) filter.publishedAt = recentFilter.publishedAt;
      query = Post.find(filter).sort({ likeCount: -1, viewCount: -1, publishedAt: -1 });
    } else if (term) query = query.select({ score: { $meta: 'textScore' } }).sort({ score: { $meta: 'textScore' }, publishedAt: -1 });
    else query = query.sort({ publishedAt: -1 });
    const [total, rows] = await Promise.all([Post.countDocuments(filter), query.skip((page - 1) * limit).limit(limit).populate('author', Post.publicAuthorProjection()).populate('category', 'name slug group').lean()]);
    return pagination(res, page, limit, total, await addLikedByMe(rows, req.user?._id));
  }

  async function detail(req, res) {
    let post = await Post.findOne({ slug: req.params.slug, status: 'published' }).populate('author', Post.publicAuthorProjection()).populate('category', 'name slug group').lean();
    if (!post) return sendError(res, 404, 'NOT_FOUND', 'Post not found.');
    const ua = req.get('user-agent') || '';
    const bot = /bot|crawler|spider|slurp|preview|headless|curl|wget|python-requests|axios|node-fetch/i.test(ua);
    const viewedCookie = 'bizagist_viewed_posts';
    let seen = [];
    try { seen = JSON.parse(req.cookies?.[viewedCookie] || '[]'); if (!Array.isArray(seen)) seen = []; } catch { seen = []; }
    const cutoff = Date.now() - 86400000;
    seen = seen.filter((entry) => entry && typeof entry.id === 'string' && Number(entry.at) > cutoff);
    const already = seen.some((entry) => entry.id === String(post._id));
    if (!bot && req.user?.role !== 'admin' && !already) {
      const result = await Post.updateOne({ _id: post._id, status: 'published' }, { $inc: { viewCount: 1 } });
      if (result.modifiedCount) post.viewCount += 1;
      seen.push({ id: String(post._id), at: Date.now() });
      seen = seen.slice(-40);
      res.cookie(viewedCookie, JSON.stringify(seen), { httpOnly: true, sameSite: 'lax', secure: isProduction, maxAge: 86400000, path: '/' });
    }
    const relatedRows = await Post.aggregate([
      { $match: { status: 'published', category: post.category._id, _id: { $ne: post._id } } },
      { $addFields: { sharedTagCount: { $size: { $setIntersection: ['$tags', { $literal: post.tags || [] }] } } } },
      { $match: { sharedTagCount: { $gt: 0 } } },
      { $sort: { sharedTagCount: -1, publishedAt: -1 } }, { $limit: 4 },
    ]);
    if (relatedRows.length < 4) {
      const exclude = [post._id, ...relatedRows.map((item) => item._id)];
      relatedRows.push(...await Post.find({ status: 'published', category: post.category._id, _id: { $nin: exclude } }).sort({ publishedAt: -1 }).limit(4 - relatedRows.length).lean());
    }
    const ids = [post, ...relatedRows].map((item) => item._id);
    const authors = await User.find({ _id: { $in: [...new Set([post.author?._id, ...relatedRows.map((item) => item.author)].filter(Boolean))] } }).select('name').lean();
    const byId = new Map(authors.map((author) => [String(author._id), author]));
    const normalized = relatedRows.map((item) => ({ ...item, author: byId.get(String(item.author)), category: post.category }));
    const likedIds = req.user ? new Set((await Like.find({ user: req.user._id, post: { $in: ids } }).select('post -_id').lean()).map((item) => String(item.post))) : new Set();
    return res.json({ post: serializePost(post, likedIds.has(String(post._id)), true), related: normalized.map((item) => serializePost(item, likedIds.has(String(item._id)))) });
  }
  return { list, detail };
}

function createAdminPostController({ cloudinaryClient = null } = {}) {
  async function getById(req, res) {
    const post = await Post.findById(req.params.id).populate('author', Post.publicAuthorProjection()).populate('category', 'name slug group').lean();
    if (!post) return sendError(res, 404, 'NOT_FOUND', 'Post not found.');
    return res.json({ post: { ...serializePost(post, false, true), status: post.status } });
  }
  async function list(req, res) {
    const { page, limit, q, search, status, category, tag, featured } = req.validatedQuery;
    const filter = {};
    if (status) filter.status = status;
    if (category) { const row = await Category.findOne({ slug: category }).select('_id').lean(); filter.category = row?._id || null; }
    if (tag) filter.tags = tag;
    if (featured !== undefined) filter.featured = featured;
    if (q || search) filter.$text = { $search: q || search };
    const rowsQuery = Post.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('author', Post.publicAuthorProjection()).populate('category', 'name slug group').lean();
    const [total, rows] = await Promise.all([Post.countDocuments(filter), rowsQuery]);
    return pagination(res, page, limit, total, rows.map((row) => serializePost(row)));
  }
  async function create(req, res) {
    const values = req.validatedBody;
    const slug = await generateUniqueSlug(values.title, (candidate) => Post.exists({ slug: candidate }), 200);
    try {
      const post = await Post.create({ ...values, slug, author: req.user._id, status: values.status || 'draft' });
      return res.status(201).json({ post: serializePost(await post.populate([{ path: 'author', select: Post.publicAuthorProjection() }, { path: 'category', select: 'name slug group' }])) });
    } catch (error) { if (duplicate(error)) return sendError(res, 409, 'SLUG_IN_USE', 'Post slug is already in use.'); throw error; }
  }
  async function update(req, res) {
    const post = await Post.findById(req.params.id).select('+coverImagePublicId');
    if (!post) return sendError(res, 404, 'NOT_FOUND', 'Post not found.');
    const oldSlug = post.slug;
    const oldPublicId = post.coverImagePublicId;
    Object.assign(post, req.validatedBody);
    if (req.validatedBody.title && !req.validatedBody.slug) post.slug = await generateUniqueSlug(req.validatedBody.title, (candidate) => candidate !== oldSlug && Post.exists({ slug: candidate }), 200);
    try {
      await post.save();
      if (oldPublicId && oldPublicId !== post.coverImagePublicId) {
        await deleteCloudinaryAssetIfUnreferenced({ publicId: oldPublicId, postId: post._id, postModel: Post, cloudinaryClient });
      }
      await post.populate([{ path: 'author', select: Post.publicAuthorProjection() }, { path: 'category', select: 'name slug group' }]);
      return res.json({ post: serializePost(post), slugChangedWarning: oldSlug !== post.slug && post.status === 'published' });
    } catch (error) { if (duplicate(error)) return sendError(res, 409, 'SLUG_IN_USE', 'Post slug is already in use.'); throw error; }
  }
  async function changeStatus(req, res) {
    const post = await Post.findById(req.params.id);
    if (!post) return sendError(res, 404, 'NOT_FOUND', 'Post not found.');
    post.status = req.validatedBody.status;
    if (post.status === 'draft') post.featured = false;
    await post.save();
    return res.json({ post: serializePost(await post.populate([{ path: 'author', select: Post.publicAuthorProjection() }, { path: 'category', select: 'name slug group' }])) });
  }
  async function changeFeatured(req, res) {
    const post = await Post.findById(req.params.id);
    if (!post) return sendError(res, 404, 'NOT_FOUND', 'Post not found.');
    if (req.validatedBody.featured && post.status !== 'published') return sendError(res, 409, 'POST_NOT_PUBLISHED', 'Only published posts can be featured.');
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        if (req.validatedBody.featured) await Post.updateMany({ _id: { $ne: post._id }, featured: true }, { $set: { featured: false } }, { session });
        post.featured = req.validatedBody.featured;
        await post.save({ session });
      });
    } catch (error) {
      if (duplicate(error)) return sendError(res, 409, 'FEATURE_CONFLICT', 'Another post was featured at the same time. Retry the request.');
      throw error;
    } finally { await session.endSession(); }
    await post.populate([{ path: 'author', select: Post.publicAuthorProjection() }, { path: 'category', select: 'name slug group' }]);
    return res.json({ post: serializePost(post) });
  }
  async function remove(req, res) {
    const post = await Post.findById(req.params.id).select('+coverImagePublicId');
    if (!post) return sendError(res, 404, 'NOT_FOUND', 'Post not found.');
    const oldPublicId = post.coverImagePublicId;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Like.deleteMany({ post: post._id }, { session });
        await Comment.deleteMany({ post: post._id }, { session });
        await post.deleteOne({ session });
      });
    }
    finally { await session.endSession(); }
    if (oldPublicId) await deleteCloudinaryAssetIfUnreferenced({ publicId: oldPublicId, postId: post._id, postModel: Post, cloudinaryClient });
    return res.status(204).end();
  }
  return { getById, list, create, update, changeStatus, changeFeatured, remove };
}

module.exports = { createCategoryController, createAdminCategoryController, createPostController, createAdminPostController, serializePost };
