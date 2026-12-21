// Full-flow integration tests. They spin up an in-memory MongoDB via
// mongodb-memory-server (downloads a MongoDB binary on first run).
process.env.NODE_ENV = 'test';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const Card = require('../src/models/Card');
const ReviewLog = require('../src/models/ReviewLog');
const User = require('../src/models/User');
const Deck = require('../src/models/Deck');
const { cleanupExpiredGuests } = require('../src/services/guestCleanup');

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  // The MongoDB driver loads 'os' with a dynamic import(), which Jest's sandbox
  // does not support, so pass the module in directly.
  await mongoose.connect(mongod.getUri(), { runtimeAdapters: { os: require('os') } });
  await mongoose.syncIndexes(); // make sure unique indexes exist before tests
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
});

async function signup(email = 'asha@example.com') {
  const res = await request(app).post('/api/auth/register').send({ name: 'Asha', email, password: 'Passw0rd123' });
  expect(res.status).toBe(201);
  return { token: res.body.token, auth: { Authorization: `Bearer ${res.body.token}` } };
}

async function makeDeck(auth, name = 'Networking') {
  const res = await request(app).post('/api/decks').set(auth).send({ name });
  expect(res.status).toBe(201);
  return res.body.deck;
}

async function makeCard(auth, deckId, front = 'What is TCP?', back = 'A reliable transport protocol') {
  const res = await request(app).post(`/api/decks/${deckId}/cards`).set(auth).send({ front, back, tags: ['Net', 'net'] });
  expect(res.status).toBe(201);
  return res.body.card;
}

describe('auth', () => {
  test('register, login and /me', async () => {
    const { token } = await signup();
    const login = await request(app).post('/api/auth/login').send({ email: 'ASHA@example.com', password: 'Passw0rd123' });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe('asha@example.com');
    expect(login.body.user.passwordHash).toBeUndefined();

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.name).toBe('Asha');
  });

  test('duplicate email -> 409', async () => {
    await signup();
    const res = await request(app).post('/api/auth/register').send({ name: 'Other', email: 'asha@example.com', password: 'Passw0rd123' });
    expect(res.status).toBe(409);
  });

  test('wrong password and unknown email give the same 401', async () => {
    await signup();
    const wrong = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'nope12345' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'nope12345' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });
});

describe('decks and cards', () => {
  test('deck CRUD with card and due counts', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    await makeCard(auth, deck._id);

    const list = await request(app).get('/api/decks').set(auth);
    expect(list.body.decks).toHaveLength(1);
    expect(list.body.decks[0]).toMatchObject({ name: 'Networking', cardCount: 1, dueCount: 1 });

    const patch = await request(app).patch(`/api/decks/${deck._id}`).set(auth).send({ description: 'CN exam' });
    expect(patch.body.deck.description).toBe('CN exam');

    const del = await request(app).delete(`/api/decks/${deck._id}`).set(auth);
    expect(del.status).toBe(204);
    expect(await Card.countDocuments()).toBe(0); // cascade
  });

  test('validation: duplicate deck name, empty patch, bad id, blank card', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    expect((await request(app).post('/api/decks').set(auth).send({ name: 'Networking' })).status).toBe(409);
    expect((await request(app).patch(`/api/decks/${deck._id}`).set(auth).send({})).status).toBe(400);
    expect((await request(app).get('/api/decks/123').set(auth)).status).toBe(400);
    expect((await request(app).post(`/api/decks/${deck._id}/cards`).set(auth).send({ front: ' ', back: 'x' })).status).toBe(400);
  });

  test('tags are lowercased and de-duplicated; search works', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);
    expect(card.tags).toEqual(['net']);

    const hit = await request(app).get(`/api/decks/${deck._id}/cards?q=tcp`).set(auth);
    expect(hit.body.cards).toHaveLength(1);
    const miss = await request(app).get(`/api/decks/${deck._id}/cards?q=udp`).set(auth);
    expect(miss.body.cards).toHaveLength(0);
    // regex characters in the query must not crash the server
    expect((await request(app).get(`/api/decks/${deck._id}/cards?q=(`).set(auth)).status).toBe(200);
  });

  test('bulk create and edit/delete a card', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const bulk = await request(app)
      .post(`/api/decks/${deck._id}/cards/bulk`)
      .set(auth)
      .send({ cards: [{ front: 'a', back: 'b' }, { front: 'c', back: 'd' }] });
    expect(bulk.status).toBe(201);
    expect(bulk.body.created).toBe(2);

    const id = bulk.body.cards[0]._id;
    const edit = await request(app).patch(`/api/cards/${id}`).set(auth).send({ back: 'changed' });
    expect(edit.body.card.back).toBe('changed');
    expect((await request(app).delete(`/api/cards/${id}`).set(auth)).status).toBe(204);
    expect((await request(app).delete(`/api/cards/${id}`).set(auth)).status).toBe(404);
  });

  test("users cannot see or touch each other's data", async () => {
    const alice = await signup('alice@example.com');
    const bob = await signup('bob@example.com');
    const deck = await makeDeck(alice.auth);
    const card = await makeCard(alice.auth, deck._id);

    expect((await request(app).get(`/api/decks/${deck._id}`).set(bob.auth)).status).toBe(404);
    expect((await request(app).post(`/api/decks/${deck._id}/cards`).set(bob.auth).send({ front: 'x', back: 'y' })).status).toBe(404);
    expect((await request(app).patch(`/api/cards/${card._id}`).set(bob.auth).send({ front: 'hax' })).status).toBe(404);
    expect((await request(app).post(`/api/review/${card._id}`).set(bob.auth).send({ rating: 'good' })).status).toBe(404);
    expect((await request(app).delete(`/api/decks/${deck._id}`).set(bob.auth)).status).toBe(404);
    expect((await request(app).get('/api/decks').set(bob.auth)).body.decks).toHaveLength(0);
  });
});

describe('review flow', () => {
  test('new cards are due; reviewing schedules them into the future', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);

    const queue = await request(app).get(`/api/review/queue?deckId=${deck._id}`).set(auth);
    expect(queue.body.totalDue).toBe(1);

    const res = await request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'good' });
    expect(res.status).toBe(200);
    expect(res.body.card.interval).toBe(1);
    expect(new Date(res.body.card.dueAt).getTime()).toBeGreaterThan(Date.now());

    const after = await request(app).get('/api/review/queue').set(auth);
    expect(after.body.totalDue).toBe(0);
  });

  test('invalid rating -> 400', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);
    const res = await request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'meh' });
    expect(res.status).toBe(400);
  });

  test('"again" brings a learned card back after one day', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);
    // Make the card due again between ratings, as if the interval had passed.
    const makeDue = () => Card.updateOne({ _id: card._id }, { dueAt: new Date(Date.now() - 1000) });
    expect((await request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'good' })).status).toBe(200);
    await makeDue();
    expect((await request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'easy' })).status).toBe(200);
    await makeDue();
    const res = await request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'again' });
    expect(res.status).toBe(200);
    expect(res.body.card.interval).toBe(1);
    expect(res.body.card.lapses).toBe(1);
  });

  test('queue respects limit and validates query', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    for (let i = 0; i < 3; i++) await makeCard(auth, deck._id, `q${i}`, `a${i}`);
    const q = await request(app).get('/api/review/queue?limit=2').set(auth);
    expect(q.body.cards).toHaveLength(2);
    expect(q.body.totalDue).toBe(3);
    expect((await request(app).get('/api/review/queue?limit=0').set(auth)).status).toBe(400);
  });

  test('two simultaneous reviews of one card: one 200, one 409, one log', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);
    const post = () => request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'good' });

    const results = await Promise.all([post(), post()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await ReviewLog.countDocuments({ card: card._id })).toBe(1);
  });

  test('reviewing a card again before it is due -> 409', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);
    const post = () => request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'good' });

    expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(409);
    const stored = await Card.findById(card._id);
    expect(stored.interval).toBe(1);
    expect(stored.repetitions).toBe(1);
  });

  test('deck with no due cards: empty queue, review -> 409, nothing changes', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);
    const other = await makeDeck(auth, 'Biology');
    await makeCard(auth, other._id, 'What is DNA?', 'Genetic material');
    expect((await request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'good' })).status).toBe(200);

    const queue = await request(app).get(`/api/review/queue?deckId=${deck._id}`).set(auth);
    expect(queue.status).toBe(200);
    expect(queue.body).toMatchObject({ cards: [], totalDue: 0 });
    expect((await request(app).post(`/api/review/${card._id}`).set(auth).send({ rating: 'good' })).status).toBe(409);
    const stored = await Card.findById(card._id);
    expect(stored.interval).toBe(1);
    expect(stored.repetitions).toBe(1);
    expect(await ReviewLog.countDocuments({ card: card._id })).toBe(1);
    // a different deck with a due card is unaffected
    expect((await request(app).get(`/api/review/queue?deckId=${other._id}`).set(auth)).body.totalDue).toBe(1);
  });

  test('missing, null, wrong-case and numeric rating -> 400, card untouched', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const card = await makeCard(auth, deck._id);
    for (const body of [{}, { rating: null }, { rating: 'GOOD' }, { rating: 3 }]) {
      const res = await request(app).post(`/api/review/${card._id}`).set(auth).send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe('Validation failed');
      expect(res.body.error.details.map((d) => d.field)).toContain('rating');
    }
    const stored = await Card.findById(card._id);
    expect(stored.repetitions).toBe(0);
    expect(stored.lastReviewedAt).toBeNull();
    expect(await ReviewLog.countDocuments()).toBe(0);
  });
});

describe('stats', () => {
  test('counts reviews, streak and retention', async () => {
    const { auth } = await signup();
    const deck = await makeDeck(auth);
    const c1 = await makeCard(auth, deck._id, 'one', 'uno');
    const c2 = await makeCard(auth, deck._id, 'two', 'dos');
    await request(app).post(`/api/review/${c1._id}`).set(auth).send({ rating: 'good' });
    await request(app).post(`/api/review/${c2._id}`).set(auth).send({ rating: 'again' });

    const res = await request(app).get('/api/stats?tzOffset=-330').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      totalDecks: 1,
      totalCards: 2,
      reviewedToday: 2,
      streak: 1,
      retention30d: 50,
    });
    expect(res.body.last7Days).toHaveLength(7);
    expect(res.body.last7Days[6].count).toBe(2);
  });

  test('empty account returns zeros and null retention', async () => {
    const { auth } = await signup();
    const res = await request(app).get('/api/stats').set(auth);
    expect(res.body).toMatchObject({ totalCards: 0, dueNow: 0, streak: 0, retention30d: null });
  });
});

describe('demo mode', () => {
  async function demo() {
    const res = await request(app).post('/api/auth/demo');
    expect(res.status).toBe(201);
    return { user: res.body.user, auth: { Authorization: `Bearer ${res.body.token}` } };
  }

  test('POST /api/auth/demo returns 201 and a working token', async () => {
    const res = await request(app).post('/api/auth/demo');
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ name: 'Demo Guest', isGuest: true });
    expect(res.body.user.email).toMatch(/^guest-[0-9a-f]+@demo\.recall\.local$/);
    const decks = await request(app).get('/api/decks').set('Authorization', `Bearer ${res.body.token}`);
    expect(decks.status).toBe(200);
  });

  test('guest sees one deck with 12 cards', async () => {
    const { auth } = await demo();
    const res = await request(app).get('/api/decks').set(auth);
    expect(res.body.decks).toHaveLength(1);
    expect(res.body.decks[0]).toMatchObject({ name: 'Computer Networks', cardCount: 12, dueCount: 12 });
  });

  test('/me shows isGuest true for a guest and false for a normal user', async () => {
    const guest = await demo();
    expect((await request(app).get('/api/auth/me').set(guest.auth)).body.user.isGuest).toBe(true);
    const normal = await signup();
    expect((await request(app).get('/api/auth/me').set(normal.auth)).body.user.isGuest).toBe(false);
  });

  test('cleanup removes expired guests and their data, keeps others', async () => {
    const past = new Date(Date.now() - 1000);
    // Normal user with a deck, card and review; expiresAt set too, to prove isGuest guards it.
    const normal = await signup('normal@example.com');
    const deck = await makeDeck(normal.auth);
    const card = await makeCard(normal.auth, deck._id);
    await request(app).post(`/api/review/${card._id}`).set(normal.auth).send({ rating: 'good' });
    await User.updateOne({ email: 'normal@example.com' }, { expiresAt: past });

    const expired = await demo();
    const [first] = (await request(app).get('/api/review/queue?limit=1').set(expired.auth)).body.cards;
    await request(app).post(`/api/review/${first._id}`).set(expired.auth).send({ rating: 'good' });
    await User.updateOne({ _id: expired.user.id }, { expiresAt: past });
    const fresh = await demo();

    expect(await cleanupExpiredGuests()).toBe(1);

    const gone = expired.user.id;
    expect(await User.exists({ _id: gone })).toBeNull();
    expect(await Deck.countDocuments({ owner: gone })).toBe(0);
    expect(await Card.countDocuments({ owner: gone })).toBe(0);
    expect(await ReviewLog.countDocuments({ owner: gone })).toBe(0);
    expect((await request(app).get('/api/decks').set(expired.auth)).status).toBe(401);

    expect((await request(app).get('/api/decks').set(normal.auth)).body.decks).toMatchObject([{ cardCount: 1 }]);
    expect(await ReviewLog.countDocuments({ card: card._id })).toBe(1);
    expect((await request(app).get('/api/decks').set(fresh.auth)).body.decks).toMatchObject([{ cardCount: 12 }]);
  });
});
