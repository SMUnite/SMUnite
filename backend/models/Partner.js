const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  code: { type: String },
  description: { type: String },
  schoolYear: { type: String },
  implementingUnit: { type: String },
  withEvidence: { type: Boolean, default: false },
}, { _id: false });

const DOCUMENT_TYPES = [
  'Memorandum of Understanding (MOU)',
  'Memorandum of Agreement (MOA)',
  'Affiliation Agreement',
  'Framework of Cooperation',
  'Cooperation Agreement',
  'Student Exchange Agreement',
  'Other',
];

const COLLAB_AREAS = [
  'Student Exchange',
  'Research',
  'Faculty Exchange',
  'Dual Degree',
  'Internship / Practicum',
  'Joint Programs',
  'Other',
];

const partnerSchema = new mongoose.Schema(
  {
    institutionName: { type: String, required: true },
    country:         { type: String, required: true },
    region: {
      type: String,
      enum: ['Asia', 'Europe', 'Americas', 'Africa', 'Oceania'],
      required: true,
    },

    // ── Documents / Agreements (multi-select) ──
    documents: [{ type: String }],          // values from DOCUMENT_TYPES
    documentsOther: { type: String },       // custom value when 'Other' is checked
    // Keep legacy single-value field for backwards compat
    collabType: { type: String },

    titleOfAgreement: { type: String },

    mouStatus: {
      type: String,
      enum: ['Active', 'Expiring Soon', 'Pending', 'Expired', 'No Agreement', 'No Activity', 'Terminated'],
      default: 'Active',
    },
    dateSigned:     { type: Date },
    expirationDate: { type: Date },

    // ── Contact (legacy single-value fields kept for backwards compat) ──
    contactPerson: { type: String },
    contactEmail:  { type: String },
    contactPhone:  { type: String },

    // ── Contact persons (multiple) ──
    contactPersons: [
      {
        name:            { type: String },
        email:           { type: String },
        phone:           { type: String },
        phoneCountryCode: { type: String, default: '' },
        _id:             false,
      },
    ],

    // ── Preferred means of communication (multi-select) ──
    // Migration note: legacy documents stored as a single String are displayed as-is
    preferredContact: {
      type: [String],
      default: [],
    },
    // ── Areas of Collaboration (multi-select) ──
    areasOfCollaboration: [{ type: String }],   // values from COLLAB_AREAS
    areasOther: { type: String },               // custom value when 'Other' is checked

    // ── Additional details ──
    disciplineCovered:  [{ type: String }],
    natureOfCooperation: { type: String },
    activityCode:  { type: String },
    activities:    [activitySchema],
    schoolYear:    { type: String },

    // ── CHED compliance ──
    chedIASDateRegistered: { type: Date },
    implementingUnit:      { type: String },
    withEvidence:          { type: Boolean, default: false },

    // ── Map pin ──
    googleMapsLink: { type: String },
    latitude:  { type: Number },
    longitude: { type: Number },
    isNational: { type: Boolean, default: false }, // true = Philippine domestic partner

    // ── Termination ──
    terminationDate:   { type: Date },
    terminationReason: { type: String, default: '' },

    notes: { type: String },
    website: { type: String },
  },
  { timestamps: true }
);

// Virtual: days before expiry
partnerSchema.virtual('daysBeforeExpiry').get(function () {
  if (!this.expirationDate) return null;
  const diff = new Date(this.expirationDate) - new Date();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

partnerSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Partner', partnerSchema);
module.exports.DOCUMENT_TYPES = DOCUMENT_TYPES;
module.exports.COLLAB_AREAS   = COLLAB_AREAS;
