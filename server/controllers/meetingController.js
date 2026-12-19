const Meeting = require('../models/Meeting');
const Group = require('../models/Group');
const User = require('../models/User');
const { getIO } = require('../socket');
const { notifyUsers } = require('../services/notificationService');

const POPULATE_MEETING = [
  { path: 'organizer', select: 'name email role department designation subjects' },
  { path: 'targetGroups', select: 'name groupCode department members' },
  { path: 'attendees.user', select: 'name email role department rollNumber employeeId avatarColor' },
  { path: 'rescheduleRequests.requestedBy', select: 'name email rollNumber employeeId' },
  { path: 'mom.finalizedBy', select: 'name email role' },
];

/**
 * Global Time-Slot Conflict Detection Engine across ALL non-cancelled meetings
 * (both ADMIN_STAFF and STAFF_STUDENT).
 * Overlap condition: newStart < existEnd && newEnd > existStart
 * Strictly privacy-safe: never exposes conflicting meeting title, agenda, or attendees.
 */
async function findTimeSlotConflict(scheduledAt, durationMinutes = 45, excludeMeetingId = null) {
  const newStart = new Date(scheduledAt).getTime();
  const dur = Number(durationMinutes) || 45;
  if (Number.isNaN(newStart) || dur <= 0) {
    return { invalid: true };
  }
  const newEnd = newStart + dur * 60000;

  const query = { status: { $ne: 'Cancelled' } };
  if (excludeMeetingId) {
    query._id = { $ne: excludeMeetingId };
  }

  const existingMeetings = await Meeting.find(query).select('scheduledAt durationMinutes');
  for (const m of existingMeetings) {
    const existStart = new Date(m.scheduledAt).getTime();
    const existDur = Number(m.durationMinutes) || 45;
    const existEnd = existStart + existDur * 60000;

    if (newStart < existEnd && newEnd > existStart) {
      return {
        conflict: {
          start: new Date(existStart).toISOString(),
          end: new Date(existEnd).toISOString(),
          durationMinutes: existDur,
        },
      };
    }
  }

  return { conflict: null };
}

/**
 * Enforces MOM Visibility Gate:
 * - Host always sees full MOM.
 * - Attendees CANNOT see MOM contents while momLocked === false.
 * - Attendees see read-only MOM once momLocked === true.
 */
function sanitizeMeetingForViewer(meetingDoc, user) {
  const obj = typeof meetingDoc.toObject === 'function' ? meetingDoc.toObject() : { ...meetingDoc };
  const organizerId = obj.organizer?._id?.toString() || obj.organizer?.toString();
  const viewerId = user._id.toString();
  const isHost = organizerId === viewerId;

  if (!isHost) {
    if (!obj.mom?.momLocked) {
      obj.mom = {
        discussionPoints: [],
        actionItems: [],
        summary: '',
        momLocked: false,
        finalizedBy: null,
        finalizedAt: null,
      };
    }
    obj.rescheduleRequests = (obj.rescheduleRequests || []).filter(
      (r) => (r.requestedBy?._id?.toString() || r.requestedBy?.toString()) === viewerId
    );
  }

  return obj;
}

function emitMeetingSync(attendeeIds = [], organizerId = null) {
  const io = getIO();
  if (!io) return;
  const targets = new Set(attendeeIds.map((id) => id.toString()));
  if (organizerId) targets.add(organizerId.toString());
  targets.forEach((uid) => {
    io.to(`user:${uid}`).emit('meeting:updated');
  });
}

async function listMeetings(req, res, next) {
  try {
    if (req.user.role === 'Admin') {
      const adminHosted = await Meeting.find({
        meetingType: 'ADMIN_STAFF',
        organizer: req.user._id,
      })
        .populate(POPULATE_MEETING)
        .sort({ scheduledAt: 1 });

      const sanitized = adminHosted.map((m) => sanitizeMeetingForViewer(m, req.user));
      return res.json({ meetings: sanitized, hostedMeetings: sanitized, adminMeetings: [] });
    }

    if (req.user.role === 'Staff') {
      const [hostedRaw, adminRaw] = await Promise.all([
        Meeting.find({ meetingType: 'STAFF_STUDENT', organizer: req.user._id })
          .populate(POPULATE_MEETING)
          .sort({ scheduledAt: 1 }),
        Meeting.find({ meetingType: 'ADMIN_STAFF', 'attendees.user': req.user._id })
          .populate(POPULATE_MEETING)
          .sort({ scheduledAt: 1 }),
      ]);

      const hostedMeetings = hostedRaw.map((m) => sanitizeMeetingForViewer(m, req.user));
      const adminMeetings = adminRaw.map((m) => sanitizeMeetingForViewer(m, req.user));
      return res.json({
        meetings: [...hostedMeetings, ...adminMeetings],
        hostedMeetings,
        adminMeetings,
      });
    }

    // Student sees ONLY STAFF_STUDENT meetings where invited
    const studentMeetings = await Meeting.find({
      meetingType: 'STAFF_STUDENT',
      'attendees.user': req.user._id,
    })
      .populate(POPULATE_MEETING)
      .sort({ scheduledAt: 1 });

    const sanitized = studentMeetings.map((m) => sanitizeMeetingForViewer(m, req.user));
    res.json({ meetings: sanitized, hostedMeetings: [], adminMeetings: [] });
  } catch (err) {
    next(err);
  }
}

async function checkConflict(req, res, next) {
  try {
    const { scheduledAt, durationMinutes = 45, excludeId = null } = req.query;
    if (!scheduledAt) {
      return res.json({ hasConflict: false, conflict: null });
    }
    const result = await findTimeSlotConflict(scheduledAt, durationMinutes, excludeId || null);
    if (result.invalid) {
      return res.status(400).json({ message: 'Invalid date/time or duration.' });
    }
    res.json({
      hasConflict: Boolean(result.conflict),
      conflict: result.conflict,
    });
  } catch (err) {
    next(err);
  }
}

async function createMeeting(req, res, next) {
  try {
    const {
      title,
      agenda,
      scheduledAt,
      durationMinutes = 45,
      venueOrLink,
      subject = '',
      targetGroupIds = [],
      attendeeIds = [],
    } = req.body;

    const isAdmin = req.user.role === 'Admin';
    const attendeeSet = new Set(attendeeIds.map((id) => id.toString()));

    if (isAdmin) {
      if (Array.isArray(targetGroupIds) && targetGroupIds.length > 0) {
        return res.status(400).json({
          message: 'Admin meetings are strictly for Staff members only.',
        });
      }
      const selectedUsers = await User.find({ _id: { $in: [...attendeeSet] }, isActive: true }).select('role');
      if (selectedUsers.some((u) => u.role !== 'Staff')) {
        return res.status(400).json({
          message: 'Admin meetings are strictly for Staff members only.',
        });
      }
    } else {
      if (Array.isArray(targetGroupIds) && targetGroupIds.length > 0) {
        const groups = await Group.find({ _id: { $in: targetGroupIds }, mentor: req.user._id }).select('members');
        groups.forEach((g) => g.members.forEach((m) => attendeeSet.add(m.toString())));
      }
      const selectedUsers = await User.find({ _id: { $in: [...attendeeSet] }, isActive: true }).select('role');
      if (selectedUsers.some((u) => u.role !== 'Student')) {
        return res.status(400).json({
          message: 'Teacher meetings are exclusively for Students and your Project Groups.',
        });
      }
    }

    const attendees = [...attendeeSet]
      .filter((id) => id !== req.user._id.toString())
      .map((userId) => ({
        user: userId,
        attendanceStatus: 'Pending',
        rsvpStatus: 'Pending',
        joined: false,
      }));

    if (attendees.length === 0) {
      return res.status(400).json({
        message: isAdmin
          ? 'Select at least one Staff member to schedule an Admin–Teacher meeting.'
          : 'Select at least one Student or Project Group.',
      });
    }

    // Global Time-Slot Conflict Check
    const conflictCheck = await findTimeSlotConflict(scheduledAt, durationMinutes);
    if (conflictCheck.invalid) {
      return res.status(400).json({ message: 'Valid scheduled date/time and duration are required.' });
    }
    if (conflictCheck.conflict) {
      return res.status(409).json({
        message: 'Time slot is already taken. Please choose another time.',
        conflict: conflictCheck.conflict,
      });
    }

    const meeting = await Meeting.create({
      title,
      agenda,
      scheduledAt,
      durationMinutes: Number(durationMinutes) || 45,
      venueOrLink,
      meetingType: isAdmin ? 'ADMIN_STAFF' : 'STAFF_STUDENT',
      subject: String(subject || '').trim(),
      organizer: req.user._id,
      targetGroups: isAdmin ? [] : targetGroupIds,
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
      title: isAdmin ? 'Admin ↔ Teacher Meeting Scheduled' : 'New Meeting Invitation from Teacher',
      message: `${req.user.name} scheduled "${meeting.title}" on ${new Date(meeting.scheduledAt).toLocaleString()}. Link: ${meeting.venueOrLink}`,
      link: '/meetings',
    });

    emitMeetingSync(attendees.map((a) => a.user), req.user._id);

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.status(201).json({ meeting: sanitizeMeetingForViewer(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

/**
 * Attendees (Teachers in ADMIN_STAFF, Students in STAFF_STUDENT) can ONLY request reschedule.
 * Self-confirmation ("Confirm Attendance") is permanently disabled.
 */
async function respondRsvp(req, res, next) {
  try {
    const { action, proposedDateTime, reason } = req.body;
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.mom?.momLocked) {
      return res.status(400).json({ message: 'Meeting is already completed and locked.' });
    }

    const attendee = meeting.attendees.find((a) => a.user.toString() === req.user._id.toString());
    if (!attendee) {
      return res.status(403).json({ message: 'You are not an invited attendee of this meeting.' });
    }

    if (action !== 'reschedule') {
      return res.status(400).json({
        message: 'Self-confirmation is disabled. Attendance is recorded exclusively by the meeting host.',
      });
    }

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

    emitMeetingSync(meeting.attendees.map((a) => a.user), meeting.organizer);

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: sanitizeMeetingForViewer(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

/**
 * Host Reschedule (PUT /api/meetings/:id/reschedule)
 * Allows Admin (ADMIN_STAFF) or host Teacher (STAFF_STUDENT) to reschedule anytime.
 */
async function hostRescheduleMeeting(req, res, next) {
  try {
    const { scheduledAt, durationMinutes, venueOrLink, note = '' } = req.body;
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.organizer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the meeting organizer can reschedule this meeting.' });
    }

    const nextStart = scheduledAt || meeting.scheduledAt;
    const nextDuration = Number(durationMinutes) || meeting.durationMinutes || 45;

    const conflictCheck = await findTimeSlotConflict(nextStart, nextDuration, meeting._id);
    if (conflictCheck.invalid) {
      return res.status(400).json({ message: 'Valid date/time and duration are required.' });
    }
    if (conflictCheck.conflict) {
      return res.status(409).json({
        message: 'Time slot is already taken. Please choose another time.',
        conflict: conflictCheck.conflict,
      });
    }

    meeting.scheduledAt = new Date(nextStart);
    meeting.durationMinutes = nextDuration;
    if (venueOrLink && venueOrLink.trim()) {
      meeting.venueOrLink = venueOrLink.trim();
    }
    meeting.status = 'Rescheduled';

    // Resolve any pending reschedule requests once host reschedules
    const now = new Date();
    (meeting.rescheduleRequests || []).forEach((r) => {
      if (r.status === 'Pending') {
        r.status = 'Approved';
        r.resolvedAt = now;
        if (note.trim()) r.staffNote = note.trim();
      }
    });
    (meeting.attendees || []).forEach((a) => {
      a.rsvpStatus = 'Pending';
    });

    await meeting.save();

    await notifyUsers({
      recipients: meeting.attendees.map((a) => a.user),
      sender: req.user._id,
      type: 'MEETING',
      title: 'Meeting Rescheduled',
      message: `${req.user.name} rescheduled "${meeting.title}" to ${new Date(meeting.scheduledAt).toLocaleString()} (${meeting.durationMinutes} min). Link: ${meeting.venueOrLink}`,
      link: '/meetings',
    });

    emitMeetingSync(meeting.attendees.map((a) => a.user), meeting.organizer);

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: sanitizeMeetingForViewer(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

async function resolveReschedule(req, res, next) {
  try {
    const { id, requestId } = req.params;
    const { action, staffNote = '', newDateTime } = req.body;

    const meeting = await Meeting.findById(id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.organizer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the meeting organizer can resolve reschedule requests.' });
    }

    const request = meeting.rescheduleRequests.id(requestId);
    if (!request) return res.status(404).json({ message: 'Reschedule request not found.' });

    if (action === 'approve') {
      const targetTime = newDateTime || request.proposedDateTime;
      const conflictCheck = await findTimeSlotConflict(targetTime, meeting.durationMinutes, meeting._id);
      if (conflictCheck.invalid) {
        return res.status(400).json({ message: 'Invalid proposed date/time.' });
      }
      if (conflictCheck.conflict) {
        return res.status(409).json({
          message: 'Time slot is already taken. Please choose another time.',
          conflict: conflictCheck.conflict,
        });
      }

      request.status = 'Approved';
      request.resolvedAt = new Date();
      request.staffNote = staffNote.trim();
      meeting.scheduledAt = targetTime;
      meeting.status = 'Rescheduled';

      meeting.attendees.forEach((a) => {
        a.rsvpStatus = 'Pending';
      });

      await meeting.save();

      await notifyUsers({
        recipients: meeting.attendees.map((a) => a.user),
        sender: req.user._id,
        type: 'MEETING',
        title: 'Meeting Rescheduled',
        message: `"${meeting.title}" was rescheduled to ${new Date(meeting.scheduledAt).toLocaleString()} by ${req.user.name}. Link: ${meeting.venueOrLink}`,
        link: '/meetings',
      });
    } else if (action === 'reject') {
      request.status = 'Rejected';
      request.resolvedAt = new Date();
      request.staffNote = staffNote.trim();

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
        message: `${req.user.name} kept "${meeting.title}" at ${new Date(meeting.scheduledAt).toLocaleString()}. ${staffNote || ''}`.trim(),
        link: '/meetings',
      });
    } else {
      return res.status(400).json({ message: 'Invalid resolution action.' });
    }

    emitMeetingSync(meeting.attendees.map((a) => a.user), meeting.organizer);

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: sanitizeMeetingForViewer(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

/**
 * Host-Only MOM & Attendance Updates.
 */
async function updateMomWorkspace(req, res, next) {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.organizer.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Access denied. Only the meeting organizer can mark attendance or edit MOM.',
      });
    }

    if (meeting.mom?.momLocked) {
      return res.status(423).json({
        message: 'MOM is finalized and locked. Unlock with "edit" confirmation before modifying.',
      });
    }

    const {
      addDiscussionPoint,
      removeDiscussionPointId,
      addActionItem,
      toggleActionItemId,
      summary,
      attendanceStatusMap,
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

    if (attendanceStatusMap && typeof attendanceStatusMap === 'object') {
      meeting.attendees.forEach((a) => {
        const uid = a.user.toString();
        if (uid in attendanceStatusMap) {
          const val = attendanceStatusMap[uid];
          if (['Pending', 'Present', 'Absent'].includes(val)) {
            a.attendanceStatus = val;
            a.joined = val === 'Present';
          }
        }
      });
    }

    await meeting.save();
    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: sanitizeMeetingForViewer(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

async function finalizeAndLockMom(req, res, next) {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.organizer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the meeting organizer can finalize and lock the MOM.' });
    }

    if (meeting.mom.momLocked) {
      return res.status(400).json({ message: 'MOM is already finalized and locked.' });
    }

    const confirmText = String(req.body?.confirmText || '').trim().toLowerCase();
    if (confirmText !== 'done') {
      return res.status(400).json({ message: 'Confirmation required: type "done" to finalize and lock MOM.' });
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
      message: `${req.user.name} finalized and locked the Minutes of Meeting for "${meeting.title}". You can now view the read-only record.`,
      link: '/meetings',
    });

    emitMeetingSync(meeting.attendees.map((a) => a.user), meeting.organizer);

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: sanitizeMeetingForViewer(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

async function unlockMom(req, res, next) {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ message: 'Meeting not found.' });

    if (meeting.organizer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the meeting organizer can unlock the MOM.' });
    }

    if (!meeting.mom.momLocked) {
      return res.status(400).json({ message: 'MOM is already unlocked.' });
    }

    const confirmText = String(req.body?.confirmText || '').trim().toLowerCase();
    if (confirmText !== 'edit') {
      return res.status(400).json({ message: 'Confirmation required: type "edit" to unlock and edit MOM.' });
    }

    meeting.mom.momLocked = false;
    await meeting.save();

    emitMeetingSync(meeting.attendees.map((a) => a.user), meeting.organizer);

    const populated = await Meeting.findById(meeting._id).populate(POPULATE_MEETING);
    res.json({ meeting: sanitizeMeetingForViewer(populated, req.user) });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMeetings,
  checkConflict,
  createMeeting,
  respondRsvp,
  hostRescheduleMeeting,
  resolveReschedule,
  updateMomWorkspace,
  finalizeAndLockMom,
  unlockMom,
};
