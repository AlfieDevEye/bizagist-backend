const express = require('express');
const mongoose = require('mongoose');
const { createCommentController, createCommentRateLimiters } = require('../controllers/comment.controller');
const { commentCreateSchema, commentPaginationSchema, validateBody, validateQuery } = require('../validators/request.validators');
const { sendError } = require('../utils/http-response');

const postIdParam = (req, res, next) => /^[a-f\d]{24}$/i.test(req.params.postId) && mongoose.isValidObjectId(req.params.postId)
  ? next()
  : sendError(res, 400, 'INVALID_ID', 'The requested id is invalid.');
const commentIdParam = (req, res, next) => /^[a-f\d]{24}$/i.test(req.params.id) && mongoose.isValidObjectId(req.params.id)
  ? next()
  : sendError(res, 400, 'INVALID_ID', 'The requested id is invalid.');

function createPostCommentRouter({ auth, commentRateLimitOptions }) {
  const router = express.Router();
  const controller = createCommentController();
  const [perMinuteLimit, perHourLimit] = createCommentRateLimiters(commentRateLimitOptions);
  router.get('/:postId/comments', auth.optionalAuth, postIdParam, validateQuery(commentPaginationSchema), controller.list);
  router.post('/:postId/comments', auth.requireAuth, postIdParam, perMinuteLimit, perHourLimit, validateBody(commentCreateSchema, { trimFields: ['body'] }), controller.create);
  return router;
}

function createCommentRouter({ auth }) {
  const router = express.Router();
  const controller = createCommentController();
  router.delete('/:id', auth.requireAuth, commentIdParam, controller.remove);
  return router;
}

module.exports = { createPostCommentRouter, createCommentRouter };
