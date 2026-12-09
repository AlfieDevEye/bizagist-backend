const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const Like = require('../models/like.model');
const Post = require('../models/post.model');
const { sendError } = require('../utils/http-response');

const duplicateKey = (error) => error?.code === 11000;

function createLikeRateLimiter(options = {}) {
  const { windowMs = 60 * 1000, limit = 60 } = options;
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    handler: (req, res) => sendError(res, 429, 'LIKE_RATE_LIMITED', 'Too many like changes. Please try again shortly.'),
  });
}

function createLikeController({ postModel = Post, likeModel = Like } = {}) {
  async function currentState(postId, userId) {
    const post = await postModel.findOne({ _id: postId, status: 'published' }).select('likeCount').lean();
    if (!post) return null;
    const liked = Boolean(await likeModel.exists({ user: userId, post: postId }));
    return { liked, likeCount: post.likeCount };
  }

  async function change(req, res, add) {
    const { postId } = req.params;
    const userId = req.user._id;
    if (!await postModel.exists({ _id: postId, status: 'published' })) {
      return sendError(res, 404, 'POST_NOT_FOUND', 'Post not found.');
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const existing = await likeModel.findOne({ user: userId, post: postId }).select('_id').session(session).lean();
        if (add) {
          if (existing) return;
          await likeModel.create([{ user: userId, post: postId }], { session });
          const updated = await postModel.updateOne(
            { _id: postId, status: 'published' },
            { $inc: { likeCount: 1 } },
            { session },
          );
          if (!updated.matchedCount) {
            const error = new Error('Post is no longer published.');
            error.code = 'POST_NOT_FOUND';
            throw error;
          }
          return;
        }

        if (!existing) return;
        const deleted = await likeModel.deleteOne({ _id: existing._id }, { session });
        if (deleted.deletedCount !== 1) return;
        const updated = await postModel.updateOne(
          { _id: postId, status: 'published', likeCount: { $gt: 0 } },
          { $inc: { likeCount: -1 } },
          { session },
        );
        if (!updated.matchedCount) {
          const error = new Error('Like counter invariant failed.');
          error.code = 'LIKE_COUNTER_INVARIANT';
          throw error;
        }
      });
    } catch (error) {
      if (error.code === 'POST_NOT_FOUND') return sendError(res, 404, 'POST_NOT_FOUND', 'Post not found.');
      if (!add || !duplicateKey(error)) throw error;
      // The unique (user, post) index resolves simultaneous requests. After the
      // loser aborts its transaction, read the committed current state.
    } finally {
      await session.endSession();
    }

    const state = await currentState(postId, userId);
    if (!state) return sendError(res, 404, 'POST_NOT_FOUND', 'Post not found.');
    return res.status(200).json(state);
  }

  return {
    add: async (req, res, next) => {
      try { return await change(req, res, true); } catch (error) { return next(error); }
    },
    remove: async (req, res, next) => {
      try { return await change(req, res, false); } catch (error) { return next(error); }
    },
  };
}

module.exports = { createLikeController, createLikeRateLimiter };
