import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { location: { origin: 'http://localhost:3000' } };
const { shouldQueueRequest } = await import('./offlineOutbox.js');

const apiConfig = (method, url, overrides = {}) => ({
  method,
  url,
  baseURL: 'http://localhost:5000/api',
  headers: { Authorization: 'Bearer test-token' },
  data: { sample: true },
  ...overrides,
});

test('queues standard authenticated JSON changes and public applications', () => {
  assert.equal(shouldQueueRequest(apiConfig('put', '/partners/123')), true);
  assert.equal(shouldQueueRequest(apiConfig('delete', '/applicants/123')), true);
  assert.equal(shouldQueueRequest(apiConfig('post', '/applicationforms', {
    headers: {},
  })), true);
});

test('does not queue login, server-only jobs, document uploads, or file bodies', () => {
  assert.equal(shouldQueueRequest(apiConfig('post', '/auth/login')), false);
  assert.equal(shouldQueueRequest(apiConfig('post', '/ranking/calculate')), false);
  assert.equal(shouldQueueRequest(apiConfig('post', '/applicationforms/repair-accepted')), false);
  assert.equal(shouldQueueRequest(apiConfig('post', '/documents')), false);

  const formData = new FormData();
  formData.append('file', new Blob(['document']));
  assert.equal(shouldQueueRequest(apiConfig('post', '/partners', { data: formData })), false);
});

test('allows document archive toggles but not document content changes', () => {
  assert.equal(shouldQueueRequest(apiConfig('put', '/documents/123/archive')), true);
  assert.equal(shouldQueueRequest(apiConfig('delete', '/documents/123')), false);
});
