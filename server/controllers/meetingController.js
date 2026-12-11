const Meeting = require('../models/Meeting');
const Group = require('../models/Group');
const { summarizeMeetingMinutes } = require('../services/aiService');
const { notifyUsers } = require('../services/notificationService');

const POPULATE_MEETING = [
  { path: 'organizer', select: 'name email role department designation' },
  { path: 'targetGroups', select: 'name department members' },
  { path: 'attendees.user', select: 'name email role department rollNumber avatarColor' },
  { path: 'rescheduleRequests.requestedBy', select: 'name email rollNumber' },
  { path: 'mom.finalizedBy', select: 'name email role' },
];

async function listMeetings(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === 'Student') {
      filter['attendees.user'] = req.user._id;
    }

    const meetings = await Meeting.find(filter)
      .populate(POPULATE_MEETING)
      .sort({ scheduledAt: 1 });

    res.json({ meetings });
  } catch (err) {
    next(err);
  }
}

async function createMeeting(req, res, next) {
  try {
    const { title, agenda, scheduledAt, durationMinutes = 45, venueOrLink, targetGroupIds = [], attendeeIds = [] } = req.body;

    const attendeeSet = new Set(attendeeIds.map((id) => id.toString()));
    if (Array.isArray(targetGroupIds) && targetGroupIds.length > 0) {
      const groups = await Group.find({ _id: { $in: targetGroupIds } }).select('members');
      groups.forEach((g) => g.members.forEach((m) => attendeeSet.add(m.toString())));
    }

    const attendees = [...attendeeSet]
      .filter((id) => id !== req.user._id.toString())
      .map((userId) => ({
        user: userId,
        rsvpStatus: 'Pending',
        joined: false,
      }));

    if (attendees.length === 0) {
      return res.status(400).json({ message: 'Select at least one group or student attendee.' });
    }

    const meeting = await Meeting.create({
      title,
      agenda,
      scheduledAt,
      durationMinutes: Number(durationMinutes) || 45,
      venueOrLink,
      organizer: req.user._id,
      targetGroups: targetGroupIds,
      attendees,
      status: 'Scheduled',
      mom: {
        discussionPoints: [],
        actionItems: [],
        summary: '',
        momLocked: false,
      },
    });

    await notifyUsers({
      recipients: attendees.map((a) => a.user),
      sender: req.user._id,
      type: 'MEETING',
      title: 'New Meeting Scheduled',
      message: `${req.user.name} scheduled "${meeting.title}" on ${new Date(meeting.scheduledAt).toLocaleString()}. Confirm or request reschedule.`,
      link: '/meetings',
    });

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.status(201).json({ meeting: populated });
  } catch (err) {
    next(err);
  }
}

async function respondRsvp(req, res, next) {
  try {
    const { action, proposedDateTime, reason } = req.body; // 'confirm' | 'reschedule'
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    const attendee = meeting.attendees.find((a) => a.user.toString() === req.user._id.toString());
    if (!attendee) {
      return res.status(403).json({ message: 'You are not an invited attendee of this meeting.' });
    }

    if (action === 'confirm') {
      attendee.rsvpStatus = 'Confirmed';
      attendee.respondedAt = new Date();
      await meeting.save();

      await notifyUsers({
        recipients: [meeting.organizer],
        sender: req.user._id,
        type: 'MEETING',
        title: 'Attendance Confirmed',
        message: `${req.user.name} confirmed attendance for "${meeting.title}".`,
        link: '/meetings',
      });
    } else if (action === 'reschedule') {
      if (!proposedDateTime || !reason?.trim()) {
        return res.status(400).json({ message: 'Proposed date/time and reason are required to request a reschedule.' });
      }
      attendee.rsvpStatus = 'Reschedule Requested';
      attendee.respondedAt = new Date();
      meeting.rescheduleRequests.push({
        requestedBy: req.user._id,
        proposedDateTime,
        reason: reason.trim(),
        status: 'Pending',
      });
      meeting.status = 'Reschedule Pending';
      await meeting.save();

      await notifyUsers({
        recipients: [meeting.organizer],
        sender: req.user._id,
        type: 'MEETING',
        title: 'Reschedule Request Received',
        message: `${req.user.name} requested to reschedule "${meeting.title}" to ${new Date(proposedDateTime).toLocaleString()} (${reason.trim()}).`,
        link: '/meetings',
      });
    } else {
      return res.status(400).json({ message: 'Invalid RSVP action.' });
    }

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: populated });
  } catch (err) {
    next(err);
  }
}

async function resolveReschedule(req, res, next) {
  try {
    const { id, requestId } = req.params;
    const { action, staffNote = '', newDateTime } = req.body; // 'approve' | 'reject'

    const meeting = await Meeting.findById(id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    const request = meeting.rescheduleRequests.id(requestId);
    if (!request) return res.status(404).json({ message: 'Reschedule request not found.' });

    request.resolvedAt = new Date();
    request.staffNote = staffNote.trim();

    if (action === 'approve') {
      request.status = 'Approved';
      meeting.scheduledAt = newDateTime || request.proposedDateTime;
      meeting.status = 'Rescheduled';

      // Re-open RSVP for attendees except requester (or mark requester confirmed)
      meeting.attendees.forEach((a) => {
        if (a.user.toString() === request.requestedBy.toString()) {
          a.rsvpStatus = 'Confirmed';
        } else {
          a.rsvpStatus = 'Pending';
        }
      });

      await meeting.save();

      await notifyUsers({
        recipients: meeting.attendees.map((a) => a.user),
        sender: req.user._id,
        type: 'MEETING',
        title: 'Meeting Rescheduled',
        message: `"${meeting.title}" was rescheduled to ${new Date(meeting.scheduledAt).toLocaleString()} by ${req.user.name}.`,
        link: '/meetings',
      });
    } else if (action === 'reject') {
      request.status = 'Rejected';
      const hasOtherPending = meeting.rescheduleRequests.some(
        (r) => r._id.toString() !== requestId && r.status === 'Pending'
      );
      meeting.status = hasOtherPending ? 'Reschedule Pending' : 'Scheduled';

      const requesterAttendee = meeting.attendees.find(
        (a) => a.user.toString() === request.requestedBy.toString()
      );
      if (requesterAttendee) {
        requesterAttendee.rsvpStatus = 'Pending';
      }

      await meeting.save();

      await notifyUsers({
        recipients: [request.requestedBy],
        sender: req.user._id,
        type: 'MEETING',
        title: 'Original Meeting Time Re-confirmed',
        message: `${req.user.name} kept "${meeting.title}" at ${new Date(meeting.scheduledAt).toLocaleString()}. ${staffNote || 'Please confirm attendance.'}`,
        link: '/meetings',
      });
    } else {
      return res.status(400).json({ message: 'Invalid resolution action.' });
    }

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: populated });
  } catch (err) {
    next(err);
  }
}

async function updateMomWorkspace(req, res, next) {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.mom?.momLocked) {
      return res.status(423).json({
        message: 'MOM is finalized and locked. Official meeting record cannot be edited.',
      });
    }

    const isParticipant =
      ['Admin', 'Staff'].includes(req.user.role) ||
      meeting.attendees.some((a) => a.user.toString() === req.user._id.toString());
    if (!isParticipant) {
      return res.status(403).json({ message: 'You do not have access to this MOM workspace.' });
    }

    const {
      addDiscussionPoint,
      removeDiscussionPointId,
      addActionItem,
      toggleActionItemId,
      summary,
      attendanceJoinedMap,
    } = req.body;

    if (addDiscussionPoint && addDiscussionPoint.trim()) {
      meeting.mom.discussionPoints.push({
        text: addDiscussionPoint.trim(),
        author: req.user._id,
        authorName: req.user.name,
      });
    }

    if (removeDiscussionPointId) {
      meeting.mom.discussionPoints = meeting.mom.discussionPoints.filter(
        (p) => p._id.toString() !== removeDiscussionPointId
      );
    }

    if (addActionItem && addActionItem.title?.trim()) {
      meeting.mom.actionItems.push({
        title: addActionItem.title.trim(),
        ownerName: addActionItem.ownerName?.trim() || 'Team',
        dueDate: addActionItem.dueDate || null,
        completed: false,
      });
    }

    if (toggleActionItemId) {
      const item = meeting.mom.actionItems.id(toggleActionItemId);
      if (item) item.completed = !item.completed;
    }

    if (summary !== undefined) {
      meeting.mom.summary = summary;
    }

    if (attendanceJoinedMap && typeof attendanceJoinedMap === 'object') {
      meeting.attendees.forEach((a) => {
        const uid = a.user.toString();
        if (uid in attendanceJoinedMap) {
          a.joined = Boolean(attendanceJoinedMap[uid]);
        }
      });
    }

    await meeting.save();
    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: populated });
  } catch (err) {
    next(err);
  }
}

async function aiSummarizeMom(req, res, next) {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    const joinedCount = meeting.attendees.filter((a) => a.joined).length;
    const { aiSummary, provider } = await summarizeMeetingMinutes({
      title: meeting.title,
      agenda: meeting.agenda,
      discussionPoints: meeting.mom.discussionPoints,
      actionItems: meeting.mom.actionItems,
      joinedCount,
      totalInvited: meeting.attendees.length,
    });

    if (!meeting.mom.momLocked) {
      meeting.mom.aiSummary = aiSummary;
      if (!meeting.mom.summary) {
        meeting.mom.summary = aiSummary;
      }
      await meeting.save();
    }

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: populated, aiSummary, provider });
  } catch (err) {
    next(err);
  }
}

async function finalizeAndLockMom(req, res, next) {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.mom.momLocked) {
      return res.status(400).json({ message: 'MOM is already finalized and locked.' });
    }

    meeting.mom.momLocked = true;
    meeting.mom.finalizedBy = req.user._id;
    meeting.mom.finalizedAt = new Date();
    meeting.status = 'Completed';

    await meeting.save();

    await notifyUsers({
      recipients: meeting.attendees.map((a) => a.user),
      sender: req.user._id,
      type: 'MOM',
      title: 'Official MOM Finalized & Locked',
      message: `${req.user.name} finalized and locked the Minutes of Meeting for "${meeting.title}".`,
      link: '/meetings',
    });

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: populated });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMeetings,
  createMeeting,
  respondRsvp,
  resolveReschedule,
  updateMomWorkspace,
  aiSummarizeMom,
  finalizeAndLockMom,
};
