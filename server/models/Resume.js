const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  title: {
    type: String,
    default: 'Untitled Resume',
    trim: true,
  },
  /** Plain text or stringified resume used for ATS analysis */
  originalResume: {
    type: String,
    default: '',
  },
  /** Structured builder data (Case 2) for edit/rehydrate */
  structuredResume: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
  },
  jobDescription: {
    type: String,
    default: '',
  },
  atsResume: {
    type: String,
    default: '',
  },
  atsScore: {
    type: Number,
    default: 0,
  },
  missingKeywords: {
    type: [String],
    default: [],
  },
  suggestions: {
    type: [String],
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Resume', resumeSchema);
