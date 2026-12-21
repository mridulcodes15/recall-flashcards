const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const auth = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.use(helmet());
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Slow down password guessing: 10 failed attempts per 15 minutes per IP, shared by
// login and register. Successful requests don't count. Disabled under test.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.env === 'test',
  handler: (req, res) =>
    res.status(429).json({ error: { message: 'Too many attempts, please try again later' } }),
});

// Each demo request creates a guest account and a seeded deck, so cap it per IP:
// 20 requests per hour, counting every request. Disabled under test.
const demoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.env === 'test',
  handler: (req, res) =>
    res.status(429).json({ error: { message: 'Too many demo accounts from this network, please try again later' } }),
});

app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
app.use('/api/auth/demo', demoLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/decks', auth, require('./routes/decks'));
app.use('/api/cards', auth, require('./routes/cards'));
app.use('/api/review', auth, require('./routes/review'));
app.use('/api/stats', auth, require('./routes/stats'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
