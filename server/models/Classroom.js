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

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    attachments: [attachmentSchema],
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const classroomSchema = new mongoose.Schema(
  {
    subjectName: {
      type: String,
      required: [true, 'Subject name is required'],
      trim: true,
      maxlength: 120,
    },
    section: {
      type: String,
      required: [true, 'Section / Batch is required'],
      trim: true,
      maxlength: 60,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    joiningCode: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    enrolledStudents: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    announcements: [announcementSchema],
  },
  {
    timestamps: true,
  }
);

classroomSchema.index({ enrolledStudents: 1 });

classroomSchema.pre('validate', function ensureJoinCode(next) {
  if (!this.joiningCode) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    this.joiningCode = code;
  }
  next();
});

module.exports = mongoose.model('Classroom', classroomSchema);
