const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
}, { timestamps: true, strict: 'throw' });

commentSchema.index({ post: 1, createdAt: -1 }, { name: 'comment_post_createdAt' });

module.exports = mongoose.models.Comment || mongoose.model('Comment', commentSchema);
