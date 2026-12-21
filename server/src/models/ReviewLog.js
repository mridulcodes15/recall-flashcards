const mongoose = require('mongoose');

const reviewLogSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  card: { type: mongoose.Schema.Types.ObjectId, ref: 'Card', required: true },
  deck: { type: mongoose.Schema.Types.ObjectId, ref: 'Deck', required: true },
  rating: { type: String, enum: ['again', 'hard', 'good', 'easy'], required: true },
  reviewedAt: { type: Date, default: Date.now },
});

reviewLogSchema.index({ owner: 1, reviewedAt: -1 });

module.exports = mongoose.model('ReviewLog', reviewLogSchema);
