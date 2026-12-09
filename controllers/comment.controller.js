const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const Comment = require('../models/comment.model');
const Post = require('../models/post.model');
const { sendError } = require('../utils/http-response');

function createCommentRateLimiters({ perMinuteLimit = 5, perHourLimit = 30 } = {}) {
  const makeLimiter = (windowMs, limit) => rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    handler: (req, res) => sendError(res, 429, 'COMMENT_RATE_LIMITED', 'Too many comments. Please try again later.'),
  });

  return [
    makeLimiter(60 * 1000, perMinuteLimit),
    makeLimiter(60 * 60 * 1000, perHourLimit),
  ];
}

function serializeComment(comment, user) {
  return {
    id: String(comment._id),
    body: comment.body,
    createdAt: comment.createdAt,
    author: { name: comment.user?.name },
    canDelete: Boolean(user && (
      user.role === 'admin' || String(comment.user?._id || comment.user) === String(user._id)
    )),
  };
}

function createCommentController({ commentModel = Comment, postModel = Post } = {}) {
  async function list(req, res) {
    const { page, limit } = req.validatedQuery;
    const post = await postModel.findOne({ _id: req.params.postId, status: 'published' }).select('_id').lean();
    if (!post) return sendError(res, 404, 'POST_NOT_FOUND', 'Post not found.');

    const filter = { post: post._id };
    const [total, comments] = await Promise.all([
      commentModel.countDocuments(filter),
      commentModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('user', 'name')
        .lean(),
    ]);
    return res.json({
      items: comments.map((comment) => serializeComment(comment, req.user)),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  }

  async function create(req, res) {
    const session = await mongoose.startSession();
    let comment;
    let commentCount;
    try {
      await session.withTransaction(async () => {
        const updated = await postModel.updateOne(
          { _id: req.params.postId, status: 'published' },
          { $inc: { commentCount: 1 } },
          { session },
        );
        if (!updated.matchedCount) {
          const error = new Error('Post not found.');
          error.code = 'POST_NOT_FOUND';
          throw error;
        }
        const post = await postModel.findById(req.params.postId).select('commentCount').session(session).lean();
        commentCount = post.commentCount;
        [comment] = await commentModel.create([{
          post: req.params.postId,
          user: req.user._id,
          body: req.validatedBody.body,
        }], { session });
      });
    } catch (error) {
      if (error.code === 'POST_NOT_FOUND') return sendError(res, 404, 'POST_NOT_FOUND', 'Post not found.');
      throw error;
    } finally {
      await session.endSession();
    }

    const created = {
      _id: comment._id,
      body: comment.body,
      createdAt: comment.createdAt,
      user: { _id: req.user._id, name: req.user.name },
    };
    return res.status(201).json({ comment: serializeComment(created, req.user), commentCount });
  }

  async function remove(req, res) {
    const session = await mongoose.startSession();
    let commentCount;
    try {
      await session.withTransaction(async () => {
        const comment = await commentModel.findById(req.params.id).session(session).lean();
        if (!comment) {
          const error = new Error('Comment not found.');
          error.code = 'COMMENT_NOT_FOUND';
          throw error;
        }
        if (req.user.role !== 'admin' && String(comment.user) !== String(req.user._id)) {
          const error = new Error('Comment deletion is not allowed.');
          error.code = 'COMMENT_FORBIDDEN';
          throw error;
        }

        const deleted = await commentModel.deleteOne({ _id: comment._id }, { session });
        if (deleted.deletedCount !== 1) return;
        const updated = await postModel.updateOne(
          { _id: comment.post, commentCount: { $gt: 0 } },
          { $inc: { commentCount: -1 } },
          { session },
        );
        if (updated.matchedCount !== 1) {
          const error = new Error('Comment counter invariant failed.');
          error.code = 'COMMENT_COUNTER_INVARIANT';
          throw error;
        }
        const post = await postModel.findById(comment.post).select('commentCount').session(session).lean();
        commentCount = post.commentCount;
      });
    } catch (error) {
      if (error.code === 'COMMENT_NOT_FOUND') return sendError(res, 404, 'COMMENT_NOT_FOUND', 'Comment not found.');
      if (error.code === 'COMMENT_FORBIDDEN') return sendError(res, 403, 'FORBIDDEN', 'You are not allowed to delete this comment.');
      throw error;
    } finally {
      await session.endSession();
    }
    return res.json({ commentCount });
  }

  return { list, create, remove };
}

module.exports = { createCommentController, createCommentRateLimiters, serializeComment };
