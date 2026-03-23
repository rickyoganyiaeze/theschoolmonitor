const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  studentId: {
    type: String,
    required: true,
    index: true
  },
  date: {
    type: Date,
    required: true
  },
  time: {
    type: String,
    required: true
  },
  // NEW: Add check-out time
  checkOut: {
    time: {
      type: String,
      default: null
    },
    markedBy: {
      type: String,
      enum: ['admin', 'system', null],
      default: null
    }
  },
  status: {
    type: String,
    enum: ['Present', 'Late', 'Absent'],
    default: 'Present'
  },
  section: {
    type: String,
    required: true
  },
  tech: {
    type: String,
    required: true
  },
  markedBy: {
    type: String,
    enum: ['admin', 'system'],
    default: 'admin'
  },
  location: {
    latitude: Number,
    longitude: Number
  }
});

// Compound index for unique attendance per day
attendanceSchema.index({ studentId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);