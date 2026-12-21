const mongoose = require('mongoose');

const deckSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true }
);

// A user cannot have two decks with the same name.
deckSchema.index({ owner: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Deck', deckSchema);
