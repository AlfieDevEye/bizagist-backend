const mongoose = require('mongoose');
const User = require('../models/user.model');
const { loadEnvironment } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { hashPassword, passwordLengthError } = require('../services/password.service');

async function seedAdmin({ env, userModel = User, hash = hashPassword }) {
  for (const key of ['ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD']) {
    if (typeof env?.[key] !== 'string' || !env[key].trim()) {
      const error = new Error(`Missing required environment variable: ${key}`);
      error.code = 'MISSING_ENV';
      throw error;
    }
  }

  const passwordError = passwordLengthError(env.ADMIN_PASSWORD, 12);
  if (passwordError) {
    const error = new Error(`ADMIN_PASSWORD ${passwordError}`);
    error.code = 'INVALID_ADMIN_PASSWORD';
    throw error;
  }

  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  const existing = await userModel.findOne({ email });
  if (existing) {
    return { status: existing.role === 'admin' ? 'already-admin' : 'existing-reader' };
  }

  const password = await hash(env.ADMIN_PASSWORD);
  await userModel.create({
    name: env.ADMIN_NAME.trim(),
    email,
    password,
    role: 'admin',
  });
  return { status: 'created' };
}

async function runSeedAdmin() {
  try {
    const env = loadEnvironment();
    await connectDatabase(env.MONGODB_URI);
    if (mongoose.connection.name !== 'bizagist') {
      console.error('Admin seed stopped: the configured database must be bizagist.');
      process.exitCode = 1;
      return;
    }
    const result = await seedAdmin({ env });
    if (result.status === 'existing-reader') {
      console.error('Admin seed stopped: the account exists as a reader; no changes made.');
      process.exitCode = 1;
      return;
    }
    console.log(result.status === 'created' ? 'Admin account created.' : 'Admin account already exists; no changes made.');
  } catch (error) {
    if (error.code === 'MISSING_ENV') {
      console.error(error.message);
    } else if (error.code === 'INVALID_ADMIN_PASSWORD') {
      console.error('Admin seed stopped: ADMIN_PASSWORD must be at least 12 characters and no more than 72 UTF-8 bytes.');
    } else if (error.code !== 'DB_CONNECTION_FAILED') {
      console.error('Admin seed failed.');
    }
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) runSeedAdmin();

module.exports = { seedAdmin, runSeedAdmin };
