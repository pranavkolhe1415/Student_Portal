const Group = require('../models/Group');
const User = require('../models/User');
const { notifyUsers } = require('../services/notificationService');

const POPULATE_GROUP = [
  { path: 'leader', select: 'name email rollNumber department batch avatarColor' },
  { path: 'members', select: 'name email rollNumber department batch avatarColor' },
  { path: 'invitedPeers', select: 'name email rollNumber department batch avatarColor' },
  { path: 'mentor', select: 'name email department designation' },
  { path: 'verifiedBy', select: 'name email' },
];

async function listGroups(req, res, next) {
  try {
    const { status, department } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.status = status;
    if (department && department !== 'All') filter.department = department;

    if (req.user.role === 'Student') {
      filter.$or = [
        { leader: req.user._id },
        { members: req.user._id },
        { invitedPeers: req.user._id },
      ];
    }

    const groups = await Group.find(filter).populate(POPULATE_GROUP).sort({ updatedAt: -1 });
    res.json({ groups });
  } catch (err) {
    next(err);
  }
}

async function createGroup(req, res, next) {
  try {
    const { name, description, department, batch, memberIds = [], invitedPeerIds = [], mentorId, submitNow = true } = req.body;

    const uniqueMembers = new Set([req.user._id.toString(), ...memberIds.map((id) => id.toString())]);
    const cleanInvites = invitedPeerIds
      .map((id) => id.toString())
      .filter((id) => !uniqueMembers.has(id));

    const resolvedMentor = mentorId || req.user.assignedMentor || null;
    const status = submitNow ? 'Pending Verification' : 'Draft';

    const group = await Group.create({
      name,
      description,
      department: department || req.user.department,
      batch: batch || req.user.batch,
      leader: req.user._id,
      members: [...uniqueMembers],
      invitedPeers: cleanInvites,
      mentor: resolvedMentor,
      status,
    });

    if (cleanInvites.length > 0) {
      await notifyUsers({
        recipients: cleanInvites,
        sender: req.user._id,
        type: 'GROUP',
        title: 'Project Group Invitation',
        message: `${req.user.name} invited you to join project group "${group.name}".`,
        link: '/groups',
      });
    }

    if (status === 'Pending Verification') {
      const staffToNotify = resolvedMentor
        ? [resolvedMentor]
        : (await User.find({ role: 'Staff', department: group.department, isActive: true }).select('_id')).map((u) => u._id);

      await notifyUsers({
        recipients: staffToNotify,
        sender: req.user._id,
        type: 'GROUP',
        title: 'Group Verification Requested',
        message: `Group "${group.name}" submitted by ${req.user.name} is awaiting staff verification.`,
        link: '/groups',
      });
    }

    const populated = await Group.findById(group._id).populate(POPULATE_GROUP);
    res.status(201).json({ group: populated });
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

    const staffToNotify = group.mentor
      ? [group.mentor]
      : (await User.find({ role: 'Staff', department: group.department, isActive: true }).select('_id')).map((u) => u._id);

    await notifyUsers({
      recipients: staffToNotify,
      sender: req.user._id,
      type: 'GROUP',
      title: 'Group Resubmitted for Verification',
      message: `Group "${group.name}" is ready for staff verification.`,
      link: '/groups',
    });

    const populated = await Group.findById(group._id).populate(POPULATE_GROUP);
    res.json({ group: populated });
  } catch (err) {
    next(err);
  }
}

async function respondToInvite(req, res, next) {
  try {
    const { action } = req.body; // 'accept' | 'decline'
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
    res.json({ group: populated });
  } catch (err) {
    next(err);
  }
}

async function verifyOrModifyGroup(req, res, next) {
  try {
    const { action, memberIds, leaderId, mentorId, staffRemarks } = req.body;
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ message: 'Group not found.' });

    if (Array.isArray(memberIds) && memberIds.length > 0) {
      group.members = [...new Set(memberIds.map((id) => id.toString()))];
    }
    if (leaderId && group.members.some((m) => m.toString() === leaderId.toString())) {
      group.leader = leaderId;
    } else if (!group.members.some((m) => m.toString() === group.leader.toString())) {
      group.leader = group.members[0];
    }
    if (mentorId !== undefined) {
      group.mentor = mentorId || null;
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
          : 'Project Group Roster Updated',
      message:
        action === 'verify'
          ? `Your group "${group.name}" has been verified by ${req.user.name}.`
          : action === 'reject'
          ? `Your group "${group.name}" was returned by ${req.user.name}: ${staffRemarks || 'Please review composition.'}`
          : `${req.user.name} updated the members of group "${group.name}".`,
      link: '/groups',
    });

    const populated = await Group.findById(group._id).populate(POPULATE_GROUP);
    res.json({ group: populated });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listGroups,
  createGroup,
  submitGroupForVerification,
  respondToInvite,
  verifyOrModifyGroup,
};
