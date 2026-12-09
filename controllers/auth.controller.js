const User = require('../models/user.model');
const { hashPassword, comparePassword, compareDummyPassword, passwordLengthError } = require('../services/password.service');
const { COOKIE_NAME, signSession, cookieOptions, clearSessionCookie } = require('../services/session.service');
const { sendError, validationFields } = require('../utils/http-response');
const { registerSchema, loginSchema } = require('../validators/request.validators');

const INVALID_CREDENTIALS = 'Email or password is incorrect.';

function publicUser(user) {
  return { id: user._id.toString(), name: user.name, email: user.email, role: user.role };
}

async function validateBody(schema, body, { strict = true } = {}) {
  return schema.validate(body, { abortEarly: false, strict });
}

function createAuthController({ jwtSecret, isProduction = process.env.NODE_ENV === 'production' }) {
  async function register(req, res) {
    let values;
    try {
      values = await validateBody(registerSchema, req.body, { strict: false });
    } catch (error) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Please check the submitted fields.', validationFields(error));
    }

    const passwordError = passwordLengthError(values.password, 8);
    if (passwordError) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Please check the submitted fields.', [
        { field: 'password', message: passwordError },
      ]);
    }

    try {
      const password = await hashPassword(values.password);
      const user = await User.create({
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        password,
        role: 'reader',
      });
      const session = signSession(user, jwtSecret);
      res.cookie(COOKIE_NAME, session.token, cookieOptions(session.maxAgeSeconds, isProduction));
      return res.status(201).json({ user: publicUser(user) });
    } catch (error) {
      if (error.code === 11000) {
        return sendError(res, 409, 'EMAIL_IN_USE', 'An account with this email already exists.');
      }
      if (error.code === 'INVALID_PASSWORD') {
        return sendError(res, 400, 'VALIDATION_ERROR', 'Please check the submitted fields.', [
          { field: 'password', message: error.message },
        ]);
      }
      throw error;
    }
  }

  async function login(req, res) {
    let values;
    try {
      values = await validateBody(loginSchema, req.body);
    } catch (error) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Please check the submitted fields.', validationFields(error));
    }

    const email = values.email.trim().toLowerCase();
    const user = await User.findOne({ email }).select('+password');
    const passwordMatches = user
      ? await comparePassword(values.password, user.password)
      : await compareDummyPassword(values.password);

    if (!user || !user.isActive || !passwordMatches) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
    }

    const session = signSession(user, jwtSecret);
    res.cookie(COOKIE_NAME, session.token, cookieOptions(session.maxAgeSeconds, isProduction));
    return res.status(200).json({ user: publicUser(user) });
  }

  function logout(req, res) {
    clearSessionCookie(res, isProduction);
    return res.status(200).json({ message: 'Logged out.' });
  }

  function me(req, res) {
    return res.status(200).json({ user: publicUser(req.user) });
  }

  return { register, login, logout, me };
}

module.exports = { createAuthController, INVALID_CREDENTIALS };
