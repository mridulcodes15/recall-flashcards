const mongoose = require('mongoose');
const { DEFAULT_EASE } = require('../services/sm2');

const cardSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deck: { type: mongoose.Schema.Types.ObjectId, ref: 'Deck', required: true },
    front: { type: String, required: true, trim: true, maxlength: 2000 },
    back: { type: String, required: true, trim: true, maxlength: 2000 },
    tags: { type: [String], default: [] },

    // SM-2 scheduling state
    ease: { type: Number, default: DEFAULT_EASE },
    interval: { type: Number, default: 0 }, // days
    repetitions: { type: Number, default: 0 },
    lapses: { type: Number, default: 0 },
    dueAt: { type: Date, default: Date.now },
    lastReviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

cardSchema.index({ owner: 1, dueAt: 1 });
cardSchema.index({ deck: 1, dueAt: 1 });

module.exports = mongoose.model('Card', cardSchema);
