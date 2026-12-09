const express = require('express');
﻿const mongoose = require('mongoose');
const { createApp } = require('./application');
const { connectDatabase } = require('./config/database');
const { loadEnvironment } = require('./config/env');
const { configureCloudinary } = require('./config/cloudinary');
const { sendError } = require('./utils/http-response');

const VERCEL_ENV_KEYS = [
  'MONGODB_URI',
  'JWT_SECRET',
  'CLIENT_ORIGIN',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
];

function validateVercelEnvironment(environment) {
  for (const key of VERCEL_ENV_KEYS) {
    if (typeof environment[key] !== 'string' || environment[key].trim() === '') {
      const error = new Error(`Missing required environment variable: ${key}`);
      error.code = 'MISSING_ENV';
      throw error;
    }
  }
  return environment;
}

function createVercelApp({
  environment = process.env,
  databaseConnector = connectDatabase,
} = {}) {
  let env;
  let configurationError = null;
  try {
    env = validateVercelEnvironment(environment);
  } catch (error) {
    configurationError = error;
  }

  let connectionPromise = null;
  let configurationLogged = false;
  const databaseMiddleware = (req, res, next) => {
    if (configurationError) {
      if (req.path === '/api/v1/health') return next();
      if (!configurationLogged) {
        console.error(configurationError.message);
        configurationLogged = true;
      }
      return sendError(res, 503, 'SERVICE_UNAVAILABLE', 'The service is not configured.');
    }

    if (mongoose.connection.readyState === 1) return next();

    if (!connectionPromise) {
      connectionPromise = Promise.resolve()
        .then(() => databaseConnector(env.MONGODB_URI))
        .finally(() => { connectionPromise = null; });
    }

    return connectionPromise.then(() => next()).catch(() => {
      if (req.path === '/api/v1/health') return next();
      return sendError(res, 503, 'DATABASE_UNAVAILABLE', 'The service is temporarily unavailable.');
    });
  };

  let cloudinaryClient = null;
  if (env) cloudinaryClient = configureCloudinary(env);

  return createApp({
    clientOrigin: env?.CLIENT_ORIGIN,
    jwtSecret: env?.JWT_SECRET,
    isProduction: true,
    cloudinaryClient,
    cloudName: env?.CLOUDINARY_CLOUD_NAME,
    databaseMiddleware,
  });
}

function attachShutdownHandlers(server) {
  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.log(`${signal} received; shutting down.`);

    const timeout = setTimeout(() => {
      console.error('Graceful shutdown timed out.');
      process.exit(1);
    }, 10000);
    timeout.unref();

    server.close(async () => {
      try {
        await mongoose.disconnect();
        clearTimeout(timeout);
        process.exit(0);
      } catch (error) {
        console.error('Database shutdown failed.');
        process.exit(1);
      }
    });
  }

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

async function startServer() {
  const env = loadEnvironment();
  const cloudinaryClient = configureCloudinary(env);
  await connectDatabase(env.MONGODB_URI);

  const app = createApp({ clientOrigin: env.CLIENT_ORIGIN, jwtSecret: env.JWT_SECRET, cloudinaryClient, cloudName: env.CLOUDINARY_CLOUD_NAME });
  const server = app.listen(Number(env.PORT), () => {
    console.log(`Backend listening on port ${env.PORT}`);
  });

  attachShutdownHandlers(server);
  return server;
}

const app = createVercelApp();
if (require.main === module) {
  startServer().catch((error) => {
    if (error.code === 'MISSING_ENV') {
      console.error(error.message);
    } else if (error.code !== 'DB_CONNECTION_FAILED') {
      console.error('Backend startup failed.');
    }
    process.exit(1);
  });
}

module.exports = app;
module.exports.startServer = startServer;
module.exports.createVercelApp = createVercelApp;
