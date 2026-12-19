const Task = require('../models/Task');
const Group = require('../models/Group');
const Submission = require('../models/Submission');
const User = require('../models/User');
const { persistUploadedFiles } = require('../services/storageService');
const { analyzeProblemStatement } = require('../services/aiService');
const { notifyUsers } = require('../services/notificationService');

const POPULATE_TASK = [
  { path: 'createdBy', select: 'name email role department' },
  { path: 'assignedStaff', select: 'name email department designation' },
  { path: 'assignedStudents', select: 'name email rollNumber batch' },
  { path: 'assignedGroups', select: 'name department status members', populate: { path: 'members', select: 'name email' } },
];

async function ensureSubmissionTrackersForTask(task) {
  if (!['Active', 'Approved'].includes(task.proposalStatus)) return;

  if (task.mode === 'Independent' && Array.isArray(task.assignedStudents)) {
    for (const studentId of task.assignedStudents) {
      await Submission.updateOne(
        { task: task._id, student: studentId },
        { $setOnInsert: { task: task._id, student: studentId, status: 'Pending' } },
        { upsert: true }
      );
    }
  } else if (task.mode === 'Group' && Array.isArray(task.assignedGroups)) {
    for (const groupId of task.assignedGroups) {
      await Submission.updateOne(
        { task: task._id, group: groupId },
        { $setOnInsert: { task: task._id, group: groupId, status: 'Pending' } },
        { upsert: true }
      );
    }
  }
}

async function listTasks(req, res, next) {
  try {
    const { pathType, proposalStatus, mode, department } = req.query;
    const filter = {};
    if (pathType && pathType !== 'All') filter.pathType = pathType;
    if (proposalStatus && proposalStatus !== 'All') filter.proposalStatus = proposalStatus;
    if (mode && mode !== 'All') filter.mode = mode;
    if (department && department !== 'All') filter.department = department;

    if (req.user.role === 'Staff') {
      // Strict isolation: Teacher sees ONLY tasks they created, review, or linked to groups they guide
      const myGroups = await Group.find({ mentor: req.user._id }).select('_id');
      const myGroupIds = myGroups.map((g) => g._id);
      filter.$or = [
        { createdBy: req.user._id },
        { assignedStaff: req.user._id },
        { assignedGroups: { $in: myGroupIds } },
      ];
    } else if (req.user.role === 'Student') {
      const studentGroups = await Group.find({ members: req.user._id }).select('_id');
      const groupIds = studentGroups.map((g) => g._id);

      filter.$or = [
        {
          proposalStatus: { $in: ['Active', 'Approved'] },
          assignedStudents: req.user._id,
        },
        {
          proposalStatus: { $in: ['Active', 'Approved'] },
          assignedGroups: { $in: groupIds },
        },
        {
          pathType: 'Student-Proposed',
          createdBy: req.user._id,
        },
        {
          pathType: 'Student-Proposed',
          assignedGroups: { $in: groupIds },
        },
      ];
    }

    const tasks = await Task.find(filter).populate(POPULATE_TASK).sort({ createdAt: -1 });
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
}

function parseArrayField(val) {
  if (Array.isArray(val)) return val.filter(Boolean);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch (_e) {
      return val
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

async function createTask(req, res, next) {
  try {
    const isStaffOrAdmin = ['Admin', 'Staff'].includes(req.user.role);
    const {
      title,
      description,
      domain,
      objectives,
      mode = 'Group',
      assignedStaff,
      assignedStudents = [],
      assignedGroups = [],
      department,
      deadline,
      maxMarks = 100,
    } = req.body;

    let studentList = parseArrayField(assignedStudents);
    let groupList = parseArrayField(assignedGroups);
    const objectiveList = parseArrayField(objectives);

    const attachments = await persistUploadedFiles(req.files || [], 'tasks');

    if (!isStaffOrAdmin) {
      // Path 2: Student-Proposed Problem Statement
      if (mode === 'Independent' && studentList.length === 0) {
        studentList = [req.user._id];
      }
      if (mode === 'Group' && groupList.length === 0) {
        const myGroup = await Group.findOne({ members: req.user._id, status: 'Verified' });
        if (!myGroup) {
          return res.status(400).json({ message: 'You need a Verified Group to propose a Group problem statement.' });
        }
        groupList = [myGroup._id];
      }
      if (mode === 'Group' && groupList.length > 0 && !assignedStaff) {
        const grp = await Group.findById(groupList[0]).select('mentor');
        if (grp?.mentor) req.body.assignedStaff = grp.mentor;
      }
    }

    const pathType = isStaffOrAdmin ? 'Staff-Assigned' : 'Student-Proposed';
    const proposalStatus = isStaffOrAdmin ? 'Active' : 'Pending Review';
    let reviewerId = isStaffOrAdmin ? req.user._id : assignedStaff || req.user.assignedMentor || null;
    if (!isStaffOrAdmin && mode === 'Group' && groupList.length > 0 && !assignedStaff) {
      const grp = await Group.findById(groupList[0]).select('mentor');
      if (grp?.mentor) reviewerId = grp.mentor;
    }

    const task = await Task.create({
      title,
      description,
      domain: domain || 'Software Engineering',
      objectives: objectiveList,
      pathType,
      mode,
      proposalStatus,
      createdBy: req.user._id,
      assignedStaff: reviewerId,
      assignedStudents: mode === 'Independent' ? studentList : [],
      assignedGroups: mode === 'Group' ? groupList : [],
      department: department || req.user.department,
      deadline: deadline || new Date(Date.now() + 14 * 86400000),
      maxMarks: Number(maxMarks) || 100,
      attachments,
    });

    await ensureSubmissionTrackersForTask(task);

    if (isStaffOrAdmin) {
      let recipientIds = [...studentList];
      if (mode === 'Group' && groupList.length > 0) {
        const groups = await Group.find({ _id: { $in: groupList } }).select('members');
        groups.forEach((g) => recipientIds.push(...g.members));
      }
      await notifyUsers({
        recipients: recipientIds,
        sender: req.user._id,
        type: 'TASK',
        title: 'New Problem Statement Assigned',
        message: `${req.user.name} assigned "${task.title}" (Due: ${new Date(task.deadline).toLocaleDateString()}).`,
        link: '/tasks',
      });
    } else {
      const staffTargets = reviewerId
        ? [reviewerId]
        : (await User.find({ role: 'Staff', department: task.department, isActive: true }).select('_id')).map((u) => u._id);

      await notifyUsers({
        recipients: staffTargets,
        sender: req.user._id,
        type: 'PROPOSAL',
        title: 'New Student Proposal Submitted',
        message: `${req.user.name} proposed "${task.title}" for review.`,
        link: '/tasks',
      });
    }

    const populated = await Task.findById(task._id).populate(POPULATE_TASK);
    res.status(201).json({ task: populated });
  } catch (err) {
    next(err);
  }
}

async function updateTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const isOwnerStudent = req.user.role === 'Student' && task.createdBy.toString() === req.user._id.toString();
    const isStaffOrAdmin = ['Admin', 'Staff'].includes(req.user.role);

    if (!isOwnerStudent && !isStaffOrAdmin) {
      return res.status(403).json({ message: 'Not authorized to modify this problem statement.' });
    }

    if (isOwnerStudent && !['Pending Review', 'Needs Revision'].includes(task.proposalStatus)) {
      return res.status(400).json({ message: 'Approved or rejected proposals can no longer be edited by students.' });
    }

    const { title, description, domain, deadline, maxMarks, objectives } = req.body;
    if (title) task.title = title;
    if (description) task.description = description;
    if (domain) task.domain = domain;
    if (deadline) task.deadline = deadline;
    if (maxMarks && isStaffOrAdmin) task.maxMarks = Number(maxMarks);
    if (objectives !== undefined) {
      task.objectives = parseArrayField(objectives);
    }

    if (req.files && req.files.length > 0) {
      const newFiles = await persistUploadedFiles(req.files, 'tasks');
      task.attachments.push(...newFiles);
    }

    if (isOwnerStudent) {
      task.proposalStatus = 'Pending Review';
      if (task.assignedStaff) {
        await notifyUsers({
          recipients: [task.assignedStaff],
          sender: req.user._id,
          type: 'PROPOSAL',
          title: 'Revised Proposal Resubmitted',
          message: `${req.user.name} updated and resubmitted "${task.title}" for approval.`,
          link: '/tasks',
        });
      }
    }

    await task.save();
    await ensureSubmissionTrackersForTask(task);

    const populated = await Task.findById(task._id).populate(POPULATE_TASK);
    res.json({ task: populated });
  } catch (err) {
    next(err);
  }
}

async function reviewProposal(req, res, next) {
  try {
    const { action, reviewFeedback, deadline, maxMarks } = req.body; // 'approve' | 'request-edits' | 'reject'
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Proposal not found.' });

    if (action === 'approve') {
      task.proposalStatus = 'Approved';
    } else if (action === 'request-edits') {
      task.proposalStatus = 'Needs Revision';
    } else if (action === 'reject') {
      task.proposalStatus = 'Rejected';
    } else {
      return res.status(400).json({ message: 'Invalid review action.' });
    }

    if (reviewFeedback !== undefined) task.reviewFeedback = reviewFeedback;
    if (deadline) task.deadline = deadline;
    if (maxMarks) task.maxMarks = Number(maxMarks);
    task.assignedStaff = task.assignedStaff || req.user._id;

    await task.save();
    await ensureSubmissionTrackersForTask(task);

    const recipients = [task.createdBy, ...task.assignedStudents];
    if (task.assignedGroups.length > 0) {
      const groups = await Group.find({ _id: { $in: task.assignedGroups } }).select('members');
      groups.forEach((g) => recipients.push(...g.members));
    }

    await notifyUsers({
      recipients,
      sender: req.user._id,
      type: 'PROPOSAL',
      title: `Proposal ${task.proposalStatus}`,
      message: `${req.user.name} marked "${task.title}" as ${task.proposalStatus}.${reviewFeedback ? ` Note: ${reviewFeedback}` : ''}`,
      link: '/tasks',
    });

    const populated = await Task.findById(task._id).populate(POPULATE_TASK);
    res.json({ task: populated });
  } catch (err) {
    next(err);
  }
}

async function analyzeTaskWithAI(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const analysis = await analyzeProblemStatement({
      title: task.title,
      description: task.description,
      domain: task.domain,
      mode: task.mode,
    });

    task.aiAnalysis = analysis;
    await task.save();

    const populated = await Task.findById(task._id).populate(POPULATE_TASK);
    res.json({ task: populated, analysis });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listTasks,
  createTask,
  updateTask,
  reviewProposal,
  analyzeTaskWithAI,
  ensureSubmissionTrackersForTask,
};
