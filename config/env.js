const path = require('node:path');
const dotenv = require('dotenv');

const REQUIRED_ENV_KEYS = [
  'MONGODB_URI',
  'JWT_SECRET',
  'PORT',
  'CLIENT_ORIGIN',
  'ADMIN_NAME',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
];

function validateEnvironment(env = process.env) {
  for (const key of REQUIRED_ENV_KEYS) {
    if (typeof env[key] !== 'string' || env[key].trim() === '') {
      const error = new Error(`Missing required environment variable: ${key}`);
      error.code = 'MISSING_ENV';
      throw error;
    }
  }

  return env;
}

function loadEnvironment() {
  const envPath = process.env.DOTENV_CONFIG_PATH || path.resolve(__dirname, '../.env');
  dotenv.config({ path: envPath, quiet: true });
  return validateEnvironment();
}

module.exports = { REQUIRED_ENV_KEYS, validateEnvironment, loadEnvironment };