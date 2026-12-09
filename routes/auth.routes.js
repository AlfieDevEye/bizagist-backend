const express = require('express');
const { createAuthController } = require('../controllers/auth.controller');
const { createAuthMiddleware } = require('../middleware/auth.middleware');
const { createAuthRateLimiters } = require('../middleware/rate-limit.middleware');

function createAuthRouter({ jwtSecret, isProduction, rateLimitOptions }) {
  const router = express.Router();
  const controller = createAuthController({ jwtSecret, isProduction });
  const auth = createAuthMiddleware({ jwtSecret, isProduction });
  const limits = createAuthRateLimiters(rateLimitOptions);

  router.post('/register', limits.ipLimiter, limits.registerLimiter, controller.register);
  router.post('/login', limits.ipLimiter, limits.loginAccountLimiter, controller.login);
  router.post('/logout', limits.ipLimiter, controller.logout);
  router.get('/me', auth.requireAuth, controller.me);

  return router;
}

module.exports = { createAuthRouter };
