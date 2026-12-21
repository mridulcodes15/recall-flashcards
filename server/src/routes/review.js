const express = require('express');
const Card = require('../models/Card');
const Deck = require('../models/Deck');
const ReviewLog = require('../models/ReviewLog');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { schedule } = require('../services/sm2');
const { z, objectId } = require('../utils/schemas');

const router = express.Router();

// Cards that are due now (new cards are due immediately), most overdue first.
router.get(
  '/queue',
  validate({
    query: z.object({
      deckId: objectId.optional(),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { deckId, limit } = req.valid.query;
    const filter = { owner: req.user.id, dueAt: { $lte: new Date() } };
    if (deckId) {
      if (!(await Deck.exists({ _id: deckId, owner: req.user.id }))) throw new AppError(404, 'Deck not found');
      filter.deck = deckId;
    }
    const [cards, totalDue] = await Promise.all([
      Card.find(filter).sort({ dueAt: 1 }).limit(limit),
      Card.countDocuments(filter),
    ]);
    res.json({ cards, totalDue });
  })
);

router.post(
  '/:cardId',
  validate({
    params: z.object({ cardId: objectId }),
    body: z.object({ rating: z.enum(['again', 'hard', 'good', 'easy']) }),
  }),
  asyncHandler(async (req, res) => {
    const card = await Card.findOne({ _id: req.valid.params.cardId, owner: req.user.id });
    if (!card) throw new AppError(404, 'Card not found');

    const { rating } = req.valid.body;
    const now = new Date();
    // Compare-and-set: only apply if nobody reviewed the card since we read it and it is due.
    const updated = await Card.findOneAndUpdate(
      { _id: card._id, owner: req.user.id, lastReviewedAt: card.lastReviewedAt, dueAt: { $lte: now } },
      { $set: schedule(card, rating, now) },
      { returnDocument: 'after' }
    );
    if (!updated) throw new AppError(409, 'Card was already reviewed or is not due yet');

    await ReviewLog.create({ owner: req.user.id, card: updated._id, deck: updated.deck, rating, reviewedAt: now });

    res.json({ card: updated });
  })
);

module.exports = router;
