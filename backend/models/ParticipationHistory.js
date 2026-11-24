const mongoose = require('mongoose');

const participationHistorySchema = new mongoose.Schema(
  {
    applicant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Applicant',
      required: true,
      index: true,
    },
    schoolYear:    { type: String },
    programType:   { type: String },
    activityName:  { type: String },
    mobilityType: {
      type: String,
      enum: [
        'Outbound Filipino Students',
        'Inbound Foreign Students',
        'IZN Involvement of Faculty',
        'Foreign Visitors',
      ],
    },
    activityType: {
      type: String,
      enum: [
        'Student Exchange', 'Faculty Exchange', 'Research',
        'Internship / Practicum', 'Dual Degree', 'Joint Program',
        'Conference / Event', 'Other',
      ],
    },
    activityTypeOther:  { type: String },
    activityStatus: {
      type: String,
      enum: ['Planned', 'Ongoing', 'Completed'],
      default: 'Planned',
    },
    activityStartDate: { type: Date },
    activityEndDate:   { type: Date },
    dateOfActivity:    { type: String },
    platform:          { type: String },
    natureOfInvolvement: { type: String },
    partnerInstitution: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Partner',
    },
    partnerInstitutionName: { type: String },
    sendingInstitution:     { type: String },
    narrativeReport:        { type: Boolean, default: false },
    evaluation:             { type: Boolean, default: false },
    socialMediaChecklist:   { type: Boolean, default: false },
    socialMediaLink:        { type: String },
    chedIASRegistration:    { type: Boolean, default: false },
    chedR02Submission:      { type: Boolean, default: false },
    chedEndorsement:        { type: Boolean, default: false },
    globalMobilityAwardQualifier: { type: Boolean, default: false },
    awardReceived:          { type: String },
    iznAwardReceived:       { type: String },
    status: {
      type: String,
      enum: ['New', 'Under Review', 'Accepted', 'Rejected'],
      default: 'New',
    },
    notes:         { type: String },
    recordedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    recordedByName: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ParticipationHistory', participationHistorySchema);
