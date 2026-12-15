const Submission = require('../models/Submission');
const Task = require('../models/Task');
const Group = require('../models/Group');
const { persistUploadedFiles } = require('../services/storageService');
const { notifyUsers } = require('../services/notificationService');
const { ensureSubmissionTrackersForTask } = require('./taskController');

const POPULATE_SUBMISSION = [
  { path: 'task', select: 'title mode pathType deadline maxMarks department proposalStatus assignedStaff createdBy assignedGroups' },
  { path: 'student', select: 'name email rollNumber department batch avatarColor' },
  { path: 'group', select: 'name department members', populate: { path: 'members', select: 'name email rollNumber' } },
  { path: 'versions.submittedBy', select: 'name email role' },
  { path: 'evaluatedBy', select: 'name email role' },
];

async function listSubmissions(req, res, next) {
  try {
    const { taskId, status } = req.query;

    // Sync trackers for active/approved tasks so live ratio is always accurate
    const taskQuery = { proposalStatus: { $in: ['Active', 'Approved'] } };
    if (taskId && taskId !== 'All') taskQuery._id = taskId;
    const activeTasks = await Task.find(taskQuery);
    for (const t of activeTasks) {
      await ensureSubmissionTrackersForTask(t);
    }

    const filter = {};
    if (taskId && taskId !== 'All') filter.task = taskId;
    if (status && status !== 'All') filter.status = status;

    if (req.user.role === 'Student') {
      const myGroups = await Group.find({ members: req.user._id }).select('_id');
      const groupIds = myGroups.map((g) => g._id);
      filter.$or = [{ student: req.user._id }, { group: { $in: groupIds } }];
    }

    const submissions = await Submission.find(filter)
      .populate(POPULATE_SUBMISSION)
      .sort({ updatedAt: -1 });

    // Compute live submission ratio metrics
    const totalCount = submissions.length;
    const submittedCount = submissions.filter((s) =>
      ['Submitted', 'Late Submitted', 'Evaluated'].includes(s.status) && s.versions.length > 0
    ).length;
    const evaluatedCount = submissions.filter((s) => s.status === 'Evaluated').length;
    const pendingCount = totalCount - submittedCount;

    res.json({
      submissions,
      stats: {
        totalCount,
        submittedCount,
        evaluatedCount,
        pendingCount,
        ratioPercent: totalCount > 0 ? Math.round((submittedCount / totalCount) * 100) : 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function uploadDeliverable(req, res, next) {
  try {
    const { taskId } = req.params;
    const { notes = '', groupId } = req.body;

    const task = await Task.findById(taskId);
    if (!task) return res.status(404).json({ message: 'Task not found.' });
    if (!['Active', 'Approved'].includes(task.proposalStatus)) {
      return res.status(400).json({ message: 'Deliverables can only be uploaded to Active or Approved tasks.' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'Please attach at least one deliverable file.' });
    }

    let submission = null;
    if (task.mode === 'Group') {
      const myGroups = await Group.find({
        _id: { $in: task.assignedGroups },
        members: req.user._id,
      });
      const targetGroup = groupId
        ? myGroups.find((g) => g._id.toString() === groupId)
        : myGroups[0];

      if (!targetGroup) {
        return res.status(403).json({ message: 'You are not a member of an assigned group for this task.' });
      }
      submission = await Submission.findOne({ task: task._id, group: targetGroup._id });
      if (!submission) {
        submission = new Submission({ task: task._id, group: targetGroup._id });
      }
    } else {
      const isAssigned = task.assignedStudents.some((s) => s.toString() === req.user._id.toString());
      if (!isAssigned && task.createdBy.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'You are not assigned to this independent task.' });
      }
      submission = await Submission.findOne({ task: task._id, student: req.user._id });
      if (!submission) {
        submission = new Submission({ task: task._id, student: req.user._id });
      }
    }

    const uploadedFiles = await persistUploadedFiles(req.files, 'submissions');
    const nextVersionNumber = (submission.versions?.length || 0) + 1;
    const now = new Date();
    const isLate = task.deadline && now > new Date(task.deadline);

    submission.versions.push({
      versionNumber: nextVersionNumber,
      files: uploadedFiles,
      notes,
      submittedBy: req.user._id,
      submittedAt: now,
    });
    submission.latestSubmittedAt = now;
    submission.status = isLate ? 'Late Submitted' : 'Submitted';
    submission.nonSubmissionReason = '';
    submission.nonSubmissionRemarks = '';

    await submission.save();

    const notifyTargets = [task.assignedStaff, task.createdBy].filter(Boolean);
    await notifyUsers({
      recipients: notifyTargets,
      sender: req.user._id,
      type: 'SUBMISSION',
      title: `Deliverable Uploaded (v${nextVersionNumber})`,
      message: `${req.user.name} submitted v${nextVersionNumber} for "${task.title}"${isLate ? ' (Late)' : ''}.`,
      link: '/submissions',
    });

    const populated = await Submission.findById(submission._id).populate(POPULATE_SUBMISSION);
    res.status(201).json({ submission: populated });
  } catch (err) {
    next(err);
  }
}

async function evaluateSubmission(req, res, next) {
  try {
    const { id } = req.params;
    const { marks, feedback = '', nonSubmissionReason = '', nonSubmissionRemarks = '' } = req.body;

    const submission = await Submission.findById(id).populate('task group student');
    if (!submission) return res.status(404).json({ message: 'Submission record not found.' });

    const maxMarks = submission.task?.maxMarks || 100;
    const hasSubmittedFiles = Array.isArray(submission.versions) && submission.versions.length > 0;
    const hasNumericMarks = marks !== undefined && marks !== null && marks !== '';

    if (hasNumericMarks) {
      const numericMarks = Number(marks);
      if (Number.isNaN(numericMarks) || numericMarks < 0 || numericMarks > maxMarks) {
        return res.status(400).json({ message: `Marks must be between 0 and ${maxMarks}.` });
      }
    }

    // Strict Non-Submitted "Reason Lock" Enforcement
    if (!hasSubmittedFiles) {
      const allowedReasons = ['Medical Problem', 'Academic Leave', 'Unexcused / Pending'];
      if (!allowedReasons.includes(nonSubmissionReason)) {
        return res.status(400).json({
          message:
            'Reason Lock active: Student has not submitted deliverables. Select a valid Non-Submission Reason (Medical Problem, Academic Leave, or Unexcused / Pending) before logging marks.',
        });
      }
      if (!nonSubmissionRemarks.trim()) {
        return res.status(400).json({
          message: 'Reason Lock active: Remarks explaining the non-submission reason are required before entering adjusted marks.',
        });
      }

      submission.nonSubmissionReason = nonSubmissionReason;
      submission.nonSubmissionRemarks = nonSubmissionRemarks.trim();
      submission.feedback = feedback.trim() || nonSubmissionRemarks.trim();
      submission.marks = hasNumericMarks ? Number(marks) : null;
      submission.status = hasNumericMarks ? 'Evaluated' : 'Non-Submitted';
    } else {
      if (!hasNumericMarks) {
        return res.status(400).json({ message: 'Marks are required when evaluating a submitted deliverable.' });
      }
      submission.marks = Number(marks);
      submission.feedback = feedback.trim();
      submission.nonSubmissionReason = '';
      submission.nonSubmissionRemarks = '';
      submission.status = 'Evaluated';
    }

    submission.evaluatedBy = req.user._id;
    submission.evaluatedAt = new Date();
    await submission.save();

    const recipients = [];
    if (submission.student) recipients.push(submission.student._id || submission.student);
    if (submission.group?.members) recipients.push(...submission.group.members);

    await notifyUsers({
      recipients,
      sender: req.user._id,
      type: 'EVALUATION',
      title: 'Submission Evaluated',
      message: `${req.user.name} evaluated "${submission.task?.title || 'Task'}"${
        submission.marks !== null ? ` — Score: ${submission.marks}/${maxMarks}` : ''
      }.`,
      link: '/submissions',
    });

    const populated = await Submission.findById(submission._id).populate(POPULATE_SUBMISSION);
    res.json({ submission: populated });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listSubmissions,
  uploadDeliverable,
  evaluateSubmission,
};
