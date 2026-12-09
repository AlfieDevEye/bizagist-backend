process.env.CLOUDINARY_CLOUD_NAME = 'bizagist-test-cloud';

const request = require('supertest');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const Like = require('../models/like.model');
const Comment = require('../models/comment.model');
const { createApp } = require('../application');
const { seedContent, removeSeedContent, articles } = require('../scripts/seedContent');
const { categories } = require('../scripts/seed-data/content');
const { articles: batchOneArticles } = require('../scripts/seed-data/batch-01');
const { articles: generalArticles } = require('../scripts/seed-data/batch-general');
const { slugify } = require('../utils/slug');
require('./mongo.setup');

const SECRET = 'content-seed-test-secret-long-enough-123456';

test('each seed article is 600 to 800 words of Markdown without raw HTML or images', () => {
  for (const article of articles) {
    const bodyWithoutHeadingMarkers = article.content.replace(/^#{1,6}[ \t]+/gm, '');
    const wordCount = bodyWithoutHeadingMarkers.trim().split(/\s+/).filter(Boolean).length;
    expect(wordCount).toBeGreaterThanOrEqual(600);
    expect(wordCount).toBeLessThanOrEqual(800);
    expect(article.content).not.toMatch(/<\/?[a-z][^>]*>/i);
    expect(article.content).not.toMatch(/!\[[^\]]*\]\([^)]*\)/);
  }
});

test('batch one contains the requested category mix and safe article fields', () => {
  const counts = batchOneArticles.reduce((result, article) => {
    result[article.category] = (result[article.category] || 0) + 1;
    return result;
  }, {});

  expect(batchOneArticles).toHaveLength(18);
  expect(counts).toEqual({
    football: 5,
    basketball: 2,
    'boxing-and-mma': 2,
    athletics: 2,
    tennis: 2,
    'formula-1': 2,
    business: 2,
    entertainment: 1,
  });
  expect(batchOneArticles.every((article) => (
    article.featured === false
    && article.tags.length >= 2
    && article.tags.length <= 4
    && article.tags.every((tag) => tag === tag.toLowerCase())
    && !Object.prototype.hasOwnProperty.call(article, 'imageGroup')
  ))).toBe(true);
});

test('general batch contains nine Business and nine Entertainment articles with six-week dates', () => {
  expect(generalArticles).toHaveLength(18);
  expect(generalArticles.filter((article) => article.category === 'business')).toHaveLength(9);
  expect(generalArticles.filter((article) => article.category === 'entertainment')).toHaveLength(9);
  expect(generalArticles.every((article) => (
    article.daysAgo >= 0
    && article.daysAgo <= 42
    && article.featured === false
    && article.tags.length >= 2
    && article.tags.length <= 4
    && article.tags.every((tag) => tag === tag.toLowerCase())
    && !Object.prototype.hasOwnProperty.call(article, 'imageGroup')
  ))).toBe(true);
});
async function createAdmin() {
  return User.create({ name: 'Seed Test Admin', email: 'seed-test-admin@example.com', password: 'test-hash', role: 'admin' });
}

test('seed creates eight categories and 48 valid published posts with one featured Football explainer', async () => {
  const admin = await createAdmin();
  const seededAt = new Date();
  const stats = await seedContent({ now: seededAt });
  expect(stats).toEqual({ categoriesCreated: 8, categoriesSkipped: 0, postsCreated: 48, postsSkipped: 0 });
  expect(await Category.countDocuments({ seeded: true })).toBe(8);
  expect(await Post.countDocuments({ seeded: true, status: 'published' })).toBe(48);
  expect(await Post.countDocuments({ seeded: true, featured: true, status: 'published' })).toBe(1);

  const posts = await Post.find({ seeded: true }).sort({ publishedAt: -1 });
  const seededCategories = await Category.find({ seeded: true }).sort({ name: 1 });
  expect(seededCategories.map((item) => item.name).sort()).toEqual(categories.map((item) => item.name).sort());
  expect(seededCategories.filter((item) => item.group === 'sport')).toHaveLength(6);
  expect(seededCategories.filter((item) => item.group === 'general')).toHaveLength(2);
  expect(posts.map((post) => post.author.toString()).every((id) => id === admin._id.toString())).toBe(true);
  expect(posts.every((post) => post.status === 'published' && post.likeCount === 0 && post.viewCount === 0)).toBe(true);
  expect(posts.every((post) => post.seeded && post.coverImage == null && post.coverImageAlt == null)).toBe(true);
  expect(posts.every((post) => post.tags.length >= 2 && post.tags.length <= 4 && post.tags.every((tag) => tag === tag.toLowerCase()))).toBe(true);
  expect(posts[0].publishedAt.getTime()).toBeGreaterThan(posts[posts.length - 1].publishedAt.getTime());
  expect(posts[0].publishedAt.getTime()).toBeLessThan(Date.now());
  expect(posts[posts.length - 1].publishedAt.getTime()).toBeGreaterThan(Date.now() - 46 * 86400000);
  expect(posts[posts.length - 1].publishedAt.getTime()).toBeLessThan(Date.now() - 44 * 86400000);
  const dates = posts.map((post) => post.publishedAt.toISOString().slice(0, 10));
  expect(Math.max(...[...new Set(dates)].map((date) => dates.filter((item) => item === date).length))).toBeLessThanOrEqual(3);
  const articleBySlug = new Map(articles.map((article) => [slugify(article.title, 200), article]));
  expect(posts.every((post) => {
    const article = articleBySlug.get(post.slug);
    return article && post.publishedAt.getTime() === seededAt.getTime() - article.daysAgo * 86400000;
  })).toBe(true);

  const featured = posts.find((post) => post.featured);
  expect(featured.slug).toBe(slugify('How a football league table really works (and why tiebreakers cause fights)', 200));
  expect(String(featured.category)).toBe(String((await Category.findOne({ slug: 'football' }))._id));
  expect(categories).toHaveLength(8);
  expect(categories.some((category) => category.slug === 'nigeria')).toBe(false);
  expect(articles).toHaveLength(48);
  expect(articles.find((article) => article.title === 'How Nigeria’s budget cycle works, in plain terms').category).toBe('business');
});

test('seed is idempotent and skips existing records without replacing editorial changes', async () => {
  await createAdmin();
  await seedContent();
  const editedPost = await Post.findOne({ slug: slugify(articles[0].title, 200) });
  editedPost.title = 'An editor changed this headline';
  editedPost.content = 'An editor changed this copy.';
  await editedPost.save();
  const editedCategory = await Category.findOne({ slug: 'football' });
  editedCategory.description = 'An editor changed this description.';
  await editedCategory.save();

  const stats = await seedContent();
  expect(stats).toEqual({ categoriesCreated: 0, categoriesSkipped: 8, postsCreated: 0, postsSkipped: 48 });
  expect(await Category.countDocuments()).toBe(8);
  expect(await Post.countDocuments()).toBe(48);
  expect((await Post.findById(editedPost._id)).title).toBe('An editor changed this headline');
  expect((await Category.findById(editedCategory._id)).description).toBe('An editor changed this description.');
});

test('seed matches existing post titles case-insensitively even when their slug changed', async () => {
  await createAdmin();
  await seedContent();
  const existingPost = await Post.findOne({ slug: slugify(articles[0].title, 200) });
  existingPost.title = existingPost.title.toUpperCase();
  existingPost.slug = 'editorial-slug-retained';
  await existingPost.save();

  const stats = await seedContent();

  expect(stats).toEqual({ categoriesCreated: 0, categoriesSkipped: 8, postsCreated: 0, postsSkipped: 48 });
  expect(await Post.countDocuments({ seeded: true })).toBe(48);
  expect(await Post.findOne({ slug: 'editorial-slug-retained' })).toBeTruthy();
});

test('seed matches a hand-made category by case-insensitive name and never creates a slug duplicate', async () => {
  await createAdmin();
  await Category.create({ name: 'FOOTBALL', slug: 'football-manual', group: 'sport', seeded: false });

  const stats = await seedContent();
  const footballs = await Category.find({ name: 'Football' }).collation({ locale: 'en', strength: 2 });
  expect(stats.categoriesCreated).toBe(7);
  expect(stats.categoriesSkipped).toBe(1);
  expect(footballs).toHaveLength(1);
  expect(footballs[0].slug).toBe('football-manual');
  expect(await Category.exists({ slug: 'football-2' })).toBeNull();
});

test('seeded posts appear in public feeds, featured feed, category feed, and text search without covers', async () => {
  await createAdmin();
  await seedContent();
  const app = createApp({ clientOrigin: 'http://localhost:5173', jwtSecret: SECRET, isProduction: false });
  const [posts, featured, categoryList, footballFeed, transferSearch] = await Promise.all([
    request(app).get('/api/v1/posts'),
    request(app).get('/api/v1/posts?featured=true'),
    request(app).get('/api/v1/categories'),
    request(app).get('/api/v1/categories/football/posts'),
    request(app).get('/api/v1/posts?q=transfer'),
  ]);
  expect(posts.status).toBe(200);
  expect(posts.body.pagination.total).toBe(48);
  expect(posts.body.items.every((post) => post.coverImage === null && post.coverImageAlt === null)).toBe(true);
  expect(featured.body.pagination.total).toBe(1);
  expect(featured.body.items[0].featured).toBe(true);
  expect(categoryList.body.items).toHaveLength(8);
  expect(footballFeed.body.pagination.total).toBe(9);
  expect(transferSearch.body.pagination.total).toBeGreaterThan(0);
});

test('cleanup removes only seeded posts and their Likes, keeping seeded categories used by a non-seeded post', async () => {
  const admin = await createAdmin();
  const reader = await User.create({ name: 'Reader', email: 'seed-cleanup-reader@example.com', password: 'test-hash' });
  await seedContent();
  const seededPost = await Post.findOne({ seeded: true });
  const seededCategory = await Category.findOne({ slug: 'football' });
  const regularCategory = await Category.create({ name: 'Community', slug: 'community', group: 'general' });
  const regularPost = await Post.create({
    title: 'Community story', slug: 'community-story', excerpt: 'A regular post', content: 'Editorial copy.',
    author: admin._id, category: seededCategory._id, seeded: false,
  });
  const otherPost = await Post.create({
    title: 'Another story', slug: 'another-story', excerpt: 'A regular post', content: 'Editorial copy.',
    author: admin._id, category: regularCategory._id, seeded: false,
  });
  await Like.create({ user: reader._id, post: seededPost._id });
  await Like.create({ user: reader._id, post: otherPost._id });
  await Comment.create({ post: seededPost._id, user: reader._id, body: 'A seeded-post comment.' });

  const stats = await removeSeedContent();
  expect(stats).toEqual({ postsRemoved: 48, likesRemoved: 1, commentsRemoved: 1, categoriesRemoved: 7, categoriesKept: 1, assetsRemoved: 0 });
  expect(await Post.countDocuments({ seeded: true })).toBe(0);
  expect(await Category.countDocuments({ seeded: true })).toBe(1);
  expect(await Category.exists({ _id: seededCategory._id })).toBeTruthy();
  expect(await Post.exists({ _id: regularPost._id })).toBeTruthy();
  expect(await Post.exists({ _id: otherPost._id })).toBeTruthy();
  expect(await Like.exists({ user: reader._id, post: otherPost._id })).toBeTruthy();
  expect(await Like.exists({ user: reader._id, post: seededPost._id })).toBeFalsy();
  expect(await Comment.countDocuments({ post: seededPost._id })).toBe(0);
});

test('seed stops before any writes when there is no active admin', async () => {
  await expect(seedContent()).rejects.toMatchObject({ code: 'NO_ADMIN', message: expect.stringContaining('seed:admin') });
  expect(await Category.countDocuments()).toBe(0);
  expect(await Post.countDocuments()).toBe(0);
});

test('seed and cleanup refuse a database other than bizagist before writing', async () => {
  await createAdmin();
  await expect(seedContent({ databaseName: 'other_database' })).rejects.toMatchObject({ code: 'WRONG_DATABASE' });
  await expect(removeSeedContent({ databaseName: 'other_database' })).rejects.toMatchObject({ code: 'WRONG_DATABASE' });
  expect(await Category.countDocuments()).toBe(0);
  expect(await Post.countDocuments()).toBe(0);
});

test('seed cleanup removes a Cloudinary asset attached to a seeded post after the transaction', async () => {
  const admin = await createAdmin();
  await seedContent();
  const seededPost = await Post.findOne({ seeded: true }).select('+coverImagePublicId');
  seededPost.coverImage = 'https://res.cloudinary.com/bizagist-test-cloud/image/upload/v123/bizagist/posts/seed-cover.png';
  seededPost.coverImageAlt = 'Editorial seed cover';
  await seededPost.save();
  const cloudinaryClient = { uploader: { destroy: jest.fn().mockResolvedValue({ result: 'ok' }) } };

  const result = await removeSeedContent({ cloudinaryClient });
  expect(result.assetsRemoved).toBe(1);
  expect(cloudinaryClient.uploader.destroy).toHaveBeenCalledWith('bizagist/posts/seed-cover', { resource_type: 'image', invalidate: true });
  expect(await User.exists({ _id: admin._id })).toBeTruthy();
});

test('seed cleanup keeps a Cloudinary asset still referenced by a non-seeded post', async () => {
  const admin = await createAdmin();
  await seedContent();
  const seededPost = await Post.findOne({ seeded: true }).select('+coverImagePublicId');
  const coverImage = 'https://res.cloudinary.com/bizagist-test-cloud/image/upload/v123/bizagist/posts/shared-seed-cover.png';
  seededPost.coverImage = coverImage;
  seededPost.coverImageAlt = 'Shared seed cover';
  await seededPost.save();
  const regularPost = await Post.create({
    title: 'Regular story sharing a seed cover',
    slug: 'regular-story-sharing-seed-cover',
    excerpt: 'A regular story summary',
    content: 'Regular editorial copy.',
    author: admin._id,
    category: seededPost.category,
    status: 'published',
    coverImage,
    coverImageAlt: 'Shared seed cover',
    seeded: false,
  });
  const cloudinaryClient = { uploader: { destroy: jest.fn().mockResolvedValue({ result: 'ok' }) } };

  const result = await removeSeedContent({ cloudinaryClient });

  expect(result.assetsRemoved).toBe(0);
  expect(cloudinaryClient.uploader.destroy).not.toHaveBeenCalled();
  expect(await Post.exists({ _id: regularPost._id })).toBeTruthy();
});
