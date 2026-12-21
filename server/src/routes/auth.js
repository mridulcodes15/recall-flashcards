const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const Deck = require('../models/Deck');
const Card = require('../models/Card');
const demoDeck = require('../data/demoDeck');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { z } = require('../utils/schemas');

const router = express.Router();

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  email,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Password needs at least one letter')
    .regex(/\d/, 'Password needs at least one number')
    // bcrypt ignores bytes after 72, and characters like é or emoji use more than one byte
    .refine((p) => Buffer.byteLength(p) <= 72, 'Password must be at most 72 bytes'),
});

// Hash of a throwaway password, made once at startup with the same cost as real
// hashes. Login compares against it when the email is unknown, so both cases take
// about as long and response time doesn't reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required') });

const signToken = (user) =>
  jwt.sign({ sub: user._id.toString() }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });

const publicUser = (u) => ({ id: u._id.toString(), name: u.name, email: u.email, isGuest: Boolean(u.isGuest) });

const GUEST_TTL_MS = 24 * 60 * 60 * 1000;

router.post(
  '/register',
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.valid.body;
    if (await User.exists({ email })) throw new AppError(409, 'An account with this email already exists');

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash });
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  })
);

router.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.valid.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    // Always run bcrypt, and use the same message for unknown email and wrong password,
    // so emails can't be probed by the error text or by timing.
    const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
    if (!user || !ok) throw new AppError(401, 'Invalid email or password');
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

// "Try the demo": a throwaway guest account with a seeded deck, removed after 24h by
// services/guestCleanup.js. Rate limited in app.js.
router.post(
  '/demo',
  asyncHandler(async (req, res) => {
    // A real bcrypt hash of a random password nobody keeps, so the account can't be logged
    // into but /login still behaves normally (401) for this email.
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    const user = await User.create({
      name: 'Demo Guest',
      email: `guest-${crypto.randomBytes(16).toString('hex')}@demo.recall.local`,
      passwordHash,
      isGuest: true,
      expiresAt: new Date(Date.now() + GUEST_TTL_MS),
    });

    const deck = await Deck.create({ owner: user._id, name: demoDeck.name, description: demoDeck.description });
    await Card.insertMany(demoDeck.cards.map((c) => ({ ...c, owner: user._id, deck: deck._id })));

    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get('/me', auth, (req, res) => res.json({ user: req.user }));

module.exports = router;
