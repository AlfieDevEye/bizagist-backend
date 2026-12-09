const request = require('supertest');
const { createApp } = require('../application');

const app = createApp({ clientOrigin: 'http://localhost:5173' });

test('unknown routes return the standard not-found error shape', async () => {
  const response = await request(app)
    .get('/api/v1/not-a-route')
    .expect(404);

  expect(response.body).toEqual({
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found.',
      fields: null,
    },
  });
});
