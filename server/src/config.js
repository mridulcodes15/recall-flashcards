require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV || 'development';
// The built-in fallback secret is only acceptable on a developer machine or in tests.
const allowDevSecret = env === 'development' || env === 'test';

const config = {
  env,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/recall',
  jwtSecret: process.env.JWT_SECRET || (allowDevSecret ? 'dev-only-secret-change-me' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};

if (!allowDevSecret && config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set to at least 32 characters outside development and test');
}

module.exports = config;
