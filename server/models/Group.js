const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Group name is required'],
      trim: true,
      maxlength: 100,
    },
    groupCode: {
      type: String,
      unique: true,
      trim: true,
      index: true,
    },
    subject: {
      type: String,
      trim: true,
      default: 'Capstone Project',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      index: true,
    },
    batch: {
      type: String,
      trim: true,
      default: '2026-A',
    },
    leader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Group leader is required'],
    },
    members: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'A group must have at least one member',
      },
    },
    invitedPeers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    mentor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: null,
    },
    status: {
      type: String,
      enum: ['Draft', 'Pending Verification', 'Verified', 'Rejected'],
      default: 'Pending Verification',
      index: true,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    staffRemarks: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

groupSchema.index({ status: 1, mentor: 1 });
groupSchema.index({ members: 1 });

groupSchema.pre('validate', function ensureGroupCode(next) {
  if (!this.groupCode) {
    const deptCode = (this.department || 'PRJ').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'PR';
    const rand = Math.floor(1000 + Math.random() * 9000);
    this.groupCode = `TY-${deptCode}-PRJ-2026-${rand}`;
  }
  next();
});

module.exports = mongoose.model('Group', groupSchema);
