const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    // Demo accounts: deleted (with all their data) by services/guestCleanup.js after expiresAt.
    isGuest: { type: Boolean, default: false },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.index({ isGuest: 1, expiresAt: 1 });

module.exports = mongoose.model('User', userSchema);
