const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    documentName: { type: String, required: true },
    partner: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner' },
    partnerName: { type: String },
    type: {
      type: String,
      enum: [
        // Agreement types (from Linkages spreadsheet)
        'MOU',
        'MOA',
        'Framework of Cooperation',
        'Student Exchange Agreement',
        'Agreement regarding Cooperation',
        'Affiliation Agreement',
        // Compliance documents (from IZN Activities spreadsheet)
        'Narrative Report',
        'Evaluation',
        'Social Media Post',
        'CHED IAS Registration',
        'CHED R02 Report',
        'CHED IAS Linkage Registry',
        'Evidence',
        // General
        'Accomplishment Report',
        'Report',
        'Template',
        'Other',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['Signed', 'Draft', 'Under Review', 'Expired', 'Submitted', 'Pending'],
      default: 'Draft',
    },
    schoolYear: { type: String },
    year: { type: Number },
    // Inbound / Outbound / Faculty tracking
    mobility: {
      type: String,
      enum: ['Inbound', 'Outbound', 'Faculty', 'N/A'],
      default: 'N/A',
    },
    // Link to a specific participant (for narrative reports, evaluations, etc.)
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'Applicant' },
    applicantName: { type: String },
    // External link (e.g. Google Drive links from spreadsheet)
    externalLink: { type: String },
    // Accomplishment report flag
    isAccomplishmentReport: { type: Boolean, default: false },
    filePath: { type: String },
    fileSize: { type: String },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedByName: { type: String },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
