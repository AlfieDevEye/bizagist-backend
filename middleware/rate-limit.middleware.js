const crypto = require('node:crypto');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { sendError } = require('../utils/http-response');

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function makeLimiter({ windowMs = FIFTEEN_MINUTES, limit, skipSuccessfulRequests = false, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    keyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      return sendError(res, 429, 'RATE_LIMITED', 'Too many attempts. Please try again later.');
    },
  });
}

function accountIpKey(req) {
  const ip = ipKeyGenerator(req.ip || 'unknown');
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const accountHash = crypto.createHash('sha256').update(email).digest('hex');
  return `${ip}:${accountHash}`;
}

function createAuthRateLimiters({ windowMs = FIFTEEN_MINUTES, ipLimit = 20, accountLimit = 5, registerLimit = 5 } = {}) {
  return {
    ipLimiter: makeLimiter({ windowMs, limit: ipLimit }),
    loginAccountLimiter: makeLimiter({
      windowMs,
      limit: accountLimit,
      skipSuccessfulRequests: true,
      keyGenerator: accountIpKey,
    }),
    registerLimiter: makeLimiter({ windowMs, limit: registerLimit }),
  };
}

module.exports = { FIFTEEN_MINUTES, accountIpKey, createAuthRateLimiters };
