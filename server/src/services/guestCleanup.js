const config = require('../config');
const User = require('../models/User');
const Deck = require('../models/Deck');
const Card = require('../models/Card');
const ReviewLog = require('../models/ReviewLog');

const HOUR_MS = 60 * 60 * 1000;

/**
 * Deletes guest users whose expiresAt has passed, together with their decks, cards and
 * review logs. Only users with isGuest: true are ever matched. Returns how many users
 * were removed.
 */
async function cleanupExpiredGuests(now = new Date()) {
  const expired = await User.find({ isGuest: true, expiresAt: { $lte: now } }).select('_id');
  const ids = expired.map((u) => u._id);
  if (!ids.length) return 0;

  // Data first, then the users: if this fails halfway, the guest is still there and the
  // next run tries again.
  await Promise.all([
    Card.deleteMany({ owner: { $in: ids } }),
    ReviewLog.deleteMany({ owner: { $in: ids } }),
    Deck.deleteMany({ owner: { $in: ids } }),
  ]);
  const { deletedCount } = await User.deleteMany({ _id: { $in: ids }, isGuest: true });
  return deletedCount;
}

/** Runs the cleanup now and then every hour. Does nothing under test. */
function startGuestCleanup() {
  if (config.env === 'test') return null;
  const run = () =>
    cleanupExpiredGuests()
      .then((n) => n && console.log(`Removed ${n} expired guest account(s)`))
      .catch((err) => console.error('Guest cleanup failed:', err.message));
  run();
  const timer = setInterval(run, HOUR_MS);
  timer.unref(); // don't keep the process alive just for this
  return timer;
}

module.exports = { cleanupExpiredGuests, startGuestCleanup };
