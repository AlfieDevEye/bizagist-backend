const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const Like = require('../models/like.model');
const { createApp } = require('../application');
const { COOKIE_NAME } = require('../services/session.service');
require('./mongo.setup');

const SECRET = 'content-test-secret-long-enough-123456';
const ORIGIN = 'http://localhost:5173';
let app;
let admin;
let reader;
let category;
let adminCookie;
let readerCookie;
const csrf = (agent) => agent.set('X-Bizagist-Request', '1').set('Origin', ORIGIN);

async function user(role = 'reader') {
  const result = await User.create({ name: role === 'admin' ? 'Editor Isaac' : 'Reader Isaac', email: `${role}-${Math.random()}@example.com`, password: 'test-hash', role });
  return `${COOKIE_NAME}=${jwt.sign({ sub: result._id.toString(), iat: Math.floor(Date.now() / 1000) }, SECRET, { expiresIn: 3600 })}`;
}

async function makePost(overrides = {}) {
  return Post.create({ title: 'Super Eagles advance', slug: `super-eagles-${Math.random().toString(16).slice(2)}`, excerpt: 'Nigeria football report', content: 'Nigeria advances after a strong match.', author: admin._id, category: category._id, status: 'published', ...overrides });
}

beforeEach(async () => {
  app = createApp({ clientOrigin: ORIGIN, jwtSecret: SECRET, isProduction: false });
  admin = await User.create({ name: 'Editor Isaac', email: 'editor@example.com', password: 'test-hash', role: 'admin' });
  reader = await User.create({ name: 'Reader Isaac', email: 'reader-content@example.com', password: 'test-hash' });
  adminCookie = `${COOKIE_NAME}=${jwt.sign({ sub: admin._id.toString(), iat: Math.floor(Date.now() / 1000) }, SECRET, { expiresIn: 3600 })}`;
  readerCookie = `${COOKIE_NAME}=${jwt.sign({ sub: reader._id.toString(), iat: Math.floor(Date.now() / 1000) }, SECRET, { expiresIn: 3600 })}`;
  category = await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
});

test('public categories are grouped sport first and expose only safe fields', async () => {
  await Category.create({ name: 'Business', slug: 'business', group: 'general', seeded: true });
  const result = await request(app).get('/api/v1/categories').expect(200);
  expect(result.body.items.map((item) => item.group)).toEqual(['sport', 'general']);
  expect(result.body.items[0]).not.toHaveProperty('seeded');
});

test('in-memory database has Slice 4 navigation, tag, popularity, and one-featured indexes', async () => {
  const categoryIndexes = await mongoose.connection.db.collection('categories').indexes();
  const postIndexes = await mongoose.connection.db.collection('posts').indexes();
  expect(categoryIndexes.map((index) => index.name)).toContain('category_navigation');
  expect(postIndexes.map((index) => index.name)).toEqual(expect.arrayContaining([
    'post_status_tags_publishedAt', 'post_popularity', 'post_single_featured', 'post_text_search',
  ]));
  expect(postIndexes.find((index) => index.name === 'post_single_featured').partialFilterExpression).toEqual({ featured: true });
});

test('admin category creation generates collision-safe slugs for distinct names; deletion is blocked in use', async () => {
  const first = await csrf(request(app).post('/api/v1/admin/categories')).set('Cookie', adminCookie).send({ name: 'Super Eagles', group: 'sport' }).expect(201);
  const second = await csrf(request(app).post('/api/v1/admin/categories')).set('Cookie', adminCookie).send({ name: 'Super-Eagles', group: 'sport' }).expect(201);
  expect(first.body.category.slug).toBe('super-eagles');
  expect(second.body.category.slug).toBe('super-eagles-2');
  await makePost({ category: first.body.category.id });
  await csrf(request(app).delete(`/api/v1/admin/categories/${first.body.category.id}`)).set('Cookie', adminCookie).expect(409);
});

test('category names are unique without regard to case on create and rename', async () => {
  const create = await csrf(request(app).post('/api/v1/admin/categories')).set('Cookie', adminCookie).send({ name: 'fOoTbAlL', group: 'sport' }).expect(409);
  expect(create.body.error).toMatchObject({ code: 'CATEGORY_NAME_IN_USE', message: 'A category with this name already exists.' });

  const otherCategory = await Category.create({ name: 'Basketball', slug: 'basketball', group: 'sport' });
  const rename = await csrf(request(app).patch(`/api/v1/admin/categories/${otherCategory._id}`)).set('Cookie', adminCookie).send({ name: 'FOOTBALL' }).expect(409);
  expect(rename.body.error.code).toBe('CATEGORY_NAME_IN_USE');
});

test('admin creates and publishes posts; rejects unknown authority fields; drafts stay private', async () => {
  const invalid = await csrf(request(app).post('/api/v1/admin/posts')).set('Cookie', adminCookie).send({ title: 'Draft', excerpt: 'Summary', content: 'Words', category: String(category._id), author: String(reader._id) });
  expect(invalid.status).toBe(400);
  const created = await csrf(request(app).post('/api/v1/admin/posts')).set('Cookie', adminCookie).send({ title: 'Draft Story', excerpt: 'Summary', content: 'Words', category: String(category._id), tags: [' NPFL ', 'npfl'] }).expect(201);
  const id = created.body.post.id;
  expect(created.body.post.slug).toBe('draft-story');
  expect(created.body.post.status).toBe('draft');
  expect(created.body.post.tags).toEqual(['npfl']);
  expect(created.body.post.author).toEqual({ name: 'Editor Isaac' });
  await csrf(request(app).patch(`/api/v1/admin/posts/${created.body.post.id}`)).set('Cookie', adminCookie).send({ status: 'published' }).expect(400);
  await request(app).get('/api/v1/posts').expect(200).then((response) => expect(response.body.items).toHaveLength(0));
  await csrf(request(app).patch(`/api/v1/admin/posts/${id}/status`)).set('Cookie', adminCookie).send({ status: 'published' }).expect(200);
  await request(app).get('/api/v1/posts/draft-story').expect(200).then((response) => expect(response.body.post).not.toHaveProperty('author.email'));
});

test('only published posts can be featured and feature selection replaces the previous post', async () => {
  const first = await makePost({ slug: 'featured-one' });
  const second = await makePost({ slug: 'featured-two' });
  const draft = await makePost({ slug: 'featured-draft', status: 'draft' });
  await csrf(request(app).patch(`/api/v1/admin/posts/${draft._id}/featured`)).set('Cookie', adminCookie).send({ featured: true }).expect(409);
  await csrf(request(app).patch(`/api/v1/admin/posts/${first._id}/featured`)).set('Cookie', adminCookie).send({ featured: true }).expect(200);
  await csrf(request(app).patch(`/api/v1/admin/posts/${second._id}/featured`)).set('Cookie', adminCookie).send({ featured: true }).expect(200);
  expect(await Post.countDocuments({ featured: true })).toBe(1);
  expect((await Post.findById(first._id)).featured).toBe(false);
  await csrf(request(app).patch(`/api/v1/admin/posts/${second._id}/status`)).set('Cookie', adminCookie).send({ status: 'draft' }).expect(200);
  expect((await Post.findById(second._id)).featured).toBe(false);
});

test('public list supports safe text search, tag filters, popularity fallback, pagination bounds, and author projection', async () => {
  const post = await makePost({ tags: ['npfl', 'football'] });
  const like = await User.create({ name: 'Liker', email: 'liker@example.com', password: 'hash' });
  await Like.create({ user: like._id, post: post._id });
  await Post.updateOne({ _id: post._id }, { $set: { likeCount: 1 } });
  const result = await request(app).get('/api/v1/posts?tag=npfl&sort=popular').expect(200);
  expect(result.body.items[0]).toMatchObject({ slug: post.slug, likedByMe: false, author: { name: 'Editor Isaac' } });
  expect(result.body.items[0].author).not.toHaveProperty('email');
  await request(app).get('/api/v1/posts?q=Arsenal.*').expect(200).then((response) => expect(response.body.pagination.total).toBe(0));
  await request(app).get('/api/v1/posts?limit=51').expect(400);
  await request(app).get('/api/v1/posts?unexpected=yes').expect(400);
});

test('detail increments views once per cookie, never counts admins or bot agents; related are same-category published stories', async () => {
  const main = await makePost({ slug: 'detail-main', tags: ['npfl'] });
  const related = await makePost({ slug: 'detail-related', tags: ['npfl'] });
  await makePost({ slug: 'detail-draft', tags: ['npfl'], status: 'draft' });
  const first = await request(app).get(`/api/v1/posts/${main.slug}`).set('User-Agent', 'Mozilla/5.0').expect(200);
  const viewCookie = first.headers['set-cookie'].find((value) => value.startsWith('bizagist_viewed_posts=')).split(';')[0];
  await request(app).get(`/api/v1/posts/${main.slug}`).set('User-Agent', 'Mozilla/5.0').set('Cookie', viewCookie).expect(200);
  expect((await Post.findById(main._id)).viewCount).toBe(1);
  expect(first.body.related.map((item) => item.slug)).toContain(related.slug);
  expect(first.body.related.map((item) => item.slug)).not.toContain('detail-draft');
  await request(app).get(`/api/v1/posts/${related.slug}`).set('User-Agent', 'Googlebot').expect(200);
  expect((await Post.findById(related._id)).viewCount).toBe(0);
  await request(app).get(`/api/v1/posts/${related.slug}`).set('User-Agent', 'Mozilla/5.0').set('Cookie', adminCookie).expect(200);
  expect((await Post.findById(related._id)).viewCount).toBe(0);
});

test('admin routes reject readers, require CSRF, and delete associated likes with a post', async () => {
  const post = await makePost({ slug: 'delete-story' });
  await Like.create({ user: reader._id, post: post._id });
  await request(app).get('/api/v1/admin/posts').set('Cookie', readerCookie).expect(403);
  await request(app).delete(`/api/v1/admin/posts/${post._id}`).set('Cookie', adminCookie).expect(403);
  await csrf(request(app).delete(`/api/v1/admin/posts/${post._id}`)).set('Cookie', adminCookie).expect(204);
  expect(await Like.countDocuments({ post: post._id })).toBe(0);
});
