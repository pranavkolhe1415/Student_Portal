const { parse } = require('csv-parse/sync');
const User = require('../models/User');
const Message = require('../models/Message');
const { notifyUsers } = require('../services/notificationService');

const AVATAR_COLORS = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#7c3aed', '#e11d48'];

function parseStringList(val) {
  if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
  if (typeof val === 'string') {
    return val
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function sanitizeUserResponse(doc) {
  if (!doc) return doc;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete obj.password;
  if (obj.role !== 'Student') {
    obj.assignedMentor = null;
  }
  return obj;
}

async function getOverview(req, res, next) {
  try {
    const [
      totalStudents,
      activeStudents,
      inactiveStudents,
      totalFaculty,
      activeFaculty,
      inactiveFaculty,
      unreadStaffMessages,
      recentUsers,
      departmentStats,
    ] = await Promise.all([
      User.countDocuments({ role: 'Student' }),
      User.countDocuments({ role: 'Student', isActive: true }),
      User.countDocuments({ role: 'Student', isActive: false }),
      User.countDocuments({ role: 'Staff' }),
      User.countDocuments({ role: 'Staff', isActive: true }),
      User.countDocuments({ role: 'Staff', isActive: false }),
      Message.countDocuments({ recipient: req.user._id, status: { $ne: 'read' } }),
      User.find({ role: { $in: ['Student', 'Staff', 'Admin'] } })
        .select('name email role department employeeId rollNumber isActive lastActiveAt createdAt updatedAt')
        .sort({ updatedAt: -1 })
        .limit(8),
      User.aggregate([
        { $match: { role: { $in: ['Student', 'Staff'] } } },
        {
          $group: {
            _id: '$department',
            students: { $sum: { $cond: [{ $eq: ['$role', 'Student'] }, 1, 0] } },
            staff: { $sum: { $cond: [{ $eq: ['$role', 'Staff'] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    res.json({
      overview: {
        totalStudents,
        activeStudents,
        inactiveStudents,
        totalFaculty,
        activeFaculty,
        inactiveFaculty,
        unreadStaffMessages,
        recentUsers,
        departmentStats,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const { q, role, department, batch, isActive } = req.query;
    const filter = {};
    if (role && role !== 'All') filter.role = role;
    if (department && department !== 'All') filter.department = department;
    if (batch && batch !== 'All') filter.batch = batch;
    if (isActive !== undefined && isActive !== 'All') filter.isActive = isActive === 'true';

    if (q && q.trim()) {
      const regex = new RegExp(q.trim(), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { rollNumber: regex }, { employeeId: regex }];
    }

    const users = await User.find(filter)
      .select('-password')
      .populate('assignedMentor', 'name email department subjects')
      .sort({ createdAt: -1 });

    res.json({ users: users.map(sanitizeUserResponse) });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const {
      name,
      email,
      password,
      initialPassword,
      role,
      department,
      rollNumber,
      employeeId,
      batch,
      designation,
      assignedMentor,
      subjects,
      assignedCohorts,
    } = req.body;

    const rawPassword = String(password || initialPassword || 'Portal@123').trim();
    if (rawPassword.length < 6) {
      return res.status(400).json({ message: 'Initial password must be at least 6 characters.' });
    }

    const isStudent = role === 'Student';
    const user = await User.create({
      name: String(name || '').trim(),
      email: String(email || '').toLowerCase().trim(),
      password: rawPassword,
      role,
      department: String(department || '').trim(),
      rollNumber: isStudent ? (rollNumber?.trim() || undefined) : undefined,
      employeeId: !isStudent ? (employeeId?.trim() || undefined) : undefined,
      batch: batch || '2026-A',
      designation: designation || (role === 'Staff' ? 'Faculty Mentor' : isStudent ? 'Undergraduate' : 'Administrator'),
      subjects: role === 'Staff' ? parseStringList(subjects) : [],
      assignedCohorts: role === 'Staff' ? parseStringList(assignedCohorts) : [],
      assignedMentor: isStudent ? (assignedMentor || null) : null,
      lastActiveAt: new Date(),
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    });

    const populated = await User.findById(user._id)
      .select('-password')
      .populate('assignedMentor', 'name email department subjects');
    res.status(201).json({ user: sanitizeUserResponse(populated) });
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await User.findById(id).select('+password');
    if (!existing) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const {
      name,
      email,
      password,
      initialPassword,
      role,
      department,
      rollNumber,
      employeeId,
      batch,
      designation,
      assignedMentor,
      subjects,
      assignedCohorts,
      isActive,
    } = req.body;

    const effectiveRole = role || existing.role;
    const isStudent = effectiveRole === 'Student';

    if (name !== undefined) existing.name = String(name).trim();
    if (email !== undefined) existing.email = String(email).toLowerCase().trim();
    if (role !== undefined) existing.role = role;
    if (department !== undefined) existing.department = String(department).trim();
    if (batch !== undefined) existing.batch = batch;
    if (designation !== undefined) existing.designation = designation;

    const newPwd = String(password || initialPassword || '').trim();
    if (newPwd) {
      if (newPwd.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters.' });
      }
      existing.password = newPwd;
    }

    if (!isStudent) {
      existing.assignedMentor = null;
      existing.rollNumber = undefined;
      if (employeeId !== undefined) {
        existing.employeeId = String(employeeId).trim() || undefined;
      }
      if (effectiveRole === 'Staff') {
        if (subjects !== undefined) existing.subjects = parseStringList(subjects);
        if (assignedCohorts !== undefined) existing.assignedCohorts = parseStringList(assignedCohorts);
      } else {
        existing.subjects = [];
        existing.assignedCohorts = [];
      }
    } else {
      existing.employeeId = undefined;
      existing.subjects = [];
      existing.assignedCohorts = [];
      if (rollNumber !== undefined) existing.rollNumber = String(rollNumber).trim() || undefined;
      if (assignedMentor !== undefined) existing.assignedMentor = assignedMentor || null;
    }

    if (isActive !== undefined) {
      if (isActive === true && !existing.isActive) {
        existing.lastActiveAt = new Date();
      }
      existing.isActive = Boolean(isActive);
    }

    await existing.save();

    const populated = await User.findById(existing._id)
      .select('-password')
      .populate('assignedMentor', 'name email department subjects');

    res.json({ user: sanitizeUserResponse(populated) });
  } catch (err) {
    next(err);
  }
}

async function toggleUserActive(req, res, next) {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot deactivate your own admin account.' });
    }

    const expectedWord = user.isActive ? 'deactivate' : 'activate';
    const confirmText = req.body?.confirmText;
    if (confirmText !== undefined && String(confirmText).trim().toLowerCase() !== expectedWord) {
      return res.status(400).json({
        message: `Confirmation failed. Please type "${expectedWord}" to proceed.`,
      });
    }

    user.isActive = !user.isActive;
    if (user.isActive) {
      user.lastActiveAt = new Date();
    }
    await user.save();

    const populated = await User.findById(user._id)
      .select('-password')
      .populate('assignedMentor', 'name email department subjects');
    res.json({ user: sanitizeUserResponse(populated) });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own admin account.' });
    }
    await User.deleteOne({ _id: user._id });
    res.json({ message: `User "${user.name}" deleted.`, deletedId: user._id });
  } catch (err) {
    next(err);
  }
}

async function bulkUploadCsv(req, res, next) {
  try {
    let csvText = req.body.csvText || '';
    if (req.file) {
      const fs = require('fs');
      csvText = req.file.buffer ? req.file.buffer.toString('utf8') : fs.readFileSync(req.file.path, 'utf8');
      if (req.file.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    }

    if (!csvText.trim()) {
      return res.status(400).json({ message: 'CSV file or CSV text content is required.' });
    }

    const records = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    let createdCount = 0;
    let skippedCount = 0;
    const errors = [];
    const createdUsers = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const email = (row.email || '').toLowerCase().trim();
      const name = (row.name || '').trim();
      const role = ['Admin', 'Staff', 'Student'].includes(row.role) ? row.role : 'Student';
      const department = (row.department || 'Computer Science').trim();

      if (!email || !name) {
        errors.push(`Row ${i + 2}: missing name or email`);
        skippedCount++;
        continue;
      }

      const existing = await User.findOne({ email });
      if (existing) {
        skippedCount++;
        continue;
      }

      try {
        const isStudent = role === 'Student';
        const user = await User.create({
          name,
          email,
          password: (row.password || 'Portal@123').trim(),
          role,
          department,
          rollNumber: isStudent ? (row.rollNumber || undefined) : undefined,
          employeeId: !isStudent ? (row.employeeId || undefined) : undefined,
          batch: row.batch || '2026-A',
          designation: row.designation || (role === 'Staff' ? 'Assistant Professor' : 'Student'),
          subjects: role === 'Staff' ? parseStringList(row.subjects) : [],
          assignedCohorts: role === 'Staff' ? parseStringList(row.assignedCohorts) : [],
          assignedMentor: null,
          lastActiveAt: new Date(),
          avatarColor: AVATAR_COLORS[i % AVATAR_COLORS.length],
        });
        createdCount++;
        createdUsers.push({ _id: user._id, name: user.name, email: user.email, role: user.role });
      } catch (rowErr) {
        errors.push(`Row ${i + 2} (${email}): ${rowErr.message}`);
        skippedCount++;
      }
    }

    res.status(201).json({
      message: `Processed ${records.length} CSV rows: ${createdCount} created, ${skippedCount} skipped.`,
      createdCount,
      skippedCount,
      errors,
      createdUsers,
    });
  } catch (err) {
    next(err);
  }
}

async function mapMentorToStudents(req, res, next) {
  try {
    const { mentorId, studentIds, department, batch } = req.body;
    const mentor = await User.findOne({ _id: mentorId, role: 'Staff', isActive: true });
    if (!mentor) {
      return res.status(404).json({ message: 'Active Staff mentor not found.' });
    }

    const filter = { role: 'Student' };
    if (Array.isArray(studentIds) && studentIds.length > 0) {
      filter._id = { $in: studentIds };
    } else if (department || batch) {
      if (department) filter.department = department;
      if (batch) filter.batch = batch;
    } else {
      return res.status(400).json({ message: 'Provide studentIds or department/batch cohort criteria.' });
    }

    const matchedStudents = await User.find(filter).select('_id name');
    if (matchedStudents.length === 0) {
      return res.status(404).json({ message: 'No matching students found for mapping.' });
    }

    await User.updateMany(filter, { $set: { assignedMentor: mentor._id } });

    await notifyUsers({
      recipients: matchedStudents.map((s) => s._id),
      sender: req.user._id,
      type: 'SYSTEM',
      title: 'Faculty Mentor Assigned',
      message: `${mentor.name} (${mentor.department}) has been assigned as your faculty mentor.`,
      link: '/groups',
    });

    await notifyUsers({
      recipients: [mentor._id],
      sender: req.user._id,
      type: 'SYSTEM',
      title: 'Cohort Mapping Updated',
      message: `You were mapped as mentor to ${matchedStudents.length} student(s).`,
      link: '/groups',
    });

    res.json({
      message: `Mapped ${mentor.name} to ${matchedStudents.length} student(s).`,
      mappedCount: matchedStudents.length,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  listUsers,
  createUser,
  updateUser,
  toggleUserActive,
  deleteUser,
  bulkUploadCsv,
  mapMentorToStudents,
};
