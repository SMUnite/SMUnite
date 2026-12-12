const mongoose = require('mongoose');

const supportingRecordSchema = new mongoose.Schema({
  recordType: String,
  recordId: mongoose.Schema.Types.ObjectId,
  description: String,
}, { _id: false });

const criteriaRatingSchema = new mongoose.Schema({
  criteriaName: String,
  systemSuggestedRating: { type: Number, default: null },
  rating: { type: Number, default: null },
  isNA: { type: Boolean, default: false },
  weightUsed: Number,
  effectiveWeight: Number,
  weightedScore: { type: Number, default: null },
  supportingRecords: { type: [supportingRecordSchema], default: [] },
  manualNote: String,
}, { _id: false });

const partnerEvaluationSchema = new mongoose.Schema({
  partner: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
  evaluationPeriod: {
    startDate: Date,
    endDate: Date,
  },
  criteriaRatings: [criteriaRatingSchema],
  totalScore: { type: Number, default: null },
  classification: { type: String, default: 'Not Yet Evaluated' },
  lastCollaborationDate: { type: Date, default: null },
  completedActivityCount: { type: Number, default: 0 },
  evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  evaluatedAt: { type: Date, default: Date.now },
  adjustmentReason: String,
  rankingConfigSnapshot: { type: mongoose.Schema.Types.Mixed },
  isManualOverride: { type: Boolean, default: false },
}, { timestamps: true });

partnerEvaluationSchema.index({ partner: 1, evaluatedAt: -1 });

module.exports = mongoose.model('PartnerEvaluation', partnerEvaluationSchema);
