const mongoose = require('mongoose');

const renewalSchema = new mongoose.Schema(
  {
    partner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Partner',
      required: true,
      index: true,
    },

    // ── Entry type ─────────────────────────────────────────────────────────
    entryType: {
      type: String,
      enum: ['Renewal', 'Event/Activity'],
      default: 'Renewal',
    },

    // ── Renewal fields (used when entryType === 'Renewal') ─────────────────
    titleOfAgreement: { type: String },
    documents:        [{ type: String }],
    mouStatus: {
      type: String,
      enum: ['Active', 'Expiring Soon', 'Pending', 'Expired', 'No Agreement', 'No Activity'],
      default: 'Active',
    },
    dateSigned:     { type: Date },
    expirationDate: { type: Date },

    // ── Event/Activity fields (used when entryType === 'Event/Activity') ────
    activityName:          { type: String },
    activityType: {
      type: String,
      enum: [
        'Joint Program',
        'Seminar / Webinar',
        'Faculty / Staff Visit',
        'Student Exchange',
        'Research Collaboration',
        'Cultural Exchange',
        'Partnership Signing',
        'Conference / Forum',
        'Other',
      ],
    },
    dateConducted:         { type: Date },
    participantsInvolved:  { type: String },   // free-text summary
    description:           { type: String },

    // ── Shared fields ───────────────────────────────────────────────────────
    notes:        { type: String },
    recordedDate: { type: Date },   // override for logging past entries

    // Who logged this entry
    renewedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    renewedByName: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RenewalHistory', renewalSchema);
