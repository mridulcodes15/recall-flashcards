const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

module.exports = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError(401, 'Authentication required');

  // Only accept HS256, so a token can't choose a different algorithm. Throws on bad/expired tokens.
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  const user = await User.findById(payload.sub).select('_id name email isGuest');
  if (!user) throw new AppError(401, 'Account no longer exists');

  req.user = { id: user._id.toString(), name: user.name, email: user.email, isGuest: Boolean(user.isGuest) };
  next();
});
