const mongoose = require('mongoose');

const membershipSchema = new mongoose.Schema(
  {
    // Organization details
    organizationName: { type: String, required: true },
    acronym:          { type: String },          // e.g. AUN, SEAMEO, CHED
    organizationType: {
      type: String,
      enum: [
        'Regional Network',
        'International Consortium',
        'Government Body',
        'Academic Alliance',
        'Research Network',
        'Other',
      ],
      default: 'Regional Network',
    },
    website: { type: String },
    description: { type: String },

    // Membership details
    membershipType: {
      type: String,
      enum: ['Full Member', 'Associate Member', 'Observer', 'Affiliate', 'Founding Member', 'Other'],
      default: 'Full Member',
    },
    membershipStatus: {
      type: String,
      enum: ['Active', 'Inactive', 'Pending', 'Expired'],
      default: 'Active',
    },
    dateJoined:  { type: Date },
    expiryDate:  { type: Date },

    // SMU contact / focal person for this membership
    focalPerson:  { type: String },
    focalEmail:   { type: String },
    focalPhone:   { type: String },
    focalSocial:  { type: String },

    // Benefits and obligations
    benefits: { type: String },   // free text
    annualFee: { type: String },  // e.g. "USD 500 / year"

    notes: { type: String },

    createdBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String },
  },
  { timestamps: true }
);

// Virtual: days before expiry
membershipSchema.virtual('daysBeforeExpiry').get(function () {
  if (!this.expiryDate) return null;
  const diff = new Date(this.expiryDate) - new Date();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

membershipSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Membership', membershipSchema);
