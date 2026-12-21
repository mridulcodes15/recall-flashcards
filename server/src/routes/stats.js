const express = require('express');
const mongoose = require('mongoose');
const Card = require('../models/Card');
const Deck = require('../models/Deck');
const ReviewLog = require('../models/ReviewLog');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { dayKey, addDays, offsetString, currentStreak } = require('../utils/dates');
const { z } = require('../utils/schemas');

const router = express.Router();

router.get(
  '/',
  validate({ query: z.object({ tzOffset: z.coerce.number().int().min(-840).max(720).default(0) }) }),
  asyncHandler(async (req, res) => {
    const { tzOffset } = req.valid.query;
    const owner = new mongoose.Types.ObjectId(req.user.id);
    const now = new Date();
    const today = dayKey(now, tzOffset);
    const since = new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000);
    const since30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [totalDecks, totalCards, dueNow, newCards, matureCards, perDay, last30] = await Promise.all([
      Deck.countDocuments({ owner }),
      Card.countDocuments({ owner }),
      Card.countDocuments({ owner, dueAt: { $lte: now } }),
      Card.countDocuments({ owner, lastReviewedAt: null }),
      Card.countDocuments({ owner, interval: { $gte: 21 } }),
      ReviewLog.aggregate([
        { $match: { owner, reviewedAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$reviewedAt', timezone: offsetString(tzOffset) } },
            count: { $sum: 1 },
          },
        },
      ]),
      ReviewLog.aggregate([
        { $match: { owner, reviewedAt: { $gte: since30 } } },
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ]),
    ]);

    const counts = new Map(perDay.map((d) => [d._id, d.count]));
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      return { date, count: counts.get(date) ?? 0 };
    });

    const ratingCounts = Object.fromEntries(last30.map((r) => [r._id, r.count]));
    const reviews30 = last30.reduce((sum, r) => sum + r.count, 0);
    const recalled = reviews30 - (ratingCounts.again ?? 0);

    res.json({
      totalDecks,
      totalCards,
      dueNow,
      newCards,
      matureCards,
      reviewedToday: counts.get(today) ?? 0,
      streak: currentStreak(new Set(counts.keys()), today),
      last7Days,
      retention30d: reviews30 ? Math.round((recalled / reviews30) * 100) : null,
    });
  })
);

module.exports = router;
