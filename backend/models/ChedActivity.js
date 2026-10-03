const mongoose = require('mongoose');

const chedActivitySchema = new mongoose.Schema(
  {
    // Activity identification
    activityName: { type: String, required: true },
    activityType: {
      type: String,
      enum: [
        'IAS Registration',
        'R02 Submission',
        'CHED Endorsement',
        'Narrative Report',
        'Evaluation Submission',
        'Other',
      ],
      default: 'IAS Registration',
    },

    // School year and implementing unit
    schoolYear:       { type: String },   // e.g. "2024–2025"
    implementingUnit: { type: String },   // e.g. IO, STEH, SAB

    // Related records (optional links) — arrays to allow multiple entries
    relatedPartners: [
      {
        partner:     { type: mongoose.Schema.Types.ObjectId, ref: 'Partner' },
        partnerName: { type: String },
        role:        { type: String },
      },
    ],
    relatedParticipants: [
      {
        applicant:       { type: mongoose.Schema.Types.ObjectId, ref: 'Applicant' },
        participantName: { type: String },
        role:            { type: String },
      },
    ],

    // Dates
    dateSubmitted: { type: Date },
    dateApproved:  { type: Date },
    deadline:      { type: Date },

    // Status tracking
    status: {
      type: String,
      enum: ['Pending', 'Submitted', 'Approved', 'Rejected', 'For Revision'],
      default: 'Pending',
    },

    // Document reference number / control number
    referenceNumber: { type: String },

    remarks: { type: String },

    createdBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ChedActivity', chedActivitySchema);
