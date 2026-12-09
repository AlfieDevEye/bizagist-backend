const request = require('supertest');
const mongoose = require('mongoose');
const vercelApp = require('../index');
const { createVercelApp } = vercelApp;

test('the package entrypoint exports a callable Express application', async () => {
  expect(typeof vercelApp).toBe('function');
  await request(vercelApp).get('/').expect(200);
});

test('Vercel Express entrypoint serves its root and favicon without database access', async () => {
  const databaseConnector = jest.fn();
  const app = createVercelApp({ environment: {}, databaseConnector });

  await request(app).get('/').expect(200).expect({
    service: 'Bizagist API',
    health: '/api/v1/health',
  });
  await request(app).get('/favicon.ico').expect(204);
  expect(databaseConnector).not.toHaveBeenCalled();
});

test('Vercel entrypoint reports missing configuration as a safe service error, not a function crash', async () => {
  const databaseConnector = jest.fn();
  const app = createVercelApp({ environment: {}, databaseConnector });
  const response = await request(app).get('/api/v1/posts').expect(503);

  expect(response.body.error).toEqual({
    code: 'SERVICE_UNAVAILABLE',
    message: 'The service is not configured.',
    fields: null,
  });
  expect(response.body).not.toHaveProperty('stack');
  expect(databaseConnector).not.toHaveBeenCalled();
});

test('Vercel health endpoint remains available when MongoDB is disconnected', async () => {
  const app = createVercelApp({ environment: {}, databaseConnector: jest.fn() });
  const readyState = mongoose.connection.readyState;
  mongoose.connection.readyState = 0;
  try {
    await request(app).get('/api/v1/health').expect(503).expect({
      status: 'unavailable',
      database: 'disconnected',
    });
  } finally {
    mongoose.connection.readyState = readyState;
  }
});

test('Vercel health check triggers a lazy database connection on a cold start', async () => {
  const databaseConnector = jest.fn().mockResolvedValue(undefined);
  const environment = {
    MONGODB_URI: 'mongodb://localhost/bizagist',
    JWT_SECRET: 'test-secret',
    CLIENT_ORIGIN: 'http://localhost:5173',
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: 'test-key',
    CLOUDINARY_API_SECRET: 'test-secret',
  };
  const app = createVercelApp({ environment, databaseConnector });
  const readyState = mongoose.connection.readyState;
  mongoose.connection.readyState = 0;
  try {
    await request(app).get('/api/v1/health').expect(503);
    expect(databaseConnector).toHaveBeenCalledWith(environment.MONGODB_URI);
  } finally {
    mongoose.connection.readyState = readyState;
  }
});
