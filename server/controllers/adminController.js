const { parse } = require('csv-parse/sync');
const User = require('../models/User');
const Group = require('../models/Group');
const Task = require('../models/Task');
const Submission = require('../models/Submission');
const Meeting = require('../models/Meeting');
const { notifyUsers } = require('../services/notificationService');

const AVATAR_COLORS = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#7c3aed', '#e11d48'];

async function getOverview(req, res, next) {
  try {
    const [
      totalStudents,
      activeStudents,
      totalFaculty,
      activeFaculty,
      totalGroups,
      verifiedGroups,
      pendingGroups,
      totalTasks,
      pendingProposals,
      submissions,
      upcomingMeetings,
      departmentStats,
    ] = await Promise.all([
      User.countDocuments({ role: 'Student' }),
      User.countDocuments({ role: 'Student', isActive: true }),
      User.countDocuments({ role: 'Staff' }),
      User.countDocuments({ role: 'Staff', isActive: true }),
      Group.countDocuments(),
      Group.countDocuments({ status: 'Verified' }),
      Group.countDocuments({ status: 'Pending Verification' }),
      Task.countDocuments({ proposalStatus: { $in: ['Active', 'Approved'] } }),
      Task.countDocuments({ pathType: 'Student-Proposed', proposalStatus: 'Pending Review' }),
      Submission.find().select('status marks'),
      Meeting.countDocuments({ scheduledAt: { $gte: new Date() }, status: { $ne: 'Cancelled' } }),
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

    const totalSubmissions = submissions.length;
    const completedSubmissions = submissions.filter((s) =>
      ['Submitted', 'Late Submitted', 'Evaluated'].includes(s.status)
    ).length;
    const submissionRatio = totalSubmissions > 0 ? Math.round((completedSubmissions / totalSubmissions) * 100) : 0;

    res.json({
      overview: {
        totalStudents,
        activeStudents,
        totalFaculty,
        activeFaculty,
        totalGroups,
        verifiedGroups,
        pendingGroups,
        ongoingProjects: totalTasks,
        pendingProposals,
        totalSubmissions,
        completedSubmissions,
        submissionRatio,
        upcomingMeetings,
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
      .populate('assignedMentor', 'name email department')
      .sort({ createdAt: -1 });

    res.json({ users });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const { name, email, password, role, department, rollNumber, employeeId, batch, designation, assignedMentor } = req.body;
    const user = await User.create({
      name,
      email,
      password: password || 'Portal@123',
      role,
      department,
      rollNumber: role === 'Student' ? rollNumber : undefined,
      employeeId: role !== 'Student' ? employeeId : undefined,
      batch: batch || '2026-A',
      designation: designation || (role === 'Staff' ? 'Faculty Mentor' : 'Undergraduate'),
      assignedMentor: assignedMentor || null,
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    });

    const populated = await User.findById(user._id).select('-password').populate('assignedMentor', 'name email');
    res.status(201).json({ user: populated });
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const updates = { ...req.body };
    delete updates.password;

    const user = await User.findByIdAndUpdate(id, updates, { new: true, runValidators: true })
      .select('-password')
      .populate('assignedMentor', 'name email department');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.json({ user });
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
    user.isActive = !user.isActive;
    await user.save();
    res.json({ user });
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
        const user = await User.create({
          name,
          email,
          password: row.password || 'Portal@123',
          role,
          department,
          rollNumber: row.rollNumber || undefined,
          employeeId: row.employeeId || undefined,
          batch: row.batch || '2026-A',
          designation: row.designation || (role === 'Staff' ? 'Assistant Professor' : 'Student'),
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

    let filter = { role: 'Student' };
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
