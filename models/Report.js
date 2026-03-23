const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  section: {
    type: String,
    required: true
  },
  tech: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    required: true
  },
  token: {
    type: String,
    required: true,
    unique: true
  },
  expiresAt: {
    type: Date,
    required: true,
    expires: 0 // TTL index for auto-deletion
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  createdBy: {
    type: String,
    required: true
  }
});

// TTL index for auto-deletion after expiry

module.exports = mongoose.model('Report', reportSchema);