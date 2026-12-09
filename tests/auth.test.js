const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const User = require('../models/user.model');
const { createApp } = require('../application');
const { createRoleTestRouter } = require('./role-test.routes');
const { seedAdmin } = require('../scripts/seedAdmin');
const { hashPassword } = require('../services/password.service');
const { COOKIE_NAME, ADMIN_IDLE_SECONDS, ADMIN_MAX_SECONDS } = require('../services/session.service');
require('./mongo.setup');

const CLIENT_ORIGIN = 'http://localhost:5173';
const JWT_SECRET = 'test-only-secret-with-enough-entropy-123456';
const CSRF_HEADER = 'X-Bizagist-Request';

let app;

function createTestApp(rateLimitOptions, isProduction = false) {
  return createApp({
    clientOrigin: CLIENT_ORIGIN,
    jwtSecret: JWT_SECRET,
    isProduction,
    testRouter: createRoleTestRouter({ jwtSecret: JWT_SECRET }),
    rateLimitOptions,
  });
}

function postJson(path, body) {
  return request(app).post(`/api/v1/auth/${path}`)
    .set(CSRF_HEADER, '1')
    .set('Origin', CLIENT_ORIGIN)
    .send(body);
}

function cookieFrom(response) {
  return response.headers['set-cookie']?.find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))?.split(';')[0];
}

beforeEach(() => {
  app = createTestApp();
});

test('register creates a reader, sets an HttpOnly cookie, and rejects role input', async () => {
  const roleAttempt = await postJson('register', {
    name: 'Reader One', email: 'reader@example.com', password: 'Sun#rise42', role: 'admin',
  });
  expect(roleAttempt.status).toBe(400);

  const response = await postJson('register', {
    name: 'Reader One', email: 'reader@example.com', password: 'Sun#rise42',
  });
  expect(response.status).toBe(201);
  expect(response.body.user).toMatchObject({ name: 'Reader One', email: 'reader@example.com', role: 'reader' });
  expect(response.body.user).not.toHaveProperty('password');
  expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Lax/i);
  const stored = await User.findOne({ email: 'reader@example.com' }).select('+password');
  expect(stored.password).toMatch(/^\$2[aby]\$12\$/);
});

test('duplicate registration has a clean conflict response', async () => {
  await postJson('register', { name: 'Reader', email: 'dupe@example.com', password: 'Sun#rise42' }).expect(201);
  const response = await postJson('register', { name: 'Reader Two', email: 'DUPE@example.com', password: 'Sun#rise43' });
  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: { code: 'EMAIL_IN_USE', message: 'An account with this email already exists.', fields: null } });
});

test('wrong password and unknown email return identical generic errors', async () => {
  await User.create({ name: 'Reader', email: 'known@example.com', password: await hashPassword('password-one') });
  const wrongPassword = await postJson('login', { email: 'known@example.com', password: 'password-two' });
  const unknownEmail = await postJson('login', { email: 'missing@example.com', password: 'password-two' });
  expect(wrongPassword.status).toBe(401);
  expect(unknownEmail.status).toBe(401);
  expect(wrongPassword.body).toEqual(unknownEmail.body);
});

test('login still accepts an existing simple password and sets a seven-day HttpOnly reader cookie', async () => {
  await User.create({ name: 'Reader', email: 'login@example.com', password: await bcrypt.hash('old', 12) });
  const response = await postJson('login', { email: 'LOGIN@example.com', password: 'old' }).expect(200);
  const cookie = cookieFrom(response);
  expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  const token = cookie.slice(`${COOKIE_NAME}=`.length);
  const claims = jwt.verify(token, JWT_SECRET);
  expect(Object.keys(claims).sort()).toEqual(['exp', 'iat', 'sub']);
  expect(claims.exp - claims.iat).toBe(7 * 24 * 60 * 60);
});

test('production session cookies support cross-site authentication and clear with matching attributes', async () => {
  app = createTestApp(undefined, true);
  const login = await postJson('register', {
    name: 'Production Reader', email: 'production-cookie@example.com', password: 'Sun#rise42',
  }).expect(201);
  const sessionCookie = cookieFrom(login);
  expect(login.headers['set-cookie'][0]).toMatch(/SameSite=None/i);
  expect(login.headers['set-cookie'][0]).toMatch(/Secure/i);

  await request(app).get('/api/v1/auth/me').set('Cookie', sessionCookie).expect(200);

  const logout = await request(app).post('/api/v1/auth/logout')
    .set(CSRF_HEADER, '1')
    .set('Origin', CLIENT_ORIGIN)
    .set('Cookie', sessionCookie)
    .expect(200);
  expect(logout.headers['set-cookie'][0]).toMatch(/SameSite=None/i);
  expect(logout.headers['set-cookie'][0]).toMatch(/Secure/i);
});

test('/auth/me authenticates with a cookie and omits password', async () => {
  const login = await postJson('register', { name: 'Reader', email: 'me@example.com', password: 'Sun#rise42' });
  const response = await request(app).get('/api/v1/auth/me').set('Cookie', cookieFrom(login)).expect(200);
  expect(response.body.user).toMatchObject({ email: 'me@example.com', role: 'reader' });
  expect(response.body.user).not.toHaveProperty('password');
});

test.each(['missing', 'malformed', 'tampered', 'expired'])('%s tokens return the same 401 error', async (kind) => {
  const user = await User.create({ name: 'Reader', email: `token-${kind}@example.com`, password: await hashPassword('password-one') });
  const now = Math.floor(Date.now() / 1000);
  let cookie;
  if (kind === 'malformed') cookie = `${COOKIE_NAME}=not-a-token`;
  if (kind === 'tampered') {
    const valid = jwt.sign({ sub: user._id.toString() }, JWT_SECRET, { expiresIn: 60 });
    cookie = `${COOKIE_NAME}=${valid.slice(0, -1)}x`;
  }
  if (kind === 'expired') {
    const expired = jwt.sign({ sub: user._id.toString(), iat: now - 120, exp: now - 60 }, JWT_SECRET);
    cookie = `${COOKIE_NAME}=${expired}`;
  }

  const response = await request(app).get('/api/v1/auth/me').set('Cookie', cookie || '').expect(401);
  expect(response.body).toEqual({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.', fields: null } });
});

test('optionalAuth treats an invalid cookie as anonymous', async () => {
  await request(app).get('/api/v1/test/optional-check')
    .set('Cookie', `${COOKIE_NAME}=malformed`)
    .expect(200, { authenticated: false });
});

test('deactivated users are rejected', async () => {
  const user = await User.create({ name: 'Inactive', email: 'inactive@example.com', password: await hashPassword('password-one'), isActive: false });
  const token = jwt.sign({ sub: user._id.toString() }, JWT_SECRET, { expiresIn: 60 });
  await request(app).get('/api/v1/auth/me').set('Cookie', `${COOKIE_NAME}=${token}`).expect(401);
});

test('test-only role route denies readers and allows admins', async () => {
  const reader = await postJson('register', { name: 'Reader', email: 'role-reader@example.com', password: 'Sun#rise42' });
  await request(app).get('/api/v1/test/admin-check').set('Cookie', cookieFrom(reader)).expect(403);

  const admin = await User.create({ name: 'Admin', email: 'role-admin@example.com', password: await hashPassword('password-one'), role: 'admin' });
  const adminToken = jwt.sign({ sub: admin._id.toString() }, JWT_SECRET, { expiresIn: 60 });
  await request(app).get('/api/v1/test/admin-check').set('Cookie', `${COOKIE_NAME}=${adminToken}`).expect(200, { status: 'ok' });
});

test('mutations require the CSRF header and reject a wrong Origin', async () => {
  const noHeader = await request(app).post('/api/v1/auth/register')
    .set('Origin', CLIENT_ORIGIN)
    .send({ name: 'Reader', email: 'csrf@example.com', password: 'password-one' });
  expect(noHeader.status).toBe(403);
  expect(noHeader.body.error.code).toBe('CSRF_REJECTED');

  const wrongOrigin = await request(app).post('/api/v1/auth/register')
    .set(CSRF_HEADER, '1')
    .set('Origin', 'https://attacker.example')
    .send({ name: 'Reader', email: 'csrf@example.com', password: 'password-one' });
  expect(wrongOrigin.status).toBe(403);
  expect(wrongOrigin.body.error.code).toBe('CSRF_REJECTED');
});

test.each(['POST', 'PATCH', 'PUT', 'DELETE'])('%s requests require the CSRF header', async (method) => {
  const response = await request(app)[method.toLowerCase()]('/api/v1/test/csrf-check').expect(403);
  expect(response.body.error.code).toBe('CSRF_REJECTED');
});

test('logout clears the cookie', async () => {
  const login = await postJson('register', { name: 'Reader', email: 'logout@example.com', password: 'Sun#rise42' });
  const response = await request(app).post('/api/v1/auth/logout')
    .set(CSRF_HEADER, '1')
    .set('Origin', CLIENT_ORIGIN)
    .set('Cookie', cookieFrom(login))
    .expect(200);
  expect(response.headers['set-cookie'][0]).toMatch(new RegExp(`^${COOKIE_NAME}=;`));
  expect(response.headers['set-cookie'][0]).toMatch(/Expires=/i);
});

test('account+IP login limit returns the standard 429 response', async () => {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await postJson('login', { email: 'limited@example.com', password: 'wrong-password' }).expect(401);
  }
  const response = await postJson('login', { email: 'limited@example.com', password: 'wrong-password' });
  expect(response.status).toBe(429);
  expect(response.body.error.code).toBe('RATE_LIMITED');
});

test('IP login limit applies across different accounts', async () => {
  app = createTestApp({ ipLimit: 2 });
  await postJson('login', { email: 'first@example.com', password: 'wrong-password' }).expect(401);
  await postJson('login', { email: 'second@example.com', password: 'wrong-password' }).expect(401);
  const response = await postJson('login', { email: 'third@example.com', password: 'wrong-password' });
  expect(response.status).toBe(429);
  expect(response.body.error.code).toBe('RATE_LIMITED');
});

test('registration rejects a 16-character password', async () => {
  const response = await postJson('register', {
    name: 'Long Password', email: 'long@example.com', password: 'Abcdefghijk1234!',
  });
  expect(response.status).toBe(400);
  expect(response.body.error.fields).toEqual(expect.arrayContaining([
    expect.objectContaining({ field: 'password', message: expect.stringContaining('8 to 15 characters') }),
  ]));
});

test('admin session slides and never exceeds its hard maximum', async () => {
  const admin = await User.create({ name: 'Admin', email: 'sliding@example.com', password: await hashPassword('password-one'), role: 'admin' });
  const now = Math.floor(Date.now() / 1000);
  const originalIssuedAt = now - (11 * 60 * 60);
  const token = jwt.sign({ sub: admin._id.toString(), iat: originalIssuedAt, exp: now + 60 }, JWT_SECRET);
  const response = await request(app).get('/api/v1/auth/me').set('Cookie', `${COOKIE_NAME}=${token}`).expect(200);
  expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  const renewed = response.headers['set-cookie'][0].match(/bizagist_session=([^;]+)/)[1];
  const payload = jwt.decode(renewed);
  expect(payload.iat).toBe(originalIssuedAt);
  expect(payload.exp).toBeLessThanOrEqual(payload.iat + ADMIN_MAX_SECONDS);
  expect(payload.exp).toBe(payload.iat + ADMIN_MAX_SECONDS);
  expect(ADMIN_IDLE_SECONDS).toBe(2 * 60 * 60);
});

test('admin hard maximum rejects an older session even if token expiry is extended', async () => {
  const admin = await User.create({ name: 'Admin', email: 'expired-admin@example.com', password: await hashPassword('password-one'), role: 'admin' });
  const now = Math.floor(Date.now() / 1000);
  const token = jwt.sign({ sub: admin._id.toString(), iat: now - ADMIN_MAX_SECONDS, exp: now + 60 }, JWT_SECRET);
  await request(app).get('/api/v1/auth/me').set('Cookie', `${COOKIE_NAME}=${token}`).expect(401);
});

test('admin seed is idempotent and refuses to promote an existing reader', async () => {
  const adminEnv = { ADMIN_NAME: 'Seed Admin', ADMIN_EMAIL: 'seed@example.com', ADMIN_PASSWORD: 'long-admin-password' };
  await expect(seedAdmin({ env: adminEnv })).resolves.toEqual({ status: 'created' });
  await expect(seedAdmin({ env: adminEnv })).resolves.toEqual({ status: 'already-admin' });
  expect(await User.countDocuments({ email: adminEnv.ADMIN_EMAIL })).toBe(1);

  const reader = await User.create({ name: 'Existing Reader', email: 'reader-seed@example.com', password: await hashPassword('password-one') });
  const originalHash = reader.password;
  const readerEnv = { ...adminEnv, ADMIN_EMAIL: 'reader-seed@example.com' };
  await expect(seedAdmin({ env: readerEnv })).resolves.toEqual({ status: 'existing-reader' });
  const unchanged = await User.findById(reader._id).select('+password');
  expect(unchanged.role).toBe('reader');
  expect(unchanged.password).toBe(originalHash);
});

test('admin seed enforces its 12-character minimum and bcrypt byte maximum', async () => {
  const baseEnv = { ADMIN_NAME: 'Admin', ADMIN_EMAIL: 'seed-limits@example.com', ADMIN_PASSWORD: 'short' };
  await expect(seedAdmin({ env: baseEnv })).rejects.toMatchObject({ code: 'INVALID_ADMIN_PASSWORD' });
  await expect(seedAdmin({ env: { ...baseEnv, ADMIN_PASSWORD: 'a'.repeat(73) } })).rejects.toMatchObject({ code: 'INVALID_ADMIN_PASSWORD' });
});

test('registration normalizes valid profile fields and reports multiple invalid fields together', async () => {
  const accepted = await postJson('register', {
    name: '  Ada   Okafor ', email: ' ADA@EXAMPLE.COM ', password: 'Sun#rise42',
  }).expect(201);
  expect(accepted.body.user).toMatchObject({ name: 'Ada Okafor', email: 'ada@example.com' });

  const rejected = await postJson('register', { name: '1212', email: '1212@gmail', password: 'abcdefgh' });
  expect(rejected.status).toBe(400);
  const fields = rejected.body.error.fields;
  expect(new Set(fields.map(({ field }) => field))).toEqual(new Set(['name', 'email', 'password']));
  expect(fields.filter(({ field }) => field === 'password')).toHaveLength(1);
});
