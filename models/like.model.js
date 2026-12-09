const mongoose = require('mongoose');

const likeSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw' });

likeSchema.index({ user: 1, post: 1 }, { unique: true, name: 'like_user_post_unique' });
likeSchema.index({ post: 1 }, { name: 'like_post' });

module.exports = mongoose.models.Like || mongoose.model('Like', likeSchema);
