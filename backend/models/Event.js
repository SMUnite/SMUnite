const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    // Core info
    eventName:  { type: String, required: true },
    description:{ type: String },
    venue:      { type: String },

    // Dates
    startDate:  { type: Date, required: true },
    endDate:    { type: Date },

    // Status
    status: {
      type: String,
      enum: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'],
      default: 'Upcoming',
    },

    // Collaborating partner institutions (refs + free-text)
    collaborators: [
      {
        partner:         { type: mongoose.Schema.Types.ObjectId, ref: 'Partner' },
        partnerName:     { type: String },   // denormalised for display
        role:            { type: String },   // e.g. "Co-organiser", "Sponsor"
        _id: false,
      },
    ],

    // Participants (applicants/students)
    participants: [
      {
        applicant:       { type: mongoose.Schema.Types.ObjectId, ref: 'Applicant' },
        participantName: { type: String },   // denormalised
        role:            { type: String },   // e.g. "Delegate", "Speaker"
        _id: false,
      },
    ],

    notes:     { type: String },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Event', eventSchema);
