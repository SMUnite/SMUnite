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

    // Personal details — name parts
    studentId:          { type: String },        // student ID / school ID number
    idNumber:           { type: String },        // Student ID / Employee ID / Passport No.
    prefix:             { type: String },        // Mr. / Ms. / Dr. etc.
    firstName:          { type: String, required: true },
    middleName:         { type: String },
    lastName:           { type: String, required: true },
    suffix:             { type: String },        // Jr. / Sr. / II etc.
    name:               { type: String },        // composed full name (auto-filled on save)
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

    // Applicant type
    applicantType: {
      type: String,
      enum: ['Student', 'Faculty/Staff'],
      required: false,
    },

    // Faculty/Staff professional background (optional, for backward compat)
    department: { type: String },
    positionDesignation: { type: String },
    yearsOfService: { type: Number },
    professionalAffiliations: { type: String },
    relevantProjects: { type: String },

    // Faculty/Staff professional background — EOMS-IZN-FO-004 Rev.01 fields
    currentDesignation:      { type: String },
    officeUnit:              { type: String },
    yearsInService:          { type: Number },
    employmentStatus:        { type: String },
    educationalAttainment:   { type: String },
    professionalAffiliation: { type: String },

    // Form metadata
    formType:     { type: String },   // 'student' | 'faculty'
    mobilityType: { type: String },   // e.g. 'IZN Involvement of Faculty'

    // Faculty personal: single complete name + current address
    completeName:   { type: String },
    currentAddress: { type: String },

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
