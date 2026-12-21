# Understand every part (for the interview)

The assessment says you must be able to explain every component. Read this, then open the files and trace one request yourself.

## Trace one request: "I rate a card Good"

1. `client/src/pages/ReviewPage.jsx` calls `api.post('/review/<id>', { rating: 'good' })`.
2. `client/src/api.js` adds the `Authorization` header and sends it to `/api/review/<id>` (Vite proxies to port 5000 in dev).
3. `server/src/app.js` routes it to `routes/review.js` after running `middleware/auth.js`, which verifies the JWT and loads the user.
4. `middleware/validate.js` checks `cardId` is a valid ObjectId and `rating` is one of four values (Zod). Failures become a 400.
5. The handler in `routes/review.js` finds the card **filtered by owner** (missing or someone else's card = 404) and computes the next `ease / interval / dueAt` with `services/sm2.js -> schedule()`. It then runs one `findOneAndUpdate` that only matches if `lastReviewedAt` is unchanged since it read the card and `dueAt <= now`; if nothing matches (a double submit, another tab, or a card that isn't due yet) it returns 409. Otherwise it writes a `ReviewLog` row and responds with the updated card. On a 409 the review page skips to the next card.
6. The log rows feed `routes/stats.js` (streak, retention, 7-day chart).

## Questions you may be asked

- **Why Zod instead of Mongoose validation only?** Reject bad input early with clear field errors; Mongoose validation stays as a second layer.
- **Why is `schedule()` a pure function?** Easy to test without a database; no hidden `new Date()` (time is passed in).
- **How do you stop user A reading user B's deck?** Every query includes `owner: req.user.id`; missing = 404, not 403, so ids can't be probed.
- **Why 401 for both wrong email and wrong password?** Prevents account enumeration.
- **Why bcrypt max 72 bytes?** bcrypt ignores bytes beyond 72, so longer passwords would give false confidence.
- **What happens when Mongo throws a duplicate-key error?** `middleware/error.js` maps code 11000 to a 409.
- **Why 409 instead of just saving?** So double submits or two tabs cannot apply the same review twice.
- **How is the streak computed?** `$dateToString` with the client's timezone offset groups reviews by local day; `currentStreak()` counts back consecutive days (today may be empty without breaking it).
- **Why do new cards show up in the queue?** `dueAt` defaults to creation time, so "due" is just `dueAt <= now`; no special case for new cards.
- **What would you improve?** httpOnly cookie auth, refresh tokens, pagination, per-deck daily limits, learning steps, offline review.

## Exercises to make it yours

1. Add a `DELETE /api/review/:cardId/undo` or a "reset card progress" endpoint.
2. Show the *next interval* under each rating button (needs `schedule()` previews from the server).
3. Add a deck-level "new cards per day" limit in the queue route.
