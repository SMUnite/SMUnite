const RankingConfig = require('../models/RankingConfig');

const DEFAULT_CONFIG = {
  criteria: [
    {
      name: 'Collaboration Activities',
      description: 'Number of completed collaborative events and activities conducted with the partner within the evaluation period.',
      weight: 0.30,
      ratingDescriptions: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" },
      ratingThresholds: {
        type: 'count',
        ratings: [
          { minValue: 1, maxValue: 1, rating: 1 },
          { minValue: 2, maxValue: 3, rating: 2 },
          { minValue: 4, maxValue: 6, rating: 3 },
          { minValue: 7, maxValue: 9, rating: 4 },
          { minValue: 10, maxValue: 99999, rating: 5 },
        ],
      },
    },
    {
      name: 'Student and Faculty Mobility',
      description: 'Number of accepted student and faculty mobility records linked to the partner within the evaluation period.',
      weight: 0.25,
      ratingDescriptions: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" },
      ratingThresholds: {
        type: 'count',
        ratings: [
          { minValue: 1, maxValue: 1, rating: 1 },
          { minValue: 2, maxValue: 3, rating: 2 },
          { minValue: 4, maxValue: 6, rating: 3 },
          { minValue: 7, maxValue: 9, rating: 4 },
          { minValue: 10, maxValue: 99999, rating: 5 },
        ],
      },
    },
    {
      name: 'Joint Academic and Research Engagement',
      description: 'Number of approved or submitted CHED activities involving the partner within the evaluation period.',
      weight: 0.20,
      ratingDescriptions: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" },
      ratingThresholds: {
        type: 'count',
        ratings: [
          { minValue: 1, maxValue: 1, rating: 1 },
          { minValue: 2, maxValue: 3, rating: 2 },
          { minValue: 4, maxValue: 6, rating: 3 },
          { minValue: 7, maxValue: 9, rating: 4 },
          { minValue: 10, maxValue: 99999, rating: 5 },
        ],
      },
    },
    {
      name: 'Partnership Continuity',
      description: 'Number of distinct school years with recorded partnership activity within the evaluation period.',
      weight: 0.15,
      ratingDescriptions: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" },
      ratingThresholds: {
        type: 'years',
        ratings: [
          { minValue: 1, maxValue: 1, rating: 1 },
          { minValue: 2, maxValue: 2, rating: 2 },
          { minValue: 3, maxValue: 3, rating: 3 },
          { minValue: 4, maxValue: 4, rating: 4 },
          { minValue: 5, maxValue: 99999, rating: 5 },
        ],
      },
    },
    {
      name: 'Recent Engagement',
      description: 'Days elapsed since the most recent collaboration activity with the partner. Fewer days means higher engagement.',
      weight: 0.10,
      ratingDescriptions: { "1": "Poor", "2": "Fair", "3": "Good", "4": "Very Good", "5": "Excellent" },
      ratingThresholds: {
        type: 'days',
        ratings: [
          { minValue: 0, maxValue: 90, rating: 5 },
          { minValue: 91, maxValue: 180, rating: 4 },
          { minValue: 181, maxValue: 270, rating: 3 },
          { minValue: 271, maxValue: 365, rating: 2 },
          { minValue: 366, maxValue: 99999, rating: 1 },
        ],
        noActivity: 'NA',
      },
    },
  ],
  classificationTiers: [
    { label: 'Highly Active', minScore: 4.50, maxScore: 5.00 },
    { label: 'Active', minScore: 3.50, maxScore: 4.49 },
    { label: 'Moderately Active', minScore: 2.50, maxScore: 3.49 },
    { label: 'Low Activity', minScore: 1.50, maxScore: 2.49 },
    { label: 'Inactive', minScore: 1.00, maxScore: 1.49 },
  ],
  evaluationPeriodYears: 3,
};

const seedRankingConfig = async () => {
  try {
    const existing = await RankingConfig.findOne();
    if (existing) {
      console.log('RankingConfig already exists, skipping seed.');
      return;
    }
    await RankingConfig.create(DEFAULT_CONFIG);
    console.log('RankingConfig seeded.');
  } catch (err) {
    console.error('RankingConfig seed error:', err.message);
  }
};

module.exports = seedRankingConfig;
