const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAuthToken } = require('../utils/token');

const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required. Missing bearer token.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiError(401, 'Authentication required. Invalid token format.');
  }

  let decoded;
  try {
    decoded = verifyAuthToken(token);
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired authentication token.');
  }

  const user = await User.findById(decoded.id).select('_id name email role createdAt');
  if (!user) {
    throw new ApiError(401, 'Account associated with this token no longer exists.');
  }

  req.user = user;
  next();
});

module.exports = { protect };
