const mongoose = require('mongoose');

const renewalSchema = new mongoose.Schema(
  {
    partner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Partner',
      required: true,
      index: true,
    },

    // Agreement snapshot at time of renewal
    titleOfAgreement: { type: String },
    documents:        [{ type: String }],   // document types at time of renewal
    mouStatus: {
      type: String,
      enum: ['Active', 'Pending', 'Expired', 'No Agreement', 'No Activity'],
      default: 'Active',
    },
    dateSigned:     { type: Date },
    expirationDate: { type: Date },

    // Free-text note about this renewal cycle
    notes: { type: String },

    // Optional override for when the event actually happened (for logging past history)
    recordedDate: { type: Date },

    // Who logged this renewal
    renewedBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    renewedByName: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RenewalHistory', renewalSchema);
