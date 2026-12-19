const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'enterprise_student_portal_super_secret_key_change_in_prod';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function getInactivityLimitDays(role) {
  if (role === 'Student') return 5;
  if (role === 'Staff') return 10;
  return null;
}

/**
 * Checks whether a Student (>5 days) or Staff (>10 days) exceeded inactivity threshold.
 * Automatically sets isActive=false in MongoDB when breached.
 */
async function enforceInactivityPolicy(user) {
  const limitDays = getInactivityLimitDays(user.role);
  if (!limitDays || !user.lastActiveAt) {
    return { blocked: false };
  }

  const elapsedDays = (Date.now() - new Date(user.lastActiveAt).getTime()) / MS_PER_DAY;
  if (elapsedDays > limitDays) {
    if (user.isActive) {
      user.isActive = false;
      await User.updateOne({ _id: user._id }, { $set: { isActive: false } });
    }
    const msg =
      user.role === 'Student'
        ? 'Account inactive due to 5+ days of inactivity. Contact Admin for reactivation.'
        : 'Account inactive due to 10+ days of inactivity. Contact Admin for reactivation.';
    return { blocked: true, message: msg };
  }

  return { blocked: false };
}

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ message: 'Authentication required. Please sign in.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      return res.status(401).json({ message: 'User account no longer exists.' });
    }

    const policy = await enforceInactivityPolicy(user);
    if (policy.blocked) {
      return res.status(403).json({ message: policy.message });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Account is deactivated. Contact an administrator.' });
    }

    // Strict role field isolation on hydrated user object
    if (user.role !== 'Student') {
      user.assignedMentor = null;
    }

    // Throttled activity heartbeat (update DB if > 60s old)
    const lastMs = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
    if (Date.now() - lastMs > 60_000) {
      const now = new Date();
      user.lastActiveAt = now;
      User.updateOne({ _id: user._id }, { $set: { lastActiveAt: now } }).exec().catch(() => {});
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired session token.' });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied. Required role: ${roles.join(' or ')}.`,
      });
    }
    next();
  };
}

module.exports = { signToken, protect, authorize, enforceInactivityPolicy };
