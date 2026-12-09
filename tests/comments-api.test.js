const request = require('supertest');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const Comment = require('../models/comment.model');
const { createApp } = require('../application');
const { COOKIE_NAME } = require('../services/session.service');
const { inspectCommentCounters } = require('../scripts/reconcileComments');
require('./mongo.setup');

const SECRET = 'comments-test-secret-long-enough-123456';
const ORIGIN = 'http://localhost:5173';
const csrf = (agent) => agent.set('X-Bizagist-Request', '1').set('Origin', ORIGIN);
let app;
let admin;
let author;
let reader;
let adminCookie;
let authorCookie;
let readerCookie;
let category;

function cookieFor(user) {
  const token = jwt.sign({ sub: user._id.toString(), iat: Math.floor(Date.now() / 1000) }, SECRET, { expiresIn: 3600 });
  return `${COOKIE_NAME}=${token}`;
}

async function makePost(status = 'published') {
  return Post.create({
    title: 'Explaining the league table',
    slug: `comments-story-${Math.random().toString(16).slice(2)}`,
    excerpt: 'How football tables work',
    content: 'A football table orders teams by their results.',
    author: admin._id,
    category: category._id,
    status,
  });
}

function create(postId, cookie = authorCookie, body = { body: 'A useful point.' }) {
  return csrf(request(app).post(`/api/v1/posts/${postId}/comments`)).set('Cookie', cookie).send(body);
}

beforeEach(async () => {
  app = createApp({ clientOrigin: ORIGIN, jwtSecret: SECRET, isProduction: false });
  [admin, author, reader] = await Promise.all([
    User.create({ name: 'Editor Isaac', email: 'comments-admin@example.com', password: 'test-hash', role: 'admin' }),
    User.create({ name: 'Comment Author', email: 'comments-author@example.com', password: 'test-hash' }),
    User.create({ name: 'Other Reader', email: 'comments-reader@example.com', password: 'test-hash' }),
  ]);
  adminCookie = cookieFor(admin);
  authorCookie = cookieFor(author);
  readerCookie = cookieFor(reader);
  category = await Category.create({ name: 'Football', slug: 'comments-football', group: 'sport' });
});

test('anonymous POST is unauthorized and an authenticated POST requires CSRF', async () => {
  const post = await makePost();
  await create(post._id, '').expect(401);
  await request(app).post(`/api/v1/posts/${post._id}/comments`)
    .set('Cookie', authorCookie)
    .set('Origin', ORIGIN)
    .send({ body: 'A comment.' })
    .expect(403);
});

test('creating a comment trims plain text and increments the count exactly once per create', async () => {
  const post = await makePost();
  const first = await create(post._id, authorCookie, { body: '  A useful point.  ' }).expect(201);
  expect(first.body).toMatchObject({
    comment: { body: 'A useful point.', author: { name: author.name }, canDelete: true },
    commentCount: 1,
  });
  expect(Object.keys(first.body.comment.author)).toEqual(['name']);
  expect(first.body.comment).not.toHaveProperty('user');
  const second = await create(post._id, authorCookie, { body: 'Another point.' }).expect(201);
  expect(second.body.commentCount).toBe(2);
  expect((await Post.findById(post._id)).commentCount).toBe(2);
});

test('empty, whitespace-only, overlong, and unknown-field bodies are rejected', async () => {
  const post = await makePost();
  await create(post._id, authorCookie, { body: '' }).expect(400);
  await create(post._id, authorCookie, { body: ' \t \n ' }).expect(400);
  await create(post._id, authorCookie, { body: 'x'.repeat(1001) }).expect(400);
  await create(post._id, authorCookie, { body: 'Valid.', role: 'admin' }).expect(400);
  expect((await Post.findById(post._id)).commentCount).toBe(0);
});

test('draft and missing posts return 404 while malformed post ids return 400', async () => {
  const draft = await makePost('draft');
  await create(draft._id).expect(404);
  await request(app).get(`/api/v1/posts/${draft._id}/comments`).expect(404);
  await create('507f1f77bcf86cd799439011').expect(404);
  await request(app).get('/api/v1/posts/507f1f77bcf86cd799439011/comments').expect(404);
  await create('not-an-object-id').expect(400);
  await request(app).get('/api/v1/posts/not-an-object-id/comments').expect(400);
});

test('lists are newest first and paginated with only public author names', async () => {
  const post = await makePost();
  await create(post._id, authorCookie, { body: 'First comment.' }).expect(201);
  await create(post._id, readerCookie, { body: 'Second comment.' }).expect(201);
  await create(post._id, readerCookie, { body: 'Third comment.' }).expect(201);

  const page = await request(app).get(`/api/v1/posts/${post._id}/comments?page=2&limit=1`).expect(200);
  expect(page.body.pagination).toEqual({ page: 2, limit: 1, total: 3, totalPages: 3 });
  expect(page.body.items[0].body).toBe('Second comment.');
  expect(page.body.items[0].author).toEqual({ name: 'Other Reader' });
  expect(Object.keys(page.body.items[0].author)).toEqual(['name']);
  expect(page.body.items[0]).not.toHaveProperty('user');
  expect(page.body.items[0].canDelete).toBe(false);
  const newest = await request(app).get(`/api/v1/posts/${post._id}/comments`).expect(200);
  expect(newest.body.items.map((item) => item.body)).toEqual(['Third comment.', 'Second comment.', 'First comment.']);
  expect(newest.body.pagination.limit).toBe(10);
  expect((await request(app).get(`/api/v1/posts/${post._id}/comments`).set('Cookie', authorCookie)).body.items[2].canDelete).toBe(true);
  expect((await request(app).get(`/api/v1/posts/${post._id}/comments`).set('Cookie', adminCookie)).body.items.every((item) => item.canDelete)).toBe(true);
  expect((await request(app).get(`/api/v1/posts/${post._id}/comments`)).body.items.every((item) => !item.canDelete)).toBe(true);
});

test('only comment authors and admins can delete; counters never become negative', async () => {
  const post = await makePost();
  const createdByAuthor = await create(post._id).expect(201);
  const createdByReader = await create(post._id, readerCookie).expect(201);
  const authorCommentId = createdByAuthor.body.comment.id;
  const readerCommentId = createdByReader.body.comment.id;

  await csrf(request(app).delete(`/api/v1/comments/${authorCommentId}`)).set('Cookie', readerCookie).expect(403);
  await csrf(request(app).delete(`/api/v1/comments/${authorCommentId}`)).set('Cookie', authorCookie).expect(200).expect(({ body }) => {
    expect(body.commentCount).toBe(1);
  });
  await csrf(request(app).delete(`/api/v1/comments/${readerCommentId}`)).set('Cookie', adminCookie).expect(200).expect(({ body }) => {
    expect(body.commentCount).toBe(0);
  });
  await csrf(request(app).delete(`/api/v1/comments/${readerCommentId}`)).set('Cookie', adminCookie).expect(404);
  expect((await Post.findById(post._id)).commentCount).toBe(0);
  expect((await Comment.countDocuments({ post: post._id }))).toBe(0);
});

test('a corrupted zero count cannot be decremented below zero or partially delete a comment', async () => {
  const post = await makePost();
  const comment = await Comment.create({ post: post._id, user: author._id, body: 'Stored comment.' });
  const response = await csrf(request(app).delete(`/api/v1/comments/${comment._id}`)).set('Cookie', authorCookie).expect(500);
  expect(response.body.error.code).toBe('INTERNAL_ERROR');
  expect((await Post.findById(post._id)).commentCount).toBe(0);
  expect(await Comment.exists({ _id: comment._id })).toBeTruthy();
});

test('deleting a post removes its comments in the same transaction', async () => {
  const post = await makePost();
  await create(post._id).expect(201);
  await csrf(request(app).delete(`/api/v1/admin/posts/${post._id}`)).set('Cookie', adminCookie).expect(204);
  expect(await Comment.countDocuments({ post: post._id })).toBe(0);
  expect(await Post.exists({ _id: post._id })).toBeNull();
});

test('the per-user comment rate limit returns the standard 429 error shape', async () => {
  const post = await makePost();
  for (let index = 0; index < 5; index += 1) await create(post._id, authorCookie, { body: `Comment ${index}.` }).expect(201);
  const limited = await create(post._id, authorCookie, { body: 'One too many.' }).expect(429);
  expect(limited.body.error).toMatchObject({ code: 'COMMENT_RATE_LIMITED' });
  expect((await Post.findById(post._id)).commentCount).toBe(5);
});

test('the per-user hourly limit is enforced independently of the minute limit', async () => {
  app = createApp({
    clientOrigin: ORIGIN,
    jwtSecret: SECRET,
    isProduction: false,
    commentRateLimitOptions: { perMinuteLimit: 100, perHourLimit: 2 },
  });
  const post = await makePost();
  await create(post._id, authorCookie, { body: 'First.' }).expect(201);
  await create(post._id, authorCookie, { body: 'Second.' }).expect(201);
  const limited = await create(post._id, authorCookie, { body: 'Third.' }).expect(429);
  expect(limited.body.error.code).toBe('COMMENT_RATE_LIMITED');
});

test('post list, detail, and category feed include commentCount', async () => {
  const post = await makePost();
  await create(post._id).expect(201);
  const responses = await Promise.all([
    request(app).get('/api/v1/posts'),
    request(app).get(`/api/v1/posts/${post.slug}`),
    request(app).get('/api/v1/categories/comments-football/posts'),
  ]);
  expect(responses[0].body.items[0].commentCount).toBe(1);
  expect(responses[1].body.post.commentCount).toBe(1);
  expect(responses[2].body.items[0].commentCount).toBe(1);
});

test('comment reconciliation reports corrupted counters and repairs them only with --fix', async () => {
  const post = await makePost();
  await create(post._id).expect(201);
  await Post.updateOne({ _id: post._id }, { $set: { commentCount: 7 } });

  const report = await inspectCommentCounters({ databaseName: 'bizagist', fix: false });
  expect(report.mismatches).toEqual([expect.objectContaining({ slug: post.slug, difference: -6 })]);
  expect((await Post.findById(post._id)).commentCount).toBe(7);
  const fixed = await inspectCommentCounters({ databaseName: 'bizagist', fix: true });
  expect(fixed.fixed).toBe(1);
  expect((await Post.findById(post._id)).commentCount).toBe(1);
  await expect(inspectCommentCounters({ databaseName: 'development', fix: true })).rejects.toThrow('must be bizagist');
});
