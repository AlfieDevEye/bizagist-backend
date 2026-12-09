const express = require('express');
const request = require('supertest');
const { createApp } = require('../application');
const { PRODUCTION_FRONTEND_ORIGIN } = require('../utils/client-origins');

const LOCAL_ORIGIN = 'http://localhost:5173';
const ATTACKER_ORIGIN = 'https://attacker.example';

function createTestApp() {
  const testRouter = express.Router();
  testRouter.post('/csrf-probe', (req, res) => res.status(204).end());
  return createApp({
    clientOrigin: LOCAL_ORIGIN,
    jwtSecret: 'cors-test-secret',
    testRouter,
  });
}

test('CORS allows the deployed Frontend origin alongside the configured local origin', async () => {
  const app = createTestApp();

  await request(app)
    .get('/')
    .set('Origin', PRODUCTION_FRONTEND_ORIGIN)
    .expect(200)
    .expect('Access-Control-Allow-Origin', PRODUCTION_FRONTEND_ORIGIN);
  await request(app)
    .get('/')
    .set('Origin', LOCAL_ORIGIN)
    .expect(200)
    .expect('Access-Control-Allow-Origin', LOCAL_ORIGIN);
});

test('CORS does not allow unconfigured origins', async () => {
  const response = await request(createTestApp())
    .get('/')
    .set('Origin', ATTACKER_ORIGIN)
    .expect(200);

  expect(response.headers).not.toHaveProperty('access-control-allow-origin');
});

test('CSRF accepts mutations from the deployed Frontend but rejects other origins', async () => {
  const app = createTestApp();
  const csrf = (origin) => request(app)
    .post('/api/v1/test/csrf-probe')
    .set('Origin', origin)
    .set('X-Bizagist-Request', '1');

  await csrf(PRODUCTION_FRONTEND_ORIGIN).expect(204);
  const rejected = await csrf(ATTACKER_ORIGIN).expect(403);
  expect(rejected.body.error.code).toBe('CSRF_REJECTED');
});
