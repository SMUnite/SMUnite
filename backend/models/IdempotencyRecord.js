const mongoose = require('mongoose');

const idempotencyRecordSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  method: { type: String, required: true },
  path: { type: String, required: true },
  state: { type: String, enum: ['processing', 'completed'], default: 'processing' },
  statusCode: { type: Number },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true });

module.exports = mongoose.model('IdempotencyRecord', idempotencyRecordSchema);
