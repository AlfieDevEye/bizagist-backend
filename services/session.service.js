const jwt = require('jsonwebtoken');

const COOKIE_NAME = 'bizagist_session';
const READER_TOKEN_SECONDS = 7 * 24 * 60 * 60;
const ADMIN_IDLE_SECONDS = 2 * 60 * 60;
const ADMIN_MAX_SECONDS = 12 * 60 * 60;

function cookieOptions(maxAgeSeconds, isProduction = process.env.NODE_ENV === 'production') {
  return {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  };
}

function signSession(user, secret, now = Math.floor(Date.now() / 1000)) {
  const sub = user._id.toString();
  if (user.role === 'admin') {
    return {
      token: jwt.sign({ sub, iat: now, exp: now + ADMIN_IDLE_SECONDS }, secret, { algorithm: 'HS256' }),
      maxAgeSeconds: ADMIN_IDLE_SECONDS,
    };
  }
  return {
    token: jwt.sign({ sub, iat: now }, secret, { algorithm: 'HS256', expiresIn: READER_TOKEN_SECONDS }),
    maxAgeSeconds: READER_TOKEN_SECONDS,
  };
}

function verifySession(token, secret, now = Math.floor(Date.now() / 1000)) {
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'], clockTimestamp: now });
  if (!payload || typeof payload.sub !== 'string' || !/^[a-f\d]{24}$/i.test(payload.sub)) {
    throw new Error('Invalid session token.');
  }
  if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.exp)) {
    throw new Error('Invalid session token.');
  }
  return payload;
}

function refreshAdminSession(payload, user, secret, now = Math.floor(Date.now() / 1000)) {
  const hardExpiry = payload.iat + ADMIN_MAX_SECONDS;
  if (now >= hardExpiry) return null;
  const expiresAt = Math.min(now + ADMIN_IDLE_SECONDS, hardExpiry);
  return {
    token: jwt.sign({ sub: user._id.toString(), iat: payload.iat, exp: expiresAt }, secret, { algorithm: 'HS256' }),
    maxAgeSeconds: expiresAt - now,
  };
}

function clearSessionCookie(res, isProduction = process.env.NODE_ENV === 'production') {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    path: '/',
  });
}

module.exports = {
  COOKIE_NAME,
  READER_TOKEN_SECONDS,
  ADMIN_IDLE_SECONDS,
  ADMIN_MAX_SECONDS,
  cookieOptions,
  signSession,
  verifySession,
  refreshAdminSession,
  clearSessionCookie,
};
