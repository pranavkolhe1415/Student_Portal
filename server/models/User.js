const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ['Admin', 'Staff', 'Student'],
      required: [true, 'Role is required'],
      index: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      index: true,
    },
    rollNumber: {
      type: String,
      trim: true,
      sparse: true,
    },
    employeeId: {
      type: String,
      trim: true,
      sparse: true,
    },
    batch: {
      type: String,
      trim: true,
      default: '2026-A',
      index: true,
    },
    designation: {
      type: String,
      trim: true,
      default: '',
    },
    subjects: [
      {
        type: String,
        trim: true,
      },
    ],
    assignedCohorts: [
      {
        type: String,
        trim: true,
      },
    ],
    assignedMentor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    avatarColor: {
      type: String,
      default: '#4f46e5',
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1, department: 1, batch: 1 });

userSchema.pre('save', async function preSaveUser(next) {
  // Strict role field isolation: assignedMentor belongs ONLY to Student accounts
  if (this.role !== 'Student') {
    this.assignedMentor = null;
    this.rollNumber = undefined;
  } else {
    this.employeeId = undefined;
  }

  if (!this.isModified('password')) return next();
  // Prevent double-hashing if password is already a bcrypt hash
  if (/^\$2[aby]\$\d{2}\$/.test(this.password)) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
