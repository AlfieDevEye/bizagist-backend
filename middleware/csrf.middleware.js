const { sendError } = require('../utils/http-response');

const MUTATION_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

function requireCsrf({ allowedOrigins }) {
  return (req, res, next) => {
    if (!MUTATION_METHODS.has(req.method)) return next();

    if (req.get('X-Bizagist-Request') !== '1') {
      return sendError(res, 403, 'CSRF_REJECTED', 'Request could not be verified.');
    }

    const origin = req.get('Origin');
    if (origin !== undefined && !allowedOrigins.has(origin)) {
      return sendError(res, 403, 'CSRF_REJECTED', 'Request could not be verified.');
    }

    return next();
  };
}

module.exports = { requireCsrf, MUTATION_METHODS };
