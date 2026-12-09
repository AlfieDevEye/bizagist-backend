const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const Like = require('../models/like.model');
const { createApp } = require('../application');
const { COOKIE_NAME } = require('../services/session.service');
const { inspectCounters } = require('../scripts/reconcileLikes');
require('./mongo.setup');

const SECRET = 'likes-test-secret-long-enough-123456';
const ORIGIN = 'http://localhost:5173';
const csrf = (agent) => agent.set('X-Bizagist-Request', '1').set('Origin', ORIGIN);
let app;
let admin;
let reader;
let other;
let category;
let adminCookie;
let readerCookie;
let otherCookie;

function cookieFor(user) {
  const token = jwt.sign({ sub: user._id.toString(), iat: Math.floor(Date.now() / 1000) }, SECRET, { expiresIn: 3600 });
  return `${COOKIE_NAME}=${token}`;
}

async function makePost(status = 'published') {
  return Post.create({
    title: 'Explaining the league table', slug: `league-table-${Math.random().toString(16).slice(2)}`,
    excerpt: 'How football tables work', content: 'A football table orders teams by their results.',
    author: admin._id, category: category._id, status,
  });
}

function like(postId, cookie = readerCookie) {
  return csrf(request(app).post(`/api/v1/posts/${postId}/likes`)).set('Cookie', cookie).send({});
}

beforeEach(async () => {
  app = createApp({ clientOrigin: ORIGIN, jwtSecret: SECRET, isProduction: false });
  [admin, reader, other] = await Promise.all([
    User.create({ name: 'Editor Isaac', email: 'likes-admin@example.com', password: 'test-hash', role: 'admin' }),
    User.create({ name: 'Reader Isaac', email: 'likes-reader@example.com', password: 'test-hash' }),
    User.create({ name: 'Other Reader', email: 'likes-other@example.com', password: 'test-hash' }),
  ]);
  adminCookie = cookieFor(admin);
  readerCookie = cookieFor(reader);
  otherCookie = cookieFor(other);
  category = await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
});

test('anonymous users are denied and CSRF is required', async () => {
  const post = await makePost();
  await csrf(request(app).post(`/api/v1/posts/${post._id}/likes`)).send({}).expect(401);
  await request(app).post(`/api/v1/posts/${post._id}/likes`).set('Cookie', readerCookie).set('Origin', ORIGIN).send({}).expect(403);
});

test('like and unlike are idempotent and keep the counter nonnegative', async () => {
  const post = await makePost();
  const first = await like(post._id).expect(200);
  expect(first.body).toEqual({ liked: true, likeCount: 1 });
  expect((await like(post._id).expect(200)).body).toEqual({ liked: true, likeCount: 1 });
  expect(await Like.countDocuments({ post: post._id })).toBe(1);
  const unlike = await csrf(request(app).delete(`/api/v1/posts/${post._id}/likes`)).set('Cookie', readerCookie).send({}).expect(200);
  expect(unlike.body).toEqual({ liked: false, likeCount: 0 });
  expect((await csrf(request(app).delete(`/api/v1/posts/${post._id}/likes`)).set('Cookie', readerCookie).send({}).expect(200)).body).toEqual({ liked: false, likeCount: 0 });
  expect((await Post.findById(post._id)).likeCount).toBe(0);
});

test('draft and missing posts return 404; malformed ids return 400', async () => {
  const draft = await makePost('draft');
  await like(draft._id).expect(404);
  await like('507f1f77bcf86cd799439011').expect(404);
  await like('not-an-object-id').expect(400);
});

test('admins are also allowed to like published posts', async () => {
  const post = await makePost();
  await like(post._id, adminCookie).expect(200).then((response) => {
    expect(response.body).toEqual({ liked: true, likeCount: 1 });
  });
});

test('different users can like and concurrent duplicate likes leave one row and one count', async () => {
  const post = await makePost();
  await Promise.all([like(post._id), like(post._id, otherCookie)]);
  expect(await Like.countDocuments({ post: post._id })).toBe(2);
  expect((await Post.findById(post._id)).likeCount).toBe(2);

  const concurrent = await makePost();
  const responses = await Promise.all([like(concurrent._id), like(concurrent._id)]);
  expect(responses.map((response) => response.status)).toEqual([200, 200]);
  expect(await Like.countDocuments({ post: concurrent._id })).toBe(1);
  expect((await Post.findById(concurrent._id)).likeCount).toBe(1);
});

test('public list, detail, and category feed show current counts and viewer-specific likedByMe', async () => {
  const post = await makePost();
  await like(post._id).expect(200);
  const list = await request(app).get('/api/v1/posts').set('Cookie', readerCookie).expect(200);
  expect(list.body.items.find((item) => item.id === String(post._id))).toMatchObject({ likeCount: 1, likedByMe: true });
  const detail = await request(app).get(`/api/v1/posts/${post.slug}`).set('Cookie', readerCookie).expect(200);
  expect(detail.body.post).toMatchObject({ likeCount: 1, likedByMe: true });
  const feed = await request(app).get('/api/v1/categories/football/posts').set('Cookie', readerCookie).expect(200);
  expect(feed.body.items[0]).toMatchObject({ likeCount: 1, likedByMe: true });
  for (const url of ['/api/v1/posts', `/api/v1/posts/${post.slug}`, '/api/v1/categories/football/posts']) {
    const response = await request(app).get(url).expect(200);
    const item = url.includes(post.slug) ? response.body.post : response.body.items[0];
    expect(item).toMatchObject({ likeCount: 1, likedByMe: false });
  }
  const otherResponse = await request(app).get(`/api/v1/posts/${post.slug}`).set('Cookie', otherCookie).expect(200);
  expect(otherResponse.body.post.likedByMe).toBe(false);
});

test('per-user rate limit returns 429 after the configured limit', async () => {
  app = createApp({ clientOrigin: ORIGIN, jwtSecret: SECRET, isProduction: false, likeRateLimitOptions: { windowMs: 60_000, limit: 2 } });
  const post = await makePost();
  await like(post._id).expect(200);
  await like(post._id).expect(200);
  const limited = await like(post._id).expect(429);
  expect(limited.body.error.code).toBe('LIKE_RATE_LIMITED');
});

test('reconcile reports mismatches without writes and fixes counters when requested', async () => {
  const post = await makePost();
  await like(post._id).expect(200);
  await Post.updateOne({ _id: post._id }, { $set: { likeCount: 7 } });
  const report = await inspectCounters({ databaseName: 'bizagist', fix: false });
  expect(report.mismatches).toEqual([expect.objectContaining({ slug: post.slug, difference: -6 })]);
  expect((await Post.findById(post._id)).likeCount).toBe(7);
  const fixed = await inspectCounters({ databaseName: 'bizagist', fix: true });
  expect(fixed.fixed).toBe(1);
  expect((await Post.findById(post._id)).likeCount).toBe(1);
  await expect(inspectCounters({ databaseName: 'development', fix: true })).rejects.toThrow('must be bizagist');
});

test('deleting a post still removes Likes after counter-backed likes', async () => {
  const post = await makePost();
  await like(post._id).expect(200);
  await csrf(request(app).delete(`/api/v1/admin/posts/${post._id}`)).set('Cookie', adminCookie).expect(204);
  expect(await Like.countDocuments({ post: post._id })).toBe(0);
  expect(await Post.exists({ _id: post._id })).toBeNull();
});
