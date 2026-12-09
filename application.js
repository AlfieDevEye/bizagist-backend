const compression = require('compression');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const express = require('express');
const helmet = require('helmet');
const mongoose = require('mongoose');
const morgan = require('morgan');
const { createAuthRouter } = require('./routes/auth.routes');
const { createCategoryRouter, createAdminCategoryRouter } = require('./routes/category.routes');
const { createPostRouter, createAdminPostRouter } = require('./routes/post.routes');
const { createPostCommentRouter, createCommentRouter } = require('./routes/comment.routes');
const { createAuthMiddleware, requireRole } = require('./middleware/auth.middleware');
const { createUploadRouter } = require('./routes/upload.routes');
const { requireCsrf } = require('./middleware/csrf.middleware');
const { getAllowedClientOrigins } = require('./utils/client-origins');

morgan.token('safe-path', (req) => req.path || '/');

function createApp({ clientOrigin, jwtSecret, isProduction = process.env.NODE_ENV === 'production', testRouter = null, rateLimitOptions, likeRateLimitOptions, commentRateLimitOptions, cloudinaryClient = null, cloudName = process.env.CLOUDINARY_CLOUD_NAME, databaseMiddleware = null }) {
  const app = express();
  const allowedClientOrigins = getAllowedClientOrigins(clientOrigin);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedClientOrigins.has(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    },
    credentials: true,
  }));
  app.use(requireCsrf({ allowedOrigins: allowedClientOrigins }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(compression());
  app.use(morgan(':method :safe-path :status :response-time ms'));

  app.get('/', (req, res) => res.json({ service: 'Bizagist API', health: '/api/v1/health' }));
  app.get('/favicon.ico', (req, res) => res.status(204).end());

  if (databaseMiddleware) app.use(databaseMiddleware);

  app.get('/api/v1/health', (req, res) => {
    const connected = mongoose.connection.readyState === 1;

    if (connected) {
      return res.status(200).json({ status: 'ok', database: 'connected' });
    }

    return res.status(503).json({ status: 'unavailable', database: 'disconnected' });
  });

  app.use('/api/v1/auth', createAuthRouter({ jwtSecret, isProduction, rateLimitOptions }));
  const auth = createAuthMiddleware({ jwtSecret, isProduction });
  app.use('/api/v1/categories', createCategoryRouter({ auth }));
  app.use('/api/v1/posts', createPostRouter({ auth, jwtSecret, isProduction, likeRateLimitOptions }));
  app.use('/api/v1/posts', createPostCommentRouter({ auth, commentRateLimitOptions }));
  app.use('/api/v1/comments', createCommentRouter({ auth }));
  app.use('/api/v1/admin/categories', auth.requireAuth, requireRole('admin'), createAdminCategoryRouter());
  app.use('/api/v1/admin/posts', auth.requireAuth, requireRole('admin'), createAdminPostRouter({ cloudinaryClient }));
  app.use('/api/v1/admin/uploads', auth.requireAuth, requireRole('admin'), createUploadRouter({ cloudinaryClient, cloudName }));

  if (testRouter) {
    app.use('/api/v1/test', testRouter);
  }

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found.',
        fields: null,
      },
    });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    const status = Number.isInteger(error.status) ? error.status : 500;
    const isBadJson = error.type === 'entity.parse.failed';
    const isTooLarge = error.type === 'entity.too.large';
    const isValidation = error.name === 'ValidationError' || error.name === 'CastError';
    const code = isBadJson
      ? 'INVALID_JSON'
      : isTooLarge
        ? 'PAYLOAD_TOO_LARGE'
      : isValidation
        ? 'VALIDATION_ERROR'
        : status >= 500
          ? 'INTERNAL_ERROR'
          : 'REQUEST_ERROR';
    const message = isBadJson
      ? 'Request body must contain valid JSON.'
      : isTooLarge
        ? 'Request body is too large.'
      : isValidation
        ? 'The submitted data is invalid.'
        : status >= 500
          ? 'An unexpected error occurred.'
          : 'The request could not be processed.';

    return res.status(isValidation ? 400 : status).json({
      error: { code, message, fields: null },
    });
  });

  return app;
}

module.exports = { createApp };
