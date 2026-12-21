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

## API overview

All routes except `/api/auth/register` and `/api/auth/login` need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/api/auth/register`, `/api/auth/login` | Create account / log in |
| GET | `/api/auth/me` | Current user |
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
- `api.test.js`: full flows against an in-memory MongoDB: register/login, deck and card CRUD, bulk import, search, cross-user isolation, review scheduling, stats

Server output (`cd server && npm test`):

```
> recall-server@1.0.0 test
> jest --runInBand


Test Suites: 3 passed, 3 total
Tests:       43 passed, 43 total
Snapshots:   0 total
Time:        10.259 s, estimated 179 s
Ran all test suites.
```

Client output (`cd client && npm test`):

```
> recall-client@0.0.0 test
> node --test test/*.test.js

✔ parses valid lines and skips invalid ones (2.185ms)
✔ empty input yields nothing (0.2674ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 458.9945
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

## Known limitations

- No password reset or email verification
- JWT is stored in `localStorage` (simple, but exposed to XSS; httpOnly cookies would be stronger)
- Reviews are not queued offline; each rating needs a network call
- Streaks use the browser's timezone offset at request time, so they can be off by a day around daylight-saving changes
- Single scheduling algorithm (SM-2); no per-deck daily limits or "learning steps"
- No pagination on the card list (fine for hundreds of cards, not tens of thousands)
- Rating a card saves the card and the review log as two separate writes, so a failure in between could skip a stats entry

## Code0 usage

> **TO FILL IN, in your own words and based on what you actually did.** The assessment asks for 3-5 real development activities where you used the Code0 VS Code extension. Do not copy this template text. For each activity, write:
>
> 1. **Task:** what you asked Code0 to do (e.g. "write tests for the review route")
> 2. **How it helped:** what it produced or sped up
> 3. **What I verified myself:** what you checked, ran, fixed or rejected
> 4. **Outcome:** what ended up in the repo

