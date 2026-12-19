const mongoose = require('mongoose');

const attendeeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    attendanceStatus: {
      type: String,
      enum: ['Pending', 'Present', 'Absent'],
      default: 'Pending',
    },
    rsvpStatus: {
      type: String,
      enum: ['Pending', 'Reschedule Requested'],
      default: 'Pending',
    },
    joined: {
      type: Boolean,
      default: false,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const rescheduleRequestSchema = new mongoose.Schema(
  {
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    proposedDateTime: {
      type: Date,
      required: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    staffNote: {
      type: String,
      trim: true,
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: true }
);

const discussionPointSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const actionItemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    ownerName: { type: String, trim: true, default: 'Unassigned' },
    dueDate: { type: Date, default: null },
    completed: { type: Boolean, default: false },
  },
  { _id: true }
);

const meetingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Meeting title is required'],
      trim: true,
      maxlength: 160,
    },
    agenda: {
      type: String,
      required: [true, 'Meeting agenda is required'],
      trim: true,
    },
    scheduledAt: {
      type: Date,
      required: [true, 'Scheduled date and time is required'],
      index: true,
    },
    durationMinutes: {
      type: Number,
      default: 45,
      min: 10,
      max: 240,
    },
    venueOrLink: {
      type: String,
      required: [true, 'Venue or meeting link is required'],
      trim: true,
    },
    meetingType: {
      type: String,
      enum: ['ADMIN_STAFF', 'STAFF_STUDENT'],
      default: 'STAFF_STUDENT',
      index: true,
    },
    subject: {
      type: String,
      trim: true,
      default: '',
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    targetGroups: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Group',
      },
    ],
    attendees: [attendeeSchema],
    rescheduleRequests: [rescheduleRequestSchema],
    status: {
      type: String,
      enum: ['Scheduled', 'Reschedule Pending', 'Rescheduled', 'Completed', 'Cancelled'],
      default: 'Scheduled',
      index: true,
    },
    mom: {
      discussionPoints: [discussionPointSchema],
      actionItems: [actionItemSchema],
      summary: { type: String, default: '' },
      momLocked: { type: Boolean, default: false },
      finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      finalizedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

meetingSchema.index({ 'attendees.user': 1, scheduledAt: 1 });
meetingSchema.index({ status: 1, scheduledAt: 1 });

module.exports = mongoose.model('Meeting', meetingSchema);
