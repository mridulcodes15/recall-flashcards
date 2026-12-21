const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');
const { startGuestCleanup } = require('./services/guestCleanup');

async function main() {
  await mongoose.connect(config.mongoUri);
  console.log('MongoDB connected');
  startGuestCleanup(); // at startup, then hourly
  const server = app.listen(config.port, (err) => {
    // Express 5 also calls this when listening fails (e.g. the port is in use).
    if (err) {
      console.error('Failed to start:', err.message);
      process.exit(1);
    }
    console.log(`API listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
