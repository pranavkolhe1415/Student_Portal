const Group = require('../models/Group');
const User = require('../models/User');
const Task = require('../models/Task');
const Submission = require('../models/Submission');
const Meeting = require('../models/Meeting');
const { notifyUsers } = require('../services/notificationService');

const POPULATE_GROUP = [
  { path: 'leader', select: 'name email rollNumber department batch avatarColor' },
  { path: 'members', select: 'name email rollNumber department batch avatarColor' },
  { path: 'invitedPeers', select: 'name email rollNumber department batch avatarColor' },
  { path: 'mentor', select: 'name email department designation subjects' },
  { path: 'verifiedBy', select: 'name email' },
];

async function generateUniqueGroupCode(department) {
  const deptCode = (department || 'PRJ').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'PR';
  for (let i = 0; i < 8; i++) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const code = `TY-${deptCode}-PRJ-2026-${rand}`;
    const exists = await Group.exists({ groupCode: code });
    if (!exists) return code;
  }
  return `TY-${deptCode}-PRJ-${Date.now().toString().slice(-4)}`;
}

async function attachLinkedTasks(groups = []) {
  if (!groups.length) return [];
  const groupIds = groups.map((g) => g._id);
  const tasks = await Task.find({
    assignedGroups: { $in: groupIds },
    proposalStatus: { $in: ['Active', 'Approved', 'Pending Review', 'Needs Revision'] },
  })
    .select('title domain mode deadline maxMarks proposalStatus assignedGroups assignedStaff')
    .populate('assignedStaff', 'name email subjects');

  const taskMap = new Map();
  tasks.forEach((t) => {
    (t.assignedGroups || []).forEach((gid) => {
      const key = gid.toString();
      if (!taskMap.has(key)) taskMap.set(key, []);
      taskMap.get(key).push({
        _id: t._id,
        title: t.title,
        domain: t.domain,
        mode: t.mode,
        deadline: t.deadline,
        maxMarks: t.maxMarks,
        proposalStatus: t.proposalStatus,
        assignedStaff: t.assignedStaff,
      });
    });
  });

  return groups.map((g) => {
    const obj = typeof g.toObject === 'function' ? g.toObject() : { ...g };
    obj.linkedTasks = taskMap.get(g._id.toString()) || [];
    return obj;
  });
}

async function listGroups(req, res, next) {
  try {
    const { status } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.status = status;

    if (req.user.role === 'Student') {
      filter.$or = [
        { leader: req.user._id },
        { members: req.user._id },
        { invitedPeers: req.user._id },
      ];
    } else if (req.user.role === 'Staff') {
      // Strict isolation: Teacher sees ONLY groups where they were selected as Faculty Guide
      filter.mentor = req.user._id;
    }

    const groups = await Group.find(filter).populate(POPULATE_GROUP).sort({ updatedAt: -1 });
    const enriched = await attachLinkedTasks(groups);
    res.json({ groups: enriched });
  } catch (err) {
    next(err);
  }
}

async function getGroupWorkspace(req, res, next) {
  try {
    const group = await Group.findById(req.params.id).populate(POPULATE_GROUP);
    if (!group) return res.status(404).json({ message: 'Group not found.' });

    const uid = req.user._id.toString();
    const isGuide = group.mentor && group.mentor._id.toString() === uid;
    const isMember =
      group.leader._id.toString() === uid ||
      group.members.some((m) => m._id.toString() === uid);

    if (req.user.role === 'Staff' && !isGuide) {
      return res.status(403).json({ message: 'Access denied. You are not the Faculty Guide for this group.' });
    }
    if (req.user.role === 'Student' && !isMember) {
      return res.status(403).json({ message: 'Access denied. You are not a member of this project group.' });
    }

    const tasks = await Task.find({ assignedGroups: group._id })
      .populate('createdBy', 'name role')
      .populate('assignedStaff', 'name email subjects')
      .sort({ createdAt: -1 });

    const taskIds = tasks.map((t) => t._id);
    const submissions = await Submission.find({ group: group._id, task: { $in: taskIds } })
      .populate('task', 'title deadline maxMarks mode')
      .populate('versions.submittedBy', 'name')
      .populate('evaluatedBy', 'name')
      .sort({ updatedAt: -1 });

    const meetings = await Meeting.find({ targetGroups: group._id })
      .populate('organizer', 'name email')
      .sort({ scheduledAt: 1 });

    res.json({ group, tasks, submissions, meetings });
  } catch (err) {
    next(err);
  }
}

async function createGroup(req, res, next) {
  try {
    const {
      name,
      subject = 'Capstone Project',
      description = '',
      department,
      batch,
      memberIds = [],
      invitedPeerIds = [],
      leaderId,
      mentorId,
      submitNow = true,
    } = req.body;

    const isStudent = req.user.role === 'Student';

    const uniqueMembers = new Set(
      isStudent
        ? [req.user._id.toString(), ...memberIds.map((id) => id.toString())]
        : memberIds.map((id) => id.toString())
    );

    if (uniqueMembers.size === 0) {
      return res.status(400).json({ message: 'Select at least one student member for the group.' });
    }

    const memberArr = [...uniqueMembers];
    const resolvedLeader = isStudent
      ? req.user._id
      : leaderId && uniqueMembers.has(leaderId.toString())
      ? leaderId
      : memberArr[0];

    const cleanInvites = invitedPeerIds
      .map((id) => id.toString())
      .filter((id) => !uniqueMembers.has(id));

    const resolvedMentor = isStudent ? (mentorId || req.user.assignedMentor || null) : req.user._id;
    if (!resolvedMentor) {
      return res.status(400).json({ message: 'Please select a Faculty Guide for your project group.' });
    }

    const resolvedDept = department || req.user.department;
    const groupCode = await generateUniqueGroupCode(resolvedDept);
    const status = isStudent ? (submitNow ? 'Pending Verification' : 'Draft') : 'Verified';

    const group = await Group.create({
      name: String(name || '').trim(),
      groupCode,
      subject: String(subject || 'Capstone Project').trim(),
      description: String(description || '').trim(),
      department: resolvedDept,
      batch: batch || req.user.batch,
      leader: resolvedLeader,
      members: memberArr,
      invitedPeers: cleanInvites,
      mentor: resolvedMentor,
      status,
      verifiedBy: status === 'Verified' ? req.user._id : null,
      verifiedAt: status === 'Verified' ? new Date() : null,
    });

    if (cleanInvites.length > 0) {
      await notifyUsers({
        recipients: cleanInvites,
        sender: req.user._id,
        type: 'GROUP',
        title: 'Project Group Invitation',
        message: `${req.user.name} invited you to join project group "${group.name}" (${group.groupCode}).`,
        link: '/groups',
      });
    }

    if (status === 'Pending Verification') {
      await notifyUsers({
        recipients: [resolvedMentor],
        sender: req.user._id,
        type: 'GROUP',
        title: 'Group Verification Request',
        message: `${req.user.name} selected you as Faculty Guide for "${group.name}" (${group.groupCode}).`,
        link: '/groups',
      });
    }

    const populated = await Group.findById(group._id).populate(POPULATE_GROUP);
    const [enriched] = await attachLinkedTasks([populated]);
    res.status(201).json({ group: enriched });
  } catch (err) {
    next(err);
  }
}

async function submitGroupForVerification(req, res, next) {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found.' });

    if (group.leader.toString() !== req.user._id.toString() && !group.members.some((m) => m.toString() === req.user._id.toString())) {
      return res.status(403).json({ message: 'Only group members can submit this group for verification.' });
    }

    group.status = 'Pending Verification';
    await group.save();

    if (group.mentor) {
      await notifyUsers({
        recipients: [group.mentor],
        sender: req.user._id,
        type: 'GROUP',
        title: 'Group Resubmitted for Verification',
        message: `Group "${group.name}" (${group.groupCode}) is ready for your verification.`,
        link: '/groups',
      });
    }

    const populated = await Group.findById(group._id).populate(POPULATE_GROUP);
    const [enriched] = await attachLinkedTasks([populated]);
    res.json({ group: enriched });
  } catch (err) {
    next(err);
  }
}

async function respondToInvite(req, res, next) {
  try {
    const { action } = req.body;
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found.' });

    const userId = req.user._id.toString();
    const isInvited = group.invitedPeers.some((id) => id.toString() === userId);
    if (!isInvited) {
      return res.status(400).json({ message: 'You do not have a pending invitation for this group.' });
    }

    group.invitedPeers = group.invitedPeers.filter((id) => id.toString() !== userId);
    if (action === 'accept' && !group.members.some((id) => id.toString() === userId)) {
      group.members.push(req.user._id);
    }
    await group.save();

    await notifyUsers({
      recipients: [group.leader],
      sender: req.user._id,
      type: 'GROUP',
      title: action === 'accept' ? 'Group Invite Accepted' : 'Group Invite Declined',
      message: `${req.user.name} ${action === 'accept' ? 'joined' : 'declined'} "${group.name}".`,
      link: '/groups',
    });

    const populated = await Group.findById(group._id).populate(POPULATE_GROUP);
    const [enriched] = await attachLinkedTasks([populated]);
    res.json({ group: enriched });
  } catch (err) {
    next(err);
  }
}

/**
 * Selected Faculty Guide can verify, reject, or modify members/lead/details EVEN AFTER verification.
 */
async function verifyOrModifyGroup(req, res, next) {
  try {
    const { action, name, subject, description, memberIds, leaderId, staffRemarks } = req.body;
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found.' });

    if (!group.mentor || group.mentor.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Access denied. Only the selected Faculty Guide can verify or modify this group.',
      });
    }

    if (name !== undefined && String(name).trim()) group.name = String(name).trim();
    if (subject !== undefined && String(subject).trim()) group.subject = String(subject).trim();
    if (description !== undefined) group.description = String(description).trim();

    if (Array.isArray(memberIds) && memberIds.length > 0) {
      group.members = [...new Set(memberIds.map((id) => id.toString()))];
    }
    if (leaderId && group.members.some((m) => m.toString() === leaderId.toString())) {
      group.leader = leaderId;
    } else if (!group.members.some((m) => m.toString() === group.leader.toString())) {
      group.leader = group.members[0];
    }
    if (staffRemarks !== undefined) {
      group.staffRemarks = staffRemarks;
    }

    if (action === 'verify') {
      group.status = 'Verified';
      group.verifiedBy = req.user._id;
      group.verifiedAt = new Date();
    } else if (action === 'reject') {
      group.status = 'Rejected';
      group.verifiedBy = req.user._id;
      group.verifiedAt = new Date();
    }

    await group.save();

    await notifyUsers({
      recipients: group.members,
      sender: req.user._id,
      type: 'GROUP',
      title:
        action === 'verify'
          ? 'Project Group Verified'
          : action === 'reject'
          ? 'Project Group Rejected'
          : 'Project Group Updated',
      message:
        action === 'verify'
          ? `Your group "${group.name}" (${group.groupCode}) was verified by ${req.user.name}.`
          : action === 'reject'
          ? `Your group "${group.name}" was returned by ${req.user.name}: ${staffRemarks || 'Please review.'}`
          : `${req.user.name} updated the details/roster of "${group.name}".`,
      link: '/groups',
    });

    const populated = await Group.findById(group._id).populate(POPULATE_GROUP);
    const [enriched] = await attachLinkedTasks([populated]);
    res.json({ group: enriched });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listGroups,
  getGroupWorkspace,
  createGroup,
  submitGroupForVerification,
  respondToInvite,
  verifyOrModifyGroup,
};
