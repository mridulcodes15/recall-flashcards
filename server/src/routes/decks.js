const express = require('express');
const mongoose = require('mongoose');
const Deck = require('../models/Deck');
const Card = require('../models/Card');
const ReviewLog = require('../models/ReviewLog');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { z, objectId, cardFields } = require('../utils/schemas');

const router = express.Router();

const idParams = z.object({ id: objectId });
const deckBody = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  description: z.string().trim().max(500).optional(),
});
const deckPatch = deckBody.partial().refine((v) => Object.keys(v).length > 0, {
  message: 'Provide at least one field to update',
});

async function findOwnedDeck(id, ownerId) {
  const deck = await Deck.findOne({ _id: id, owner: ownerId });
  if (!deck) throw new AppError(404, 'Deck not found');
  return deck;
}

// ---- Decks -----------------------------------------------------------------

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const owner = new mongoose.Types.ObjectId(req.user.id);
    const now = new Date();
    const [decks, counts] = await Promise.all([
      Deck.find({ owner }).sort({ createdAt: -1 }).lean(),
      Card.aggregate([
        { $match: { owner } },
        {
          $group: {
            _id: '$deck',
            total: { $sum: 1 },
            due: { $sum: { $cond: [{ $lte: ['$dueAt', now] }, 1, 0] } },
          },
        },
      ]),
    ]);
    const byDeck = new Map(counts.map((c) => [c._id.toString(), c]));
    res.json({
      decks: decks.map((d) => ({
        ...d,
        cardCount: byDeck.get(d._id.toString())?.total ?? 0,
        dueCount: byDeck.get(d._id.toString())?.due ?? 0,
      })),
    });
  })
);

router.post(
  '/',
  validate({ body: deckBody }),
  asyncHandler(async (req, res) => {
    const deck = await Deck.create({ ...req.valid.body, owner: req.user.id });
    res.status(201).json({ deck });
  })
);

router.get(
  '/:id',
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    res.json({ deck: await findOwnedDeck(req.valid.params.id, req.user.id) });
  })
);

router.patch(
  '/:id',
  validate({ params: idParams, body: deckPatch }),
  asyncHandler(async (req, res) => {
    const deck = await findOwnedDeck(req.valid.params.id, req.user.id);
    Object.assign(deck, req.valid.body);
    await deck.save();
    res.json({ deck });
  })
);

router.delete(
  '/:id',
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const deck = await findOwnedDeck(req.valid.params.id, req.user.id);
    // Remove the deck's cards and their review history with it.
    await Promise.all([
      Card.deleteMany({ deck: deck._id, owner: req.user.id }),
      ReviewLog.deleteMany({ deck: deck._id, owner: req.user.id }),
    ]);
    await deck.deleteOne();
    res.status(204).end();
  })
);

// ---- Cards inside a deck ---------------------------------------------------

const deckIdParams = z.object({ deckId: objectId });
const cardBody = z.object(cardFields);
const bulkBody = z.object({ cards: z.array(cardBody).min(1).max(100) });

router.get(
  '/:deckId/cards',
  validate({
    params: deckIdParams,
    query: z.object({
      q: z.string().trim().max(100).optional(),
      tag: z.string().trim().toLowerCase().max(30).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { deckId } = req.valid.params;
    await findOwnedDeck(deckId, req.user.id);
    const filter = { deck: deckId, owner: req.user.id };
    const { q, tag } = req.valid.query;
    if (tag) filter.tags = tag;
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); // escape user input
      filter.$or = [{ front: rx }, { back: rx }];
    }
    const cards = await Card.find(filter).sort({ createdAt: -1 });
    res.json({ cards });
  })
);

router.post(
  '/:deckId/cards',
  validate({ params: deckIdParams, body: cardBody }),
  asyncHandler(async (req, res) => {
    const { deckId } = req.valid.params;
    await findOwnedDeck(deckId, req.user.id);
    const card = await Card.create({ ...req.valid.body, deck: deckId, owner: req.user.id });
    res.status(201).json({ card });
  })
);

router.post(
  '/:deckId/cards/bulk',
  validate({ params: deckIdParams, body: bulkBody }),
  asyncHandler(async (req, res) => {
    const { deckId } = req.valid.params;
    await findOwnedDeck(deckId, req.user.id);
    const docs = req.valid.body.cards.map((c) => ({ ...c, deck: deckId, owner: req.user.id }));
    const cards = await Card.insertMany(docs);
    res.status(201).json({ created: cards.length, cards });
  })
);

module.exports = router;
