const mongoose = require('mongoose');
const { createApp } = require('./app');
const { connectDatabase } = require('./config/database');
const { loadEnvironment } = require('./config/env');
const { configureCloudinary } = require('./config/cloudinary');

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

module.exports = { startServer };
