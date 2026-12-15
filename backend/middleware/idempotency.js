const IdempotencyRecord = require('../models/IdempotencyRecord');

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const RETENTION_DAYS = 90;

function respondFromRecord(req, res, record) {
  if (record.method !== req.method || record.path !== req.originalUrl.split('?')[0]) {
    return res.status(409).json({ message: 'This idempotency key was already used for a different request.' });
  }
  if (record.state === 'completed') {
    return res.status(record.statusCode).json({ idempotentReplay: true });
  }
  return res.status(409).json({ message: 'This change is already being processed. Retry it shortly.' });
}

async function findRecord(key) {
  return IdempotencyRecord.findOne({ key }).lean();
}

module.exports = async function idempotency(req, res, next) {
  const key = req.get('Idempotency-Key');
  const path = req.originalUrl.split('?')[0];
  if (!MUTATION_METHODS.has(req.method) || !key || path === '/api/auth/login') return next();
  if (key.length > 128) {
    return res.status(400).json({ message: 'Idempotency key is too long.' });
  }

  try {
    let record = await findRecord(key);
    if (record) return respondFromRecord(req, res, record);

    const expiresAt = new Date(Date.now() + RETENTION_DAYS * 24 * 60 * 60 * 1000);
    try {
      await IdempotencyRecord.create({ key, method: req.method, path, expiresAt });
    } catch (error) {
      if (error.code !== 11000) throw error;
      record = await findRecord(key);
      if (record) return respondFromRecord(req, res, record);
      throw error;
    }

    const originalJson = res.json.bind(res);
    let responseStarted = false;
    res.json = (body) => {
      if (responseStarted) return originalJson(body);
      responseStarted = true;

      const persistResponse = res.statusCode === 401 || res.statusCode === 403
        ? IdempotencyRecord.deleteOne({ key })
        : IdempotencyRecord.updateOne(
          { key, state: 'processing' },
          {
            $set: {
              state: 'completed',
              statusCode: res.statusCode,
              expiresAt: new Date(Date.now() + RETENTION_DAYS * 24 * 60 * 60 * 1000),
            },
          }
        );

      persistResponse
        .then(() => originalJson(body))
        .catch((error) => {
          console.error('[idempotency] Failed to persist response:', error.message);
          originalJson(body);
        });
      return res;
    };

    next();
  } catch (error) {
    next(error);
  }
};
