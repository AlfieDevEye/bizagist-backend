const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['reader', 'admin'], default: 'reader', required: true },
  isActive: { type: Boolean, default: true, required: true },
}, {
  timestamps: true,
  strict: 'throw',
  toJSON: {
    transform(document, returned) {
      delete returned.password;
      delete returned.__v;
      return returned;
    },
  },
});

userSchema.index({ email: 1 }, { unique: true, name: 'user_email_unique' });

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
