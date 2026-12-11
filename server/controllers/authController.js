const User = require('../models/User');
const { signToken } = require('../middleware/auth');

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+password')
      .populate('assignedMentor', 'name email department designation');

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Your account has been deactivated. Contact Admin.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken(user);
    const safeUser = user.toObject();
    delete safeUser.password;

    res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user._id)
      .select('-password')
      .populate('assignedMentor', 'name email department designation');
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

async function getDirectory(req, res, next) {
  try {
    const { role, department } = req.query;
    const filter = { isActive: true };
    if (role) filter.role = role;
    if (department) filter.department = department;

    const users = await User.find(filter)
      .select('name email role department rollNumber employeeId batch designation avatarColor assignedMentor')
      .populate('assignedMentor', 'name email')
      .sort({ role: 1, name: 1 });

    res.json({ users });
  } catch (err) {
    next(err);
  }
}

module.exports = { login, getMe, getDirectory };
