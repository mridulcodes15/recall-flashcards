# Recall: spaced-repetition flashcards (MERN)

Recall is a flashcard app that decides **when** you should review each card, so you spend your time on what you are about to forget. It uses the SM-2 spaced repetition algorithm (the one behind SuperMemo and the early versions of Anki).

**Problem it solves:** students re-read everything equally, or cram. Recall schedules each card individually based on how well you remembered it last time.

## Features

- Register / log in with JWT authentication (passwords hashed with bcrypt)
- Create, edit and delete decks and cards; tag cards; search within a deck
- Bulk import cards from text (`front :: back`, one per line)
- Review session: reveal the answer, then rate it **Again / Hard / Good / Easy** (keyboard: `Space`, `1`-`4`)
- SM-2 scheduling: each card keeps its own ease factor, interval and lapse count
- Dashboard: cards due, day streak, reviews today, 30-day retention, mature cards, 7-day activity chart
- Per-user data isolation: one user can never read or change another user's data

## Tech stack

| Layer | Tech |
|-------|------|
| Database | MongoDB with Mongoose |
| Backend | Node.js, Express 5, Zod (validation), JWT, bcryptjs, helmet, CORS, rate limiting |
| Frontend | React 19, Vite, React Router |
| Tests | Jest + Supertest + mongodb-memory-server (server), `node:test` (client) |

## Architecture

```
recall/
├── server/
│   └── src/
│       ├── app.js              Express app: middleware + routes + error handler
│       ├── index.js            Connects to MongoDB and starts the server
│       ├── config.js           Environment config
│       ├── models/             User, Deck, Card (with SM-2 state), ReviewLog
│       ├── routes/             auth, decks (+ cards in a deck), cards, review, stats
│       ├── middleware/         auth (JWT), validate (Zod), error (central handler)
│       ├── services/sm2.js     Pure scheduling function (no DB, easy to unit test)
│       ├── services/guestCleanup.js  Hourly removal of expired demo accounts
│       ├── data/demoDeck.js    Sample "Computer Networks" deck for demo accounts
│       └── utils/              AppError, asyncHandler, schemas, date helpers
└── client/
    └── src/
        ├── api.js              fetch wrapper: token, error parsing
        ├── auth.jsx            Auth context
        └── pages/              AuthPage, Dashboard, DeckPage, ReviewPage
```

Request flow: `route -> auth middleware -> Zod validation -> handler -> Mongoose -> JSON`. Any thrown error ends up in one error middleware that returns `{ "error": { "message", "details" } }` with the right status code (400 validation, 401 auth, 404, 409 duplicate, 500 hidden detail).

### How SM-2 works here

Each rating maps to a quality score: Again = 1, Hard = 3, Good = 4, Easy = 5.

- Quality below 3 is a lapse: repetitions reset to 0 and the card returns in 1 day.
- Otherwise the interval grows: 1 day, then 6 days, then `previous interval x ease`.
- Ease changes after every review (`ease + 0.1 - (5-q)(0.08 + (5-q)0.02)`) and never goes below 1.3.

The logic lives in `server/src/services/sm2.js` as a pure function, so it is fully unit tested.

## Running locally

Requirements: Node 20+ and a MongoDB instance (local install, Docker, or a free MongoDB Atlas cluster).

```bash
# 1. Backend
cd server
cp .env.example .env        # then edit JWT_SECRET and MONGODB_URI if needed
npm install
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :5000)
```

Quick MongoDB with Docker: `docker run -d -p 127.0.0.1:27017:27017 --name recall-mongo mongo:7`

## Try the demo

Click **Try the demo** on the login or register page to explore Recall without signing up. It calls `POST /api/auth/demo`, which:

- creates a guest account ("Demo Guest") with a random email and no usable password;
- seeds it with a 12-card "Computer Networks" deck, so you can start reviewing straight away;
- signs you in.

While you're signed in as a guest, a banner at the top says the data is temporary and links to creating a real account. Guest accounts expire after 24 hours. A cleanup job runs when the server starts and then every hour, and deletes expired guests together with their decks, cards and review history; normal accounts are never touched. To limit abuse, each IP can make 20 demo requests per hour.

## API overview

All routes except `/api/auth/register`, `/api/auth/login` and `/api/auth/demo` need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/auth/register`, `/api/auth/login` | Create account / log in |
| POST | `/api/auth/demo` | Create a 24-hour guest account with a sample deck |
| GET | `/api/auth/me` | Current user (includes `isGuest`) |
| GET, POST | `/api/decks` | List decks with card + due counts / create |
| GET, PATCH, DELETE | `/api/decks/:id` | Read / update / delete deck (cascades to cards) |
| GET, POST | `/api/decks/:deckId/cards` | List (`?q=`, `?tag=`) / create card |
| POST | `/api/decks/:deckId/cards/bulk` | Create up to 100 cards |
| PATCH, DELETE | `/api/cards/:id` | Edit / delete card |
| GET | `/api/review/queue?deckId=&limit=` | Due cards, most overdue first |
| POST | `/api/review/:cardId` | Submit a rating `{ "rating": "good" }` |
| GET | `/api/stats?tzOffset=` | Dashboard numbers (`tzOffset` = browser `getTimezoneOffset()`) |

## Validation and error handling

- Every request body, query and URL parameter is parsed with Zod (types, lengths, ObjectId format, enum ratings, tag cleanup)
- Passwords: 8-72 bytes with a letter and a number; login errors never reveal whether an email exists
- Ownership is enforced in every query (`{ _id, owner }`), so other users' resources return 404
- Mongo duplicate keys become 409, bad JSON becomes 400, unexpected errors become a generic 500
- Search input is regex-escaped; auth routes are rate limited; helmet sets security headers
- The client shows server validation messages in a banner above the form and protects the review buttons from double submits

## Testing

```bash
cd server && npm test        # all server tests
cd server && npm run test:unit
cd client && npm test
```

- `sm2.test.js`: scheduling maths, ease floor, lapses, date and streak helpers
- `guards.test.js`: auth guard, token forgery/expiry, registration and login validation, 404 and malformed JSON (no database needed)
- `api.test.js`: full flows against an in-memory MongoDB: register/login, deck and card CRUD, bulk import, search, cross-user isolation, review scheduling, stats, demo accounts and guest cleanup

Server output (`cd server && npm test`):

```
> recall-server@1.0.0 test
> jest --runInBand


Test Suites: 3 passed, 3 total
Tests:       51 passed, 51 total
Snapshots:   0 total
Time:        6.661 s
Ran all test suites.
```

Client output (`cd client && npm test`):

```
> recall-client@0.0.0 test
> node --test test/*.test.js

✔ parses valid lines and skips invalid ones (1.3677ms)
✔ empty input yields nothing (0.145ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 290.2652
```

### Bugs found and fixed while testing

1. **Password length counted characters, not bytes** (`server/src/routes/auth.js`): bcrypt only reads the first 72 bytes, and characters like `é` take 2 bytes, so a long password could be accepted with its end silently ignored. The limit now counts bytes, and `guards.test.js` has a case for a password over 72 bytes.
2. **False "API listening" when the port is busy** (`server/src/index.js`): Express 5 passes listen errors to the `listen` callback, which the code ignored, so it logged success and hung. The callback now prints the error and exits.
3. **`api.test.js` could not connect under Jest**: the MongoDB driver loads `os` with a dynamic `import()`, which Jest's sandbox does not support, so it sent empty client metadata and the server refused the connection. Fixed in the test setup only, by passing `os` in through `runtimeAdapters`; the app itself was not affected.

## Screenshots

Log in or create an account.

![Login page](docs/01-login.png)

Dashboard: cards due, streak, reviews today, 30-day retention and a 7-day activity chart.

![Dashboard](docs/02-dashboard.png)

Deck page: add cards one at a time or in bulk, search and edit them.

![Deck page](docs/03-deck.png)

Review session: the question is shown first.

![Review, question side](docs/04-review-question.png)

After revealing the answer, rate how well you remembered it (keys 1-4).

![Review, answer side with rating buttons](docs/05-review-answer.png)

On a phone (390px wide), the dashboard stacks into two columns.

![Dashboard on a phone](docs/06-mobile-dashboard.png)

"Try the demo" signs in as a 24-hour guest with a sample deck; a banner at the top says so.

![Dashboard as a demo guest, with the banner](docs/07-demo-banner.png)

## Known limitations

- No password reset or email verification
- JWT is stored in `localStorage` (simple, but exposed to XSS; httpOnly cookies would be stronger)
- Reviews are not queued offline; each rating needs a network call
- Streaks use the browser's timezone offset at request time, so they can be off by a day around daylight-saving changes
- Single scheduling algorithm (SM-2); no per-deck daily limits or "learning steps"
- No pagination on the card list (fine for hundreds of cards, not tens of thousands)
- Rating a card saves the card and the review log as two separate writes, so a failure in between could skip a stats entry
- Tokens last 7 days and cannot be revoked (no refresh tokens or token versioning)
- Rate limiting assumes no reverse proxy (`trust proxy` is not configured), so behind one every client would share the proxy's IP
- Login and register share one limit of 10 failed attempts per 15 minutes per IP
- The streak only counts the last 400 days of reviews
- Guest accounts are cleaned up hourly, not instantly, so an expired demo account can keep working for up to an hour

## Code0 usage

### Activity 1: Security review of the authentication layer

- **Task:** I asked Code0's Security Reviewer to review `server/src/routes/auth.js`, `server/src/middleware/auth.js`, `server/src/config.js` and `server/src/app.js` for security problems, without changing any files.
- **How it helped:** It reported three medium and several low issues, each with a line number and a suggested fix: the JWT secret fallback was only blocked when `NODE_ENV` was exactly `production`; the login rate limiter was too loose and also counted `GET /api/auth/me`; login timing revealed whether an email had an account; the JWT algorithm was not pinned; and tokens last 7 days and can't be revoked.
- **What I verified myself:** I read each flagged line in the code before accepting a finding. I decided to fix four items (secret fallback, a stricter limiter on login and register only, constant-time-ish login for unknown emails, pinning HS256) and to skip two on purpose: reverse-proxy rate limiting (the project is not deployed) and token revocation (needs refresh tokens or a token version, too large for this scope). Both skipped items are listed under Known limitations.
- **Outcome:** I applied the four fixes and re-ran the server tests, which all pass.

### Activity 2: Bug hunt in the review and stats routes

- **Task:** I asked Code0's Bug Hunter to look for bugs in `server/src/routes/review.js` and `server/src/routes/stats.js`, especially around saving a review, time zones and the streak calculation, without editing files.
- **How it helped:** It found that rating a card was a read-then-save with no protection, so two overlapping requests (two tabs or a network retry) could apply the same review twice and write two review logs, inflating "reviewed today" and retention. It also found that a card that wasn't due yet could be reviewed again immediately, jumping its interval from 1 to 6 days after one real review. It reported two lower issues: daylight-saving time can put reviews near midnight on the wrong day, and streaks stop counting at 400 days.
- **What I verified myself:** I asked Code0 to write two regression tests first (two simultaneous reviews; two back-to-back reviews) and confirmed they failed on the old code before changing anything. After the fix, I checked that both pass, that the existing "again" test still checks the same intervals (it now backdates `dueAt` instead of weakening the rule), and that all 45 server tests pass. I also checked in a browser, with two tabs open on the same card, that rating it in the second tab shows the skipped-card note and moves to the next card. I decided not to fix the daylight-saving and 400-day issues because they only affect edge cases and the first needs an API change; both are listed under Known limitations.
- **Outcome:** `review.js` now uses one conditional `findOneAndUpdate` and returns 409 for a duplicate or early review; the review page skips to the next card on a 409; two new regression tests were added.

### Activity 3: Extra tests for the review route

- **Task:** I asked Code0's Test Writer to add tests to `server/tests/api.test.js` for two cases I thought were missing: a deck with no due cards, and invalid or missing ratings.
- **How it helped:** It drafted both tests in the style of the existing file. The first reviews a deck's only card, checks the queue is then empty, and checks a second review returns 409 without changing the card or adding a log, while a second deck with a new card still shows one due. The second sends four bad bodies (no rating, null, 'GOOD', 3) and checks each gets a 400 with a rating field error and leaves the card untouched.
- **What I verified myself:** I read the draft against the route, the error handler and the Card model before accepting it, and ran the full suite.
- **Outcome:** Two tests added; the server suite went from 45 to 47 passing tests. Only the test file changed.

### Activity 4: Tracing one request end to end

- **Task:** I asked Code0 to trace what happens from clicking "Good" in `client/src/pages/ReviewPage.jsx` to the database write, listing each file and function in order.
- **How it helped:** It produced a step-by-step path: the `rate` function and `api.post` in the client, the Vite proxy, then on the server `helmet`, `cors`, `express.json`, the `auth` middleware (JWT check and user lookup), the Zod validation middleware, and the review route handler (find the card, `schedule()` in `sm2.js`, a conditional `findOneAndUpdate`, then `ReviewLog.create`), followed by the error handler and how the client reacts to success, 409 and other errors. It also pointed out again that the card update and log insert are two separate writes with no transaction.
- **What I verified myself:** I compared its trace with the actual files and with `WALKTHROUGH.md`. After comparing the trace with the repo, I updated WALKTHROUGH.md, which still described the old read-then-save flow.
- **Outcome:** `WALKTHROUGH.md` now matches the current conditional-update flow and 409 handling.

### Activity 5: Planning and building a demo guest mode

- **Task:** I used Code0's plan mode to add a "Try the demo" button: one click creates a throwaway guest account seeded with a 12-card Computer Networks deck, so a reviewer can try the app without registering.
- **How it helped:** Code0 wrote a phased plan (server, server tests, client, README, security review) listing the files to change, the risks and the commands it would run, and only built after I approved it. It then implemented each task, committed them on a separate branch, ran the tests, and had its Security Reviewer check the new unauthenticated endpoint.
- **What I verified myself:** Before approving, I read the plan and checked that the cleanup job can only match users with `isGuest: true`, that the demo endpoint has its own rate limit, and that no dependencies were added. After the build I ran the server and client tests myself (51 server tests pass). A scripted browser run (Playwright) also checked the demo flow, the guest banner, the rate limit (the 21st request in an hour gets a 429) and that my own account's data was unaffected; it found that the "Create a real account" link landed on the login page instead of the register page, which I then had fixed and re-checked. A second check found that a guest who typed a wrong password on the login page was signed out of the demo, because the client treated every 401 as an expired session; I had that fixed so failed login, register and demo requests no longer log anyone out, and re-checked that expired tokens still do. I chose not to act on three low-severity review findings: guests keep working until the next hourly cleanup (documented as a limitation), a bcrypt hash is computed per demo request (capped by the 20-per-hour limit), and `trust proxy` is not set (already listed as a limitation).
- **Outcome:** `POST /api/auth/demo`, hourly cleanup of expired guests, a demo button and banner in the client, four new tests, and README updates.

