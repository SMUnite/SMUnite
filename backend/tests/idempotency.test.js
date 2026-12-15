const test = require('node:test');
const assert = require('node:assert/strict');
const IdempotencyRecord = require('../models/IdempotencyRecord');
const idempotency = require('../middleware/idempotency');

const records = new Map();
IdempotencyRecord.findOne = ({ key }) => ({
  lean: async () => records.get(key) || null,
});
IdempotencyRecord.create = async (record) => {
  if (records.has(record.key)) {
    const error = new Error('Duplicate key');
    error.code = 11000;
    throw error;
  }
  records.set(record.key, { ...record, state: 'processing' });
};
IdempotencyRecord.updateOne = async ({ key }, update) => {
  const record = records.get(key);
  if (record) Object.assign(record, update.$set);
};
IdempotencyRecord.deleteOne = async ({ key }) => records.delete(key);

function request(key, path = '/api/partners') {
  return {
    method: 'POST',
    originalUrl: path,
    get: (name) => name === 'Idempotency-Key' ? key : undefined,
  };
}

function response(req) {
  return {
    req,
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function waitForWrite() {
  await new Promise(resolve => setImmediate(resolve));
}

test('replays a completed mutation without storing its response body', async () => {
  records.clear();
  const firstReq = request('request-1');
  const firstRes = response(firstReq);
  let dispatchCount = 0;
  await idempotency(firstReq, firstRes, () => { dispatchCount += 1; });

  firstRes.status(201).json({ privateData: 'not persisted' });
  await waitForWrite();

  assert.equal(records.get('request-1').state, 'completed');
  assert.equal('responseBody' in records.get('request-1'), false);

  const replayReq = request('request-1');
  const replayRes = response(replayReq);
  await idempotency(replayReq, replayRes, () => { dispatchCount += 1; });

  assert.equal(dispatchCount, 1);
  assert.equal(replayRes.statusCode, 201);
  assert.deepEqual(replayRes.body, { idempotentReplay: true });
});

test('does not allow a key to be reused for a different endpoint', async () => {
  records.clear();
  records.set('request-2', {
    key: 'request-2',
    method: 'POST',
    path: '/api/partners',
    state: 'completed',
    statusCode: 201,
  });
  const req = request('request-2', '/api/applicants');
  const res = response(req);

  await idempotency(req, res, () => assert.fail('Mismatched request must not run.'));

  assert.equal(res.statusCode, 409);
});

test('releases the key after an authentication rejection', async () => {
  records.clear();
  const req = request('request-3');
  const res = response(req);
  await idempotency(req, res, () => {});

  res.status(401).json({ message: 'Unauthorized' });
  await waitForWrite();

  assert.equal(records.has('request-3'), false);
});
