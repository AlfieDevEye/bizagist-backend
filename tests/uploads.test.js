process.env.CLOUDINARY_CLOUD_NAME = 'bizagist-test-cloud';

const { Writable } = require('node:stream');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const Post = require('../models/post.model');
const { createApp } = require('../application');
const { COOKIE_NAME } = require('../services/session.service');
const { parseBizagistCloudinaryUrl } = require('../utils/cloudinary-url');
const { detectImageType } = require('../utils/image-signature');
const { findOrphanedUploads } = require('../scripts/reportUploadOrphans');
require('./mongo.setup');

const CLOUD_NAME = 'bizagist-test-cloud';
const SECRET = 'upload-test-secret-with-enough-entropy-123456';
const ORIGIN = 'http://localhost:5173';
const IMAGE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const urlFor = (publicId) => `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/v1234567890/${publicId}.png`;
let app;
let admin;
let reader;
let category;
let adminCookie;
let readerCookie;
let cloudinaryClient;

function createMockCloudinary({ result, error = null } = {}) {
  const uploader = {
    upload_stream: jest.fn((options, callback) => new Writable({
      write(chunk, encoding, done) { done(); },
      final(done) { callback(error, result); done(); },
    })),
    destroy: jest.fn().mockResolvedValue({ result: 'ok' }),
  };
  return { uploader, api: { resources: jest.fn() } };
}

function withCsrf(agent) {
  return agent.set('X-Bizagist-Request', '1').set('Origin', ORIGIN);
}

function upload(buffer = IMAGE, filename = 'cover.png', mimeType = 'image/png', cookie = adminCookie) {
  return withCsrf(request(app).post('/api/v1/admin/uploads/images'))
    .set('Cookie', cookie)
    .attach('image', buffer, { filename, contentType: mimeType });
}

async function createPost(overrides = {}) {
  return Post.create({
    title: `Upload story ${Math.random()}`,
    slug: `upload-story-${Math.random().toString(16).slice(2)}`,
    excerpt: 'Upload test summary', content: 'Upload test Markdown.',
    author: admin._id, category: category._id, status: 'published', ...overrides,
  });
}

beforeEach(async () => {
  cloudinaryClient = createMockCloudinary({
    result: { secure_url: urlFor('bizagist/posts/uploaded-image'), public_id: 'bizagist/posts/uploaded-image', width: 1600, height: 900 },
  });
  app = createApp({ clientOrigin: ORIGIN, jwtSecret: SECRET, isProduction: false, cloudName: CLOUD_NAME, cloudinaryClient });
  admin = await User.create({ name: 'Upload Admin', email: 'upload-admin@example.com', password: 'hash', role: 'admin' });
  reader = await User.create({ name: 'Upload Reader', email: 'upload-reader@example.com', password: 'hash' });
  const now = Math.floor(Date.now() / 1000);
  adminCookie = `${COOKIE_NAME}=${jwt.sign({ sub: admin._id.toString(), iat: now }, SECRET, { expiresIn: 3600 })}`;
  readerCookie = `${COOKIE_NAME}=${jwt.sign({ sub: reader._id.toString(), iat: now }, SECRET, { expiresIn: 3600 })}`;
  category = await Category.create({ name: 'Football', slug: 'football', group: 'sport' });
});

test('image type and Cloudinary URL helpers inspect content and enforce cloud, folder, and protocol', () => {
  expect(detectImageType(IMAGE)).toEqual({ extension: 'png', mimeType: 'image/png' });
  expect(detectImageType(Buffer.from('not a real image'))).toBeNull();
  expect(parseBizagistCloudinaryUrl(urlFor('bizagist/posts/image'), CLOUD_NAME)).toEqual({ publicId: 'bizagist/posts/image', cloudName: CLOUD_NAME });
  expect(parseBizagistCloudinaryUrl(urlFor('other/posts/image'), CLOUD_NAME)).toBeNull();
  expect(parseBizagistCloudinaryUrl(urlFor('bizagist/other/image'), CLOUD_NAME)).toBeNull();
  expect(parseBizagistCloudinaryUrl(urlFor('bizagist/posts/image').replace('https:', 'http:'), CLOUD_NAME)).toBeNull();
});

test('uploads require an admin and CSRF; anonymous gets 401 and reader gets 403', async () => {
  const anonymous = await upload(IMAGE, 'cover.png', 'image/png', '');
  expect(anonymous.status).toBe(401);
  expect(anonymous.body.error.code).toBe('UNAUTHORIZED');
  const readerResponse = await upload(IMAGE, 'cover.png', 'image/png', readerCookie);
  expect(readerResponse.status).toBe(403);
  expect(readerResponse.body.error.code).toBe('FORBIDDEN');
  const csrfRejected = await request(app).post('/api/v1/admin/uploads/images').set('Cookie', adminCookie).attach('image', IMAGE, 'cover.png');
  expect(csrfRejected.status).toBe(403);
  expect(csrfRejected.body.error.code).toBe('CSRF_REJECTED');
  expect(cloudinaryClient.uploader.upload_stream).not.toHaveBeenCalled();
});

test('admin upload succeeds with the response contract and fixed Cloudinary folder', async () => {
  const response = await upload().expect(201);
  expect(response.body).toEqual({ url: urlFor('bizagist/posts/uploaded-image'), publicId: 'bizagist/posts/uploaded-image', width: 1600, height: 900 });
  expect(cloudinaryClient.uploader.upload_stream).toHaveBeenCalledWith(expect.objectContaining({
    resource_type: 'image', asset_folder: 'bizagist/posts', public_id: expect.stringMatching(/^bizagist\/posts\//),
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  }), expect.any(Function));
});

test('upload limit is 20 requests per admin per hour', async () => {
  for (let attempt = 0; attempt < 20; attempt += 1) await upload().expect(201);
  const limited = await upload().expect(429);
  expect(limited.body.error.code).toBe('UPLOAD_RATE_LIMITED');
});

test('no file, spoofed JPG content, unsupported bytes, and oversize files return standard errors', async () => {
  const noFile = await withCsrf(request(app).post('/api/v1/admin/uploads/images')).set('Cookie', adminCookie).expect(400);
  expect(noFile.body.error.code).toBe('UPLOAD_NO_FILE');

  const spoofed = await upload(Buffer.from('this is plain text'), 'renamed.jpg', 'image/jpeg').expect(415);
  expect(spoofed.body.error.code).toBe('UPLOAD_UNSUPPORTED_TYPE');
  expect(cloudinaryClient.uploader.upload_stream).not.toHaveBeenCalled();

  const tooLarge = await upload(Buffer.alloc(2 * 1024 * 1024 + 1), 'large.png', 'image/png').expect(413);
  expect(tooLarge.body).toEqual({ error: { code: 'UPLOAD_TOO_LARGE', message: 'Image must be 2 MB or smaller.', fields: null } });
});

test('Multer errors use the standard error shape and reject extra fields or files', async () => {
  const extraField = await withCsrf(request(app).post('/api/v1/admin/uploads/images'))
    .set('Cookie', adminCookie).field('caption', 'not accepted').attach('image', IMAGE, 'cover.png').expect(400);
  expect(extraField.body.error.code).toBe('UPLOAD_INVALID_MULTIPART');

  const extraFile = await withCsrf(request(app).post('/api/v1/admin/uploads/images'))
    .set('Cookie', adminCookie).attach('image', IMAGE, 'one.png').attach('image', IMAGE, 'two.png').expect(400);
  expect(extraFile.body.error.code).toMatch(/^UPLOAD_/);
  expect(extraFile.body.error.fields).toBeNull();
});

test('Cloudinary failures return a generic 502 without exposing provider details', async () => {
  cloudinaryClient = createMockCloudinary({ error: new Error('private provider detail') });
  app = createApp({ clientOrigin: ORIGIN, jwtSecret: SECRET, cloudName: CLOUD_NAME, cloudinaryClient });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const response = await upload().expect(502);
    expect(response.body).toEqual({ error: { code: 'UPLOAD_FAILED', message: 'Image upload failed. Check the upload configuration and try again.', fields: null } });
    expect(JSON.stringify(response.body)).not.toContain('private provider detail');
    expect(log).toHaveBeenCalledWith('Cloudinary image upload failed.');
  } finally { log.mockRestore(); }
});

test('post create accepts only this Cloudinary folder and derives a private publicId', async () => {
  const valid = await withCsrf(request(app).post('/api/v1/admin/posts')).set('Cookie', adminCookie).send({
    title: 'Cloud cover story', excerpt: 'A summary', content: 'Markdown', category: String(category._id),
    coverImage: urlFor('bizagist/posts/cover'), coverImageAlt: 'A football on the pitch',
  }).expect(201);
  const stored = await Post.findById(valid.body.post.id).select('+coverImagePublicId');
  expect(stored.coverImagePublicId).toBe('bizagist/posts/cover');
  expect(valid.body.post).not.toHaveProperty('coverImagePublicId');

  for (const coverImage of [
    'https://images.example.com/bizagist/posts/image.png',
    'https://res.cloudinary.com/another-cloud/image/upload/v123/bizagist/posts/image.png',
    urlFor('bizagist/elsewhere/image'),
  ]) {
    const response = await withCsrf(request(app).post('/api/v1/admin/posts')).set('Cookie', adminCookie).send({
      title: 'Rejected cover', excerpt: 'Summary', content: 'Markdown', category: String(category._id), coverImage, coverImageAlt: 'Cover',
    });
    expect(response.status).toBe(400);
  }

  const noAlt = await withCsrf(request(app).post('/api/v1/admin/posts')).set('Cookie', adminCookie).send({
    title: 'Missing alt', excerpt: 'Summary', content: 'Markdown', category: String(category._id), coverImage: urlFor('bizagist/posts/no-alt'),
  }).expect(400);
  expect(noAlt.body.error.code).toBe('VALIDATION_ERROR');
  const forgedId = await withCsrf(request(app).post('/api/v1/admin/posts')).set('Cookie', adminCookie).send({
    title: 'Forged id', excerpt: 'Summary', content: 'Markdown', category: String(category._id),
    coverImage: urlFor('bizagist/posts/forged'), coverImageAlt: 'Cover', coverImagePublicId: 'attacker/asset',
  }).expect(400);
  expect(forgedId.body.error.code).toBe('VALIDATION_ERROR');
});

test('existing external cover URLs remain readable and unchanged on unrelated edits', async () => {
  const post = await createPost({ slug: 'legacy-external-cover' });
  const legacyUrl = 'https://images.example.com/old-cover.jpg';
  await Post.collection.updateOne({ _id: post._id }, { $set: { coverImage: legacyUrl, coverImageAlt: 'Legacy cover' } });
  const response = await withCsrf(request(app).patch(`/api/v1/admin/posts/${post._id}`)).set('Cookie', adminCookie).send({ excerpt: 'Updated summary' }).expect(200);
  expect(response.body.post.coverImage).toBe(legacyUrl);
  expect(response.body.post.coverImageAlt).toBe('Legacy cover');
});

test('cover replacement and removal delete old unshared assets only after the database update', async () => {
  const post = await createPost({ coverImage: urlFor('bizagist/posts/old'), coverImageAlt: 'Old cover' });
  const response = await withCsrf(request(app).patch(`/api/v1/admin/posts/${post._id}`)).set('Cookie', adminCookie).send({
    coverImage: urlFor('bizagist/posts/new'), coverImageAlt: 'New cover',
  }).expect(200);
  expect(response.body.post.coverImage).toBe(urlFor('bizagist/posts/new'));
  expect(cloudinaryClient.uploader.destroy).toHaveBeenCalledWith('bizagist/posts/old', { resource_type: 'image', invalidate: true });

  cloudinaryClient.uploader.destroy.mockClear();
  await withCsrf(request(app).patch(`/api/v1/admin/posts/${post._id}`)).set('Cookie', adminCookie).send({ coverImage: null, coverImageAlt: null }).expect(200);
  expect(cloudinaryClient.uploader.destroy).toHaveBeenCalledWith('bizagist/posts/new', { resource_type: 'image', invalidate: true });
  expect((await Post.findById(post._id).select('+coverImagePublicId')).coverImagePublicId).toBeUndefined();
});

test('shared assets are retained, post deletion removes an unshared asset, and deletion failure does not fail the request', async () => {
  const first = await createPost({ slug: 'shared-first', coverImage: urlFor('bizagist/posts/shared'), coverImageAlt: 'Shared image' });
  await createPost({ slug: 'shared-second', coverImage: urlFor('bizagist/posts/shared'), coverImageAlt: 'Shared image' });
  await withCsrf(request(app).patch(`/api/v1/admin/posts/${first._id}`)).set('Cookie', adminCookie).send({ coverImage: null, coverImageAlt: null }).expect(200);
  expect(cloudinaryClient.uploader.destroy).not.toHaveBeenCalled();

  const post = await createPost({ slug: 'delete-image-post', coverImage: urlFor('bizagist/posts/delete-me'), coverImageAlt: 'Delete image' });
  cloudinaryClient.uploader.destroy.mockResolvedValueOnce({ result: 'ok' });
  await withCsrf(request(app).delete(`/api/v1/admin/posts/${post._id}`)).set('Cookie', adminCookie).expect(204);
  expect(cloudinaryClient.uploader.destroy).toHaveBeenCalledWith('bizagist/posts/delete-me', { resource_type: 'image', invalidate: true });

  const failurePost = await createPost({ slug: 'delete-failure-post', coverImage: urlFor('bizagist/posts/provider-failure'), coverImageAlt: 'Failure image' });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  cloudinaryClient.uploader.destroy.mockRejectedValueOnce(Object.assign(new Error('provider secret'), { code: 'ECONNRESET' }));
  try {
    await withCsrf(request(app).patch(`/api/v1/admin/posts/${failurePost._id}`)).set('Cookie', adminCookie).send({ coverImage: null, coverImageAlt: null }).expect(200);
    expect(log).toHaveBeenCalledWith('Cloudinary cleanup failed: ECONNRESET');
  } finally { log.mockRestore(); }
});

test('public post detail never exposes the stored Cloudinary publicId', async () => {
  const post = await createPost({ slug: 'public-cover-story', coverImage: urlFor('bizagist/posts/private-id'), coverImageAlt: 'Pitch view' });
  const response = await request(app).get(`/api/v1/posts/${post.slug}`).expect(200);
  expect(response.body.post.coverImage).toBe(urlFor('bizagist/posts/private-id'));
  expect(response.body.post).not.toHaveProperty('coverImagePublicId');
});

test('orphan report paginates Cloudinary assets and only reports unreferenced publicIds', async () => {
  cloudinaryClient.api.resources
    .mockResolvedValueOnce({
      resources: [{ public_id: 'bizagist/posts/used' }, { public_id: 'bizagist/posts/orphan-one' }],
      next_cursor: 'page-two',
    })
    .mockResolvedValueOnce({ resources: [{ public_id: 'bizagist/posts/orphan-two' }] });
  const postModel = { exists: jest.fn(({ coverImagePublicId }) => Promise.resolve(coverImagePublicId === 'bizagist/posts/used')) };

  const orphans = await findOrphanedUploads({ cloudinaryClient, postModel });
  expect(orphans).toEqual(['bizagist/posts/orphan-one', 'bizagist/posts/orphan-two']);
  expect(cloudinaryClient.api.resources).toHaveBeenNthCalledWith(1, expect.objectContaining({ prefix: 'bizagist/posts/', max_results: 500 }));
  expect(cloudinaryClient.api.resources).toHaveBeenNthCalledWith(2, expect.objectContaining({ next_cursor: 'page-two' }));
  expect(cloudinaryClient.uploader.destroy).not.toHaveBeenCalled();
});
