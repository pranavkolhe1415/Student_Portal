const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
    url: { type: String, required: true },
    storageKey: { type: String, default: '' },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 180,
    },
    description: {
      type: String,
      required: [true, 'Problem statement description is required'],
      trim: true,
    },
    domain: {
      type: String,
      trim: true,
      default: 'Software Engineering',
    },
    objectives: [
      {
        type: String,
        trim: true,
      },
    ],
    pathType: {
      type: String,
      enum: ['Staff-Assigned', 'Student-Proposed'],
      required: true,
      index: true,
    },
    mode: {
      type: String,
      enum: ['Independent', 'Group'],
      required: true,
      default: 'Group',
    },
    proposalStatus: {
      type: String,
      enum: ['Active', 'Pending Review', 'Needs Revision', 'Approved', 'Rejected'],
      default: 'Active',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedStaff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: null,
    },
    assignedStudents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    assignedGroups: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Group',
      },
    ],
    department: {
      type: String,
      trim: true,
      default: 'Computer Science',
      index: true,
    },
    deadline: {
      type: Date,
      required: [true, 'Deadline is required'],
      index: true,
    },
    maxMarks: {
      type: Number,
      default: 100,
      min: 1,
      max: 1000,
    },
    attachments: [attachmentSchema],
    reviewFeedback: {
      type: String,
      trim: true,
      default: '',
    },
    aiAnalysis: {
      summary: { type: String, default: '' },
      complexity: { type: String, default: '' },
      keyMilestones: [{ type: String }],
      suggestedRubric: [{ type: String }],
      provider: { type: String, default: '' },
      analyzedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ pathType: 1, proposalStatus: 1, deadline: 1 });
taskSchema.index({ assignedStudents: 1 });
taskSchema.index({ assignedGroups: 1 });

module.exports = mongoose.model('Task', taskSchema);
