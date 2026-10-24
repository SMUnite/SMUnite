const mongoose = require('mongoose');

const applicationFormSchema = new mongoose.Schema(
  {
    // Activity details
    internalizationActivity: { type: String },
    eventRef:               { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    chedActivityRef:        { type: mongoose.Schema.Types.ObjectId, ref: 'ChedActivity' },
    dateOfActivity:         { type: String },
    placeOfActivity:        { type: String },
    sponsors:               { type: String },
    internationalPartners:  { type: String },
    dateOfApplication:      { type: Date, default: Date.now },
    reasonForApplying:      { type: String },

    // Personal details
    name:               { type: String, required: true },
    homeAddress:        { type: String },
    dateOfBirth:        { type: Date },
    placeOfBirth:       { type: String },
    contactNumber:      { type: String },
    email:              { type: String },
    facebookName:       { type: String },
    passportNumber:     { type: String },
    passportValidUntil: { type: Date },

    // Academic background
    courseAndYear:              { type: String },
    coCurricularAffiliations:   { type: String },
    positionRole:               { type: String },
    activitiesConducted:        { type: String },

    // Extra-curricular
    extraCurricularAffiliations:   { type: String },
    extraActivitiesConducted:      { type: String },

    // Internationalization exposures
    internationalMobilityExperience: { type: String },

    // Admin
    status: {
      type: String,
      enum: ['Pending', 'Accepted', 'Rejected'],
      default: 'Pending',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ApplicationForm', applicationFormSchema);
