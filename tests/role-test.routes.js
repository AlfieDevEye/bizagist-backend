const express = require('express');
const { createAuthMiddleware, requireRole } = require('../middleware/auth.middleware');

function createRoleTestRouter({ jwtSecret }) {
  const router = express.Router();
  const auth = createAuthMiddleware({ jwtSecret });
  router.get('/admin-check', auth.requireAuth, requireRole('admin'), (req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  router.get('/optional-check', auth.optionalAuth, (req, res) => {
    res.status(200).json({ authenticated: Boolean(req.user) });
  });
  return router;
}

module.exports = { createRoleTestRouter };
