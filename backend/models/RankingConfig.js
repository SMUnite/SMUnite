const mongoose = require('mongoose');

const rankingConfigSchema = new mongoose.Schema({
  criteria: [{
    name: String,
    description: String,
    weight: Number,
    ratingDescriptions: { type: mongoose.Schema.Types.Mixed, default: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" } },
    ratingThresholds: { type: mongoose.Schema.Types.Mixed },
  }],
  classificationTiers: [{ label: String, minScore: Number, maxScore: Number }],
  evaluationPeriodYears: { type: Number, default: 3 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedAt: Date,
}, { timestamps: true });

module.exports = mongoose.model('RankingConfig', rankingConfigSchema);
