/**
 * Returns a 'YYYY-MM-DD' key for a date in the user's local day, given the
 * browser's getTimezoneOffset() value (minutes behind UTC; IST is -330).
 */
function dayKey(date, tzOffsetMinutes = 0) {
  const shifted = new Date(date.getTime() - tzOffsetMinutes * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function addDays(key, n) {
  const d = new Date(`${key}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Offset string like "+05:30" for Mongo's $dateToString, from getTimezoneOffset() minutes.
function offsetString(tzOffsetMinutes) {
  const minutesAhead = -tzOffsetMinutes;
  const sign = minutesAhead >= 0 ? '+' : '-';
  const abs = Math.abs(minutesAhead);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

// Consecutive days with at least one review, ending today (or yesterday, so the
// streak is not "lost" until the day actually ends).
function currentStreak(daySet, today) {
  let cursor = daySet.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (daySet.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

module.exports = { dayKey, addDays, offsetString, currentStreak };
