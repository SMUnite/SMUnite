const mongoose = require('mongoose');

const applicantSchema = new mongoose.Schema(
  {
    studentName: { type: String, required: true },
    firstName:   { type: String },
    middleName:  { type: String },
    lastName:    { type: String },
    idNumber:    { type: String },
    courseAndYear: { type: String },
    studentLeadership: { type: String },
    programType: { type: String, required: true },
    partnerInstitution: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner' },
    partnerInstitutionName: { type: String },
    submittedDate: { type: Date, default: Date.now },
    // Mobility direction
    mobilityType: {
      type: String,
      enum: [
        'Outbound Filipino Students',
        'Inbound Foreign Students',
        'IZN Involvement of Faculty',
        'Foreign Visitors',
      ],
      default: 'Outbound Filipino Students',
    },
    dateOfArrival: { type: Date },
    // Pre / During / After mobility
    preMobility: { type: String },
    duringMobility: { type: String },
    afterMobility: { type: String },
    mobilityRequirement: { type: String },
    // File tracking
    filesSubmitted: { type: Number, default: 0 },
    filesRequired: { type: Number, default: 4 },
    status: {
      type: String,
      enum: ['New', 'Under Review', 'Accepted', 'Rejected'],
      default: 'New',
    },
    // Global Mobility Award
    globalMobilityAwardQualifier: { type: Boolean, default: false },
    awardReceived: { type: String },
    iznAwardReceived: { type: String },
    summaryPerPerson: { type: String },
    // Faculty / Visitor info
    isFaculty: { type: Boolean, default: false },
    isForeignVisitor: { type: Boolean, default: false },
    // Mobility direction for faculty (Inbound = visiting faculty, Outbound = SMU faculty going abroad)
    mobilityDirection: {
      type: String,
      enum: ['Inbound', 'Outbound'],
      default: null,
    },
    schoolYear: { type: String },
    notes: { type: String },
    // Spreadsheet-sourced fields
    school: { type: String },             // SAB, STEH, SEAIT, SHANS
    dateOfActivity: { type: String },     // stored as string to preserve original formatting
    natureOfInvolvement: { type: String },
    platform: { type: String },           // Physical / Online Course / Online
    sendingInstitution: { type: String }, // for inbound foreign students

    // Participant activity (linked to partner)
    activityType: {
      type: String,
      enum: ['Student Exchange', 'Faculty Exchange', 'Research', 'Internship / Practicum',
             'Dual Degree', 'Joint Program', 'Conference / Event', 'Other'],
    },
    activityTypeOther: { type: String },
    activityStartDate: { type: Date },
    activityEndDate:   { type: Date },
    activityStatus: {
      type: String,
      enum: ['Planned', 'Ongoing', 'Completed'],
      default: 'Planned',
    },

    // Document compliance tracking (from spreadsheet checklist columns)
    narrativeReport: { type: Boolean, default: false },
    evaluation: { type: Boolean, default: false },
    socialMediaChecklist: { type: Boolean, default: false },
    socialMediaLink: { type: String },
    chedIASRegistration: { type: Boolean, default: false },
    chedR02Submission: { type: Boolean, default: false },
    chedEndorsement: { type: Boolean, default: false },   // NEW
  },
  { timestamps: true }
);

module.exports = mongoose.model('Applicant', applicantSchema);
