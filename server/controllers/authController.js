const User = require('../models/User');
const Classroom = require('../models/Classroom');
const Group = require('../models/Group');
const { signToken, enforceInactivityPolicy } = require('../middleware/auth');

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+password')
      .populate('assignedMentor', 'name email department designation subjects assignedCohorts employeeId');

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const policy = await enforceInactivityPolicy(user);
    if (policy.blocked) {
      return res.status(403).json({ message: policy.message });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Your account has been deactivated. Contact Admin.' });
    }

    const isMatch = await user.comparePassword(String(password).trim());
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    user.lastActiveAt = new Date();
    if (user.role !== 'Student') {
      user.assignedMentor = null;
    }
    await user.save();

    const token = signToken(user);
    const safeUser = user.toObject();
    delete safeUser.password;
    if (safeUser.role !== 'Student') {
      safeUser.assignedMentor = null;
    }

    res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await User.updateOne({ _id: req.user._id }, { $set: { lastActiveAt: new Date() } });
    res.json({ message: 'Signed out cleanly.' });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user._id)
      .select('-password')
      .populate('assignedMentor', 'name email department designation subjects assignedCohorts employeeId');
    if (user && user.role !== 'Student') {
      user.assignedMentor = null;
    }
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

/**
 * Role-scoped directory with strict privacy & data isolation:
 * - Admin: full active user directory
 * - Staff: NEVER sees other teachers; only sees students in their own Classrooms, guided Groups, or assigned mentees
 * - Student: sees minimal Faculty Guide picker (name, dept, subjects only) OR peers in same department for group formation
 */
async function getDirectory(req, res, next) {
  try {
    const { role, department } = req.query;

    if (req.user.role === 'Admin') {
      const filter = { isActive: true };
      if (role) filter.role = role;
      if (department) filter.department = department;
      const users = await User.find(filter)
        .select('name email role department rollNumber employeeId batch designation subjects assignedCohorts avatarColor assignedMentor')
        .sort({ role: 1, name: 1 });
      return res.json({ users: users.map((u) => { const o = u.toObject(); if (o.role !== 'Student') o.assignedMentor = null; return o; }) });
    }

    if (req.user.role === 'Staff') {
      if (role === 'Staff') {
        // Strict privacy: Staff cannot view other teachers' directories
        return res.json({ users: [] });
      }
      // Return only students in this teacher's classrooms, guided groups, or assigned mentees
      const [myClassrooms, myGroups] = await Promise.all([
        Classroom.find({ teacher: req.user._id }).select('enrolledStudents'),
        Group.find({ mentor: req.user._id }).select('members'),
      ]);
      const studentIdSet = new Set();
      myClassrooms.forEach((c) => (c.enrolledStudents || []).forEach((id) => studentIdSet.add(id.toString())));
      myGroups.forEach((g) => (g.members || []).forEach((id) => studentIdSet.add(id.toString())));

      const students = await User.find({
        role: 'Student',
        isActive: true,
        $or: [{ _id: { $in: [...studentIdSet] } }, { assignedMentor: req.user._id }],
      })
        .select('name email role department rollNumber batch avatarColor')
        .sort({ name: 1 });

      return res.json({ users: students });
    }

    // Student role
    if (role === 'Staff') {
      // Minimal public Faculty Guide selection list (no emails, employeeIds, or private teacher data)
      const guides = await User.find({ role: 'Staff', isActive: true })
        .select('name department designation subjects')
        .sort({ name: 1 });
      return res.json({ users: guides });
    }

    // Peer selection for self-organized project group creation (same department)
    const peers = await User.find({
      role: 'Student',
      isActive: true,
      department: req.user.department,
    })
      .select('name rollNumber department batch avatarColor')
      .sort({ name: 1 });

    return res.json({ users: peers });
  } catch (err) {
    next(err);
  }
}

module.exports = { login, logout, getMe, getDirectory };
