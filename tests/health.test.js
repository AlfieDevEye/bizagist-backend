jest.mock('mongoose', () => {
  const actualMongoose = jest.requireActual('mongoose');
  actualMongoose.connection.readyState = 0;
  return actualMongoose;
});

const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../application');

const app = createApp({ clientOrigin: 'http://localhost:5173' });

describe('GET /api/v1/health', () => {
  afterEach(() => {
    mongoose.connection.readyState = 0;
  });

  test('returns connected status when Mongoose is connected', async () => {
    mongoose.connection.readyState = 1;

    const response = await request(app)
      .get('/api/v1/health')
      .expect(200);

    expect(response.body).toEqual({ status: 'ok', database: 'connected' });
  });

  test('returns unavailable status when Mongoose is disconnected', async () => {
    mongoose.connection.readyState = 0;

    const response = await request(app)
      .get('/api/v1/health')
      .expect(503);

    expect(response.body).toEqual({ status: 'unavailable', database: 'disconnected' });
  });
});
