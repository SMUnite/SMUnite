const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    description: { type: String },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    performedByName: { type: String },
    relatedTo: { type: String }, // e.g. partner name, document name
    category: {
      type: String,
      enum: [
        'Document Upload',
        'Partner Added',
        'Renewal Pending',
        'Application Approved',
        'Application Rejected',
        'MOU Expired',
        'MOU Signed',
        'Partner Updated',
        'User Action',
        'Other',
      ],
      default: 'Other',
    },
  },
  {
    previousValue: { type: mongoose.Schema.Types.Mixed },
    newValue:      { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ActivityLog', activityLogSchema);
