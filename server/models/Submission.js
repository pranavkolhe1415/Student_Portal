const mongoose = require('mongoose');

const fileEntrySchema = new mongoose.Schema(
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

const versionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true },
    files: [fileEntrySchema],
    notes: { type: String, trim: true, default: '' },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
      index: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Submitted', 'Late Submitted', 'Evaluated', 'Non-Submitted'],
      default: 'Pending',
      index: true,
    },
    versions: [versionSchema],
    latestSubmittedAt: {
      type: Date,
      default: null,
    },
    marks: {
      type: Number,
      min: 0,
      default: null,
    },
    feedback: {
      type: String,
      trim: true,
      default: '',
    },
    nonSubmissionReason: {
      type: String,
      enum: ['', 'Medical Problem', 'Academic Leave', 'Unexcused / Pending'],
      default: '',
    },
    nonSubmissionRemarks: {
      type: String,
      trim: true,
      default: '',
    },
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    evaluatedAt: {
      type: Date,
      default: null,
    },
    evaluationLocked: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

submissionSchema.index(
  { task: 1, student: 1 },
  { unique: true, partialFilterExpression: { student: { $type: 'objectId' } } }
);
submissionSchema.index(
  { task: 1, group: 1 },
  { unique: true, partialFilterExpression: { group: { $type: 'objectId' } } }
);

module.exports = mongoose.model('Submission', submissionSchema);
