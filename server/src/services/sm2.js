/**
 * SM-2 spaced repetition scheduling (SuperMemo-2, Piotr Wozniak).
 *
 * Users rate a card with one of four buttons. Each maps to an SM-2 quality
 * score q (0-5). Anything below 3 counts as a failed recall (a "lapse").
 */
const RATINGS = Object.freeze({ again: 1, hard: 3, good: 4, easy: 5 });
const MIN_EASE = 1.3;
const DEFAULT_EASE = 2.5;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Pure function: returns the next scheduling state for a card.
 * @param {{ease:number, interval:number, repetitions:number, lapses:number}} card
 * @param {'again'|'hard'|'good'|'easy'} rating
 * @param {Date} now
 */
function schedule(card, rating, now = new Date()) {
  const q = RATINGS[rating];
  if (q === undefined) throw new Error(`Unknown rating: ${rating}`);

  let { ease = DEFAULT_EASE, interval = 0, repetitions = 0, lapses = 0 } = card;

  if (q < 3) {
    // Failed recall: start the learning sequence again, see it tomorrow.
    repetitions = 0;
    interval = 1;
    lapses += 1;
  } else {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * ease);
    repetitions += 1;
  }

  // Ease factor update from the original SM-2 formula, floored at 1.3.
  ease = ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  ease = Math.max(MIN_EASE, Math.round(ease * 100) / 100);

  return {
    ease,
    interval,
    repetitions,
    lapses,
    lastReviewedAt: now,
    dueAt: new Date(now.getTime() + interval * DAY_MS),
  };
}

module.exports = { schedule, RATINGS, MIN_EASE, DEFAULT_EASE, DAY_MS };
