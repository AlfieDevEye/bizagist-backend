const express = require('express');
const mongoose = require('mongoose');
const { createCategoryController, createAdminCategoryController } = require('../controllers/content.controller');
const { categoryCreateSchema, categoryUpdateSchema, paginationSearchSchema, validateBody, validateQuery } = require('../validators/request.validators');
const { sendError } = require('../utils/http-response');

const idParam = (req, res, next) => /^[a-f\d]{24}$/i.test(req.params.id) && mongoose.isValidObjectId(req.params.id) ? next() : sendError(res, 400, 'INVALID_ID', 'The requested id is invalid.');

function createCategoryRouter({ auth }) {
  const router = express.Router();
  const controller = createCategoryController();
  router.get('/', controller.list);
  router.get('/:slug/posts', auth.optionalAuth, validateQuery(paginationSearchSchema), controller.posts);
  return router;
}

function createAdminCategoryRouter() {
  const router = express.Router();
  const controller = createAdminCategoryController();
  router.post('/', validateBody(categoryCreateSchema), controller.create);
  router.patch('/:id', idParam, validateBody(categoryUpdateSchema), controller.update);
  router.delete('/:id', idParam, controller.remove);
  return router;
}

module.exports = { createCategoryRouter, createAdminCategoryRouter };
