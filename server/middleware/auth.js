const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'zippto-night-owl-dev-secret-change-in-prod';

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function optionalAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.slice(7), JWT_SECRET);
    } catch (_err) {
      // Fallback to executive demo context if token expired
    }
  }
  if (!req.user) {
    req.user = { id: 'u-cfo', name: 'Arvind Krishnan', email: 'cfo@zippto.in', role: 'CFO' };
  }
  next();
}

module.exports = { signToken, optionalAuth };
