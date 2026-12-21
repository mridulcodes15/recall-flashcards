const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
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

const publicUser = (u) => ({ id: u._id.toString(), name: u.name, email: u.email });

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

router.get('/me', auth, (req, res) => res.json({ user: req.user }));

module.exports = router;
