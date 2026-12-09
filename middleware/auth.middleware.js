const mongoose = require('mongoose');
const User = require('../models/user.model');
const {
  COOKIE_NAME,
  ADMIN_MAX_SECONDS,
  verifySession,
  refreshAdminSession,
  cookieOptions,
} = require('../services/session.service');
const { sendError } = require('../utils/http-response');

function createAuthMiddleware({ jwtSecret, isProduction = process.env.NODE_ENV === 'production' }) {
  async function loadSession(req, res, { required }) {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token || !jwtSecret) {
      if (required) sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
      return null;
    }

    let payload;
    try {
      payload = verifySession(token, jwtSecret);
    } catch {
      if (required) sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
      return null;
    }

    const user = await User.findOne({ _id: payload.sub, isActive: true });
    if (!user) {
      if (required) sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
      return null;
    }

    if (user.role === 'admin') {
      const now = Math.floor(Date.now() / 1000);
      if (now - payload.iat >= ADMIN_MAX_SECONDS) {
        if (required) sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
        return null;
      }
      const refreshed = refreshAdminSession(payload, user, jwtSecret, now);
      if (!refreshed) {
        if (required) sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
        return null;
      }
      res.cookie(COOKIE_NAME, refreshed.token, cookieOptions(refreshed.maxAgeSeconds, isProduction));
    }

    req.user = user;
    return user;
  }

  return {
    requireAuth: async (req, res, next) => {
      try {
        const user = await loadSession(req, res, { required: true });
        if (user) return next();
        return undefined;
      } catch (error) {
        return next(error);
      }
    },
    optionalAuth: async (req, res, next) => {
      try {
        await loadSession(req, res, { required: false });
        return next();
      } catch (error) {
        return next(error);
      }
    },
  };
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return sendError(res, 401, 'UNAUTHORIZED', 'Authentication required.');
    if (req.user.role !== role) return sendError(res, 403, 'FORBIDDEN', 'You are not allowed to perform this action.');
    return next();
  };
}

module.exports = { createAuthMiddleware, requireRole };
