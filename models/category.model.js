const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  group: { type: String, enum: ['sport', 'general'], required: true },
  seeded: { type: Boolean, default: false, required: true },
}, { timestamps: true, strict: 'throw' });

categorySchema.index({ slug: 1 }, { unique: true, name: 'category_slug_unique' });
categorySchema.index({ group: 1, name: 1 }, { name: 'category_navigation' });

module.exports = mongoose.models.Category || mongoose.model('Category', categorySchema);
