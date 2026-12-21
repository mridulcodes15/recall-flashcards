const { schedule, MIN_EASE, DEFAULT_EASE, DAY_MS } = require('../src/services/sm2');
const { dayKey, addDays, offsetString, currentStreak } = require('../src/utils/dates');

const NOW = new Date('2026-12-20T10:00:00.000Z');
const fresh = () => ({ ease: DEFAULT_EASE, interval: 0, repetitions: 0, lapses: 0 });

describe('SM-2 schedule()', () => {
  test('first good review -> 1 day, second -> 6 days, third -> interval * ease', () => {
    const a = schedule(fresh(), 'good', NOW);
    expect(a.interval).toBe(1);
    expect(a.repetitions).toBe(1);

    const b = schedule(a, 'good', NOW);
    expect(b.interval).toBe(6);
    expect(b.repetitions).toBe(2);

    const c = schedule(b, 'good', NOW);
    expect(c.interval).toBe(Math.round(6 * b.ease));
    expect(c.repetitions).toBe(3);
  });

  test('dueAt is now + interval days', () => {
    const r = schedule(fresh(), 'good', NOW);
    expect(r.dueAt.getTime()).toBe(NOW.getTime() + DAY_MS);
    expect(r.lastReviewedAt).toEqual(NOW);
  });

  test('"again" resets repetitions, counts a lapse and returns tomorrow', () => {
    const learned = { ease: 2.5, interval: 30, repetitions: 5, lapses: 1 };
    const r = schedule(learned, 'again', NOW);
    expect(r.repetitions).toBe(0);
    expect(r.interval).toBe(1);
    expect(r.lapses).toBe(2);
  });

  test('ease moves: easy goes up, good stays, hard goes down, again goes down more', () => {
    const base = fresh();
    expect(schedule(base, 'easy', NOW).ease).toBe(2.6);
    expect(schedule(base, 'good', NOW).ease).toBe(2.5);
    expect(schedule(base, 'hard', NOW).ease).toBe(2.36);
    expect(schedule(base, 'again', NOW).ease).toBe(1.96);
  });

  test('ease never drops below the 1.3 floor', () => {
    let card = fresh();
    for (let i = 0; i < 20; i++) card = schedule(card, 'again', NOW);
    expect(card.ease).toBe(MIN_EASE);
  });

  test('hard still counts as a pass (no lapse)', () => {
    const r = schedule(fresh(), 'hard', NOW);
    expect(r.lapses).toBe(0);
    expect(r.repetitions).toBe(1);
  });

  test('does not mutate its input', () => {
    const card = fresh();
    schedule(card, 'good', NOW);
    expect(card).toEqual(fresh());
  });

  test('rejects unknown ratings', () => {
    expect(() => schedule(fresh(), 'perfect', NOW)).toThrow(/Unknown rating/);
  });
});

describe('date helpers', () => {
  test('dayKey respects the browser timezone offset (IST = -330)', () => {
    const lateUtc = new Date('2026-12-20T20:00:00.000Z'); // 01:30 on the 21st in IST
    expect(dayKey(lateUtc, 0)).toBe('2026-12-20');
    expect(dayKey(lateUtc, -330)).toBe('2026-12-21');
  });

  test('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  test('offsetString formats Mongo timezone offsets', () => {
    expect(offsetString(-330)).toBe('+05:30');
    expect(offsetString(0)).toBe('+00:00');
    expect(offsetString(300)).toBe('-05:00');
  });

  test('currentStreak counts back from today, or yesterday if today is empty', () => {
    const days = new Set(['2026-12-18', '2026-12-19', '2026-12-20']);
    expect(currentStreak(days, '2026-12-20')).toBe(3);
    expect(currentStreak(days, '2026-12-21')).toBe(3); // today not studied yet
    expect(currentStreak(days, '2026-12-22')).toBe(0); // missed a full day
    expect(currentStreak(new Set(['2026-12-20', '2026-12-18']), '2026-12-20')).toBe(1); // gap breaks it
  });
});
