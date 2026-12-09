jest.mock('cloudinary', () => ({ v2: { config: jest.fn(), uploader: {}, api: {} } }));

const cloudinary = require('cloudinary').v2;
const { configureCloudinary } = require('../config/cloudinary');

test('Cloudinary client receives only configured credentials and secure delivery', () => {
  const env = {
    CLOUDINARY_CLOUD_NAME: 'test-cloud',
    CLOUDINARY_API_KEY: 'test-key',
    CLOUDINARY_API_SECRET: 'test-secret',
  };
  expect(configureCloudinary(env)).toBe(cloudinary);
  expect(cloudinary.config).toHaveBeenCalledWith({
    cloud_name: 'test-cloud', api_key: 'test-key', api_secret: 'test-secret', secure: true,
  });
});
