const mongoose = require('mongoose');

const messageThreadSchema = new mongoose.Schema(
  {
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: [true, 'Subject line is required'],
      trim: true,
      maxlength: 160,
    },
    lastMessagePreview: {
      type: String,
      trim: true,
      default: '',
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

messageThreadSchema.index({ teacher: 1, lastMessageAt: -1 });
messageThreadSchema.index({ admin: 1, lastMessageAt: -1 });

module.exports = mongoose.model('MessageThread', messageThreadSchema);
