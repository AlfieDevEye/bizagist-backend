const mongoose = require('mongoose');
const { calculateReadTime } = require('../utils/read-time');
const { parseBizagistCloudinaryUrl } = require('../utils/cloudinary-url');

const MAX_TAGS = 5;
const MAX_TAG_LENGTH = 30;

const postSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
  excerpt: { type: String, required: true, trim: true, maxlength: 500 },
  content: { type: String, required: true, maxlength: 100000 },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  tags: {
    type: [{ type: String, trim: true, lowercase: true, maxlength: MAX_TAG_LENGTH }],
    default: [],
    validate: {
      validator(tags) { return tags.length <= MAX_TAGS; },
      message: `A post can have at most ${MAX_TAGS} tags.`,
    },
  },
  coverImage: {
    type: String,
    trim: true,
    maxlength: 2048,
    validate: {
      validator(value) {
        if (value == null || value === '') return true;
        if (
          typeof this.isModified === 'function'
          && !this.isNew
          && !this.isModified('coverImage')
          && !this.coverImagePublicId
        ) return true;

        const asset = parseBizagistCloudinaryUrl(value, process.env.CLOUDINARY_CLOUD_NAME);
        if (!asset) return false;
        if (typeof this.getUpdate !== 'function') return true;

        const update = this.getUpdate() || {};
        const updatedFields = update.$set || update;
        return updatedFields.coverImagePublicId === asset.publicId;
      },
      message: 'Cover image must be an HTTPS URL in this Cloudinary account under bizagist/posts.',
    },
  },
  coverImagePublicId: { type: String, select: false },
  coverImageAlt: {
    type: String,
    trim: true,
    maxlength: 300,
    required() { return Boolean(this.coverImage); },
  },
  readTimeMinutes: { type: Number, min: 1, default: 1 },
  viewCount: { type: Number, min: 0, default: 0, required: true, validate: Number.isInteger },
  featured: { type: Boolean, default: false, required: true },
  status: { type: String, enum: ['draft', 'published'], default: 'draft', required: true },
  publishedAt: { type: Date, default: null },
  likeCount: { type: Number, min: 0, default: 0, required: true, validate: Number.isInteger },
  commentCount: { type: Number, min: 0, default: 0, required: true, validate: Number.isInteger },
  seeded: { type: Boolean, default: false, required: true },
}, { timestamps: true, strict: 'throw' });

postSchema.pre('validate', function normalizeTags() {
  this.tags = [...new Set((this.tags || []).map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
});

postSchema.pre('validate', function deriveCoverImagePublicId() {
  if (!this.isModified('coverImage')) return;
  if (!this.coverImage) {
    this.coverImagePublicId = undefined;
    return;
  }
  const asset = parseBizagistCloudinaryUrl(this.coverImage, process.env.CLOUDINARY_CLOUD_NAME);
  this.coverImagePublicId = asset?.publicId;
});

postSchema.pre('save', function setReadTime() {
  this.readTimeMinutes = calculateReadTime(this.content);
});

postSchema.pre('save', function applyPublicationDate() {
  if (this.isNew) {
    this.publishedAt = this.status === 'published' ? new Date() : null;
  }
  if (this.isModified('status') && !this.isNew) {
    if (this.status === 'draft') this.publishedAt = this.publishedAt || null;
    if (this.status === 'published') this.publishedAt = new Date();
  }
});

postSchema.index({ slug: 1 }, { unique: true, name: 'post_slug_unique' });
postSchema.index({ status: 1, publishedAt: -1 }, { name: 'post_status_publishedAt' });
postSchema.index({ category: 1, status: 1, publishedAt: -1 }, { name: 'post_category_status_publishedAt' });
postSchema.index({ featured: 1, status: 1, publishedAt: -1 }, { name: 'post_featured_status_publishedAt' });
postSchema.index({ featured: 1 }, { unique: true, partialFilterExpression: { featured: true }, name: 'post_single_featured' });
postSchema.index({ status: 1, tags: 1, publishedAt: -1 }, { name: 'post_status_tags_publishedAt' });
postSchema.index({ title: 'text', tags: 'text', excerpt: 'text' }, {
  name: 'post_text_search',
  weights: { title: 10, tags: 5, excerpt: 2 },
});
postSchema.index({ status: 1, likeCount: -1, viewCount: -1, publishedAt: -1 }, { name: 'post_popularity' });

function publicAuthorProjection() {
  return { name: 1, _id: 0 };
}

module.exports = mongoose.models.Post || mongoose.model('Post', postSchema);
module.exports.publicAuthorProjection = publicAuthorProjection;
module.exports.MAX_TAGS = MAX_TAGS;
