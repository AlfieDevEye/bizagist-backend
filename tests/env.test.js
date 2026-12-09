const { REQUIRED_ENV_KEYS, validateEnvironment } = require('../config/env');

function validEnvironment() {
  return Object.fromEntries(REQUIRED_ENV_KEYS.map((key) => [key, `test-${key}`]));
}

test('names only the missing key when environment validation fails', () => {
  const env = validEnvironment();
  delete env.JWT_SECRET;

  expect(() => validateEnvironment(env)).toThrow('Missing required environment variable: JWT_SECRET');

  try {
    validateEnvironment(env);
  } catch (error) {
    expect(error.message).not.toContain('test-MONGODB_URI');
    expect(error.message).not.toContain('test-ADMIN_PASSWORD');
  }
});

test('rejects an empty required value', () => {
  const env = validEnvironment();
  env.PORT = '   ';

  expect(() => validateEnvironment(env)).toThrow('Missing required environment variable: PORT');
});

test.each(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'])(
  'names only the missing Cloudinary key %s',
  (key) => {
    const env = validEnvironment();
    delete env[key];
    expect(() => validateEnvironment(env)).toThrow(`Missing required environment variable: ${key}`);
  },
);
