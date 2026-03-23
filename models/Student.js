const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const studentSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: true,
    trim: true
  },
  username: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  pin: {
    type: String,
    required: true
  },
  // Store plain PIN for manager to view
  plainPin: {
    type: String,
    select: false 
  },
  section: {
    type: String,
    required: true
  },
  tech: {
    type: String,
    required: true
  },
  photo: {
    type: String,
    default: null
  },
  studentId: {
    type: String,
    required: true,
    unique: true
  },
  qrGenerated: {
    type: Boolean,
    default: false
  },
  qrCodeImage: {
    type: String,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Hash pin before saving
studentSchema.pre('save', async function(next) {
  if (!this.isModified('pin')) return next();
  this.plainPin = this.pin; // Save plain text for retrieval
  this.pin = await bcrypt.hash(this.pin, 10);
  next();
});

// Compare pin method
studentSchema.methods.comparePin = async function(candidatePin) {
  return bcrypt.compare(candidatePin, this.pin);
};

// Generate unique student ID
studentSchema.statics.generateStudentId = function() {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `STD-${timestamp}-${random}`.toUpperCase();
};

module.exports = mongoose.model('Student', studentSchema);