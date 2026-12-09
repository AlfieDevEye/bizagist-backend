const express = require('express');
const mongoose = require('mongoose');
const { createPostController, createAdminPostController } = require('../controllers/content.controller');
const {
  postCreateSchema, postUpdateSchema, paginationSearchSchema, adminPaginationSchema,
  statusSchema, featuredSchema, validateBody, validateQuery,
} = require('../validators/request.validators');
const { sendError } = require('../utils/http-response');
const { createLikeController, createLikeRateLimiter } = require('../controllers/like.controller');

const idParam = (req, res, next) => /^[a-f\d]{24}$/i.test(req.params.id) && mongoose.isValidObjectId(req.params.id) ? next() : sendError(res, 400, 'INVALID_ID', 'The requested id is invalid.');

function createPostRouter({ auth, jwtSecret, isProduction, likeRateLimitOptions }) {
  const router = express.Router();
  const controller = createPostController({ jwtSecret, isProduction });
  const likes = createLikeController();
  const likeRateLimit = createLikeRateLimiter(likeRateLimitOptions);
  router.get('/', auth.optionalAuth, validateQuery(paginationSearchSchema), controller.list);
  router.get('/:slug', auth.optionalAuth, controller.detail);
  router.post('/:postId/likes', auth.requireAuth, likeRateLimit, idParamLike, likes.add);
  router.delete('/:postId/likes', auth.requireAuth, likeRateLimit, idParamLike, likes.remove);
  return router;
}

const idParamLike = (req, res, next) => /^[a-f\d]{24}$/i.test(req.params.postId) && mongoose.isValidObjectId(req.params.postId) ? next() : sendError(res, 400, 'INVALID_ID', 'The requested id is invalid.');

function createAdminPostRouter({ cloudinaryClient = null } = {}) {
  const router = express.Router();
  const controller = createAdminPostController({ cloudinaryClient });
  router.get('/', validateQuery(adminPaginationSchema), controller.list);
  router.get('/:id', idParam, controller.getById);
  router.post('/', validateBody(postCreateSchema), controller.create);
  router.patch('/:id', idParam, validateBody(postUpdateSchema), controller.update);
  router.patch('/:id/status', idParam, validateBody(statusSchema), controller.changeStatus);
  router.patch('/:id/featured', idParam, validateBody(featuredSchema), controller.changeFeatured);
  router.delete('/:id', idParam, controller.remove);
  return router;
}

module.exports = { createPostRouter, createAdminPostRouter };
