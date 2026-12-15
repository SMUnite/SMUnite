const DB_NAME = 'smunite-offline-outbox';
const STORE_NAME = 'mutations';
const MAX_OUTBOX_ITEMS = 100;
const MAX_BODY_LENGTH = 1024 * 1024;
const PUBLIC_SUBMISSION_PATH = '/api/applicationforms';

let databasePromise;
let syncing = false;

function openDatabase() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('Offline storage is not available in this browser.'));
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  return databasePromise;
}

function runTransaction(mode, operation) {
  return openDatabase().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    const request = operation(transaction.objectStore(STORE_NAME));
    let result;

    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('Offline storage transaction aborted.'));
  }));
}

function notifyOutboxChanged() {
  window.dispatchEvent(new Event('smunite:outbox-changed'));
}

export function createId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();

  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function getHeader(headers, name) {
  if (headers?.get) return headers.get(name);
  const key = Object.keys(headers || {}).find(header => header.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

function getRequestPath(config) {
  const baseURL = (config.baseURL || window.location.origin).replace(/\/+$/, '');
  const requestURL = `${baseURL}/${String(config.url || '').replace(/^\/+/, '')}`;
  return new URL(requestURL, window.location.origin).pathname;
}

function getCurrentUser() {
  const stored = window.localStorage.getItem('smunite_user')
    || window.sessionStorage.getItem('smunite_user');
  if (!stored) return null;

  try {
    return JSON.parse(stored);
  } catch {
    throw new Error('The saved sign-in data is invalid. Sign in again before saving changes offline.');
  }
}

function getSerializableBody(data) {
  if (data === undefined) return { body: null, hasBody: false };
  if (typeof FormData !== 'undefined' && data instanceof FormData) return null;
  if (typeof Blob !== 'undefined' && data instanceof Blob) return null;
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) return null;

  let body;
  try {
    body = typeof data === 'string' ? JSON.parse(data) : JSON.parse(JSON.stringify(data));
  } catch {
    return null;
  }

  const serialized = JSON.stringify(body);
  if (new TextEncoder().encode(serialized).byteLength > MAX_BODY_LENGTH) return null;
  return { body, hasBody: true };
}

function isQueueablePath(path, method) {
  if (!path.includes('/api/')) return false;
  if (path.includes('/api/auth/') || path.includes('/api/admin/')) return false;
  if (path.endsWith('/api/applicationforms/repair-accepted')) return false;
  if (path.endsWith('/api/ranking/calculate')) return false;

  if (path.includes('/api/documents/')) {
    return method === 'put'
      && (path.endsWith('/archive') || path.endsWith('/unarchive'));
  }
  if (path.startsWith('/api/documents')) return false;

  return [
    '/api/applicationforms',
    '/api/partners',
    '/api/applicants',
    '/api/events',
    '/api/memberships',
    '/api/chedactivities',
    '/api/ranking',
  ].some(root => path === root || path.startsWith(`${root}/`));
}

export function shouldQueueRequest(config) {
  if (!config || config.__offlineReplay) return false;

  const method = String(config.method || 'get').toLowerCase();
  if (!['post', 'put', 'patch', 'delete'].includes(method)) return false;

  const path = getRequestPath(config);
  if (!isQueueablePath(path, method)) return false;

  const isPublicSubmission = method === 'post' && path === PUBLIC_SUBMISSION_PATH;
  if (!isPublicSubmission && !getHeader(config.headers, 'Authorization')) return false;

  return getSerializableBody(config.data) !== null;
}

export async function enqueueOfflineRequest(config) {
  if (!shouldQueueRequest(config)) return null;

  const method = String(config.method || 'get').toLowerCase();
  const path = getRequestPath(config);
  const serializedBody = getSerializableBody(config.data);
  const isPublicSubmission = method === 'post' && path === PUBLIC_SUBMISSION_PATH;
  const user = isPublicSubmission ? null : getCurrentUser();
  if (!isPublicSubmission && !user?._id) {
    throw new Error('Sign in again before saving changes offline.');
  }

  const existingItems = await getOutboxItems();
  if (existingItems.length >= MAX_OUTBOX_ITEMS) {
    throw new Error('The offline queue is full. Reconnect and sync pending changes before adding more.');
  }

  const item = {
    id: createId(),
    method,
    url: config.url,
    baseURL: config.baseURL,
    params: config.params || null,
    body: serializedBody.body,
    hasBody: serializedBody.hasBody,
    path,
    idempotencyKey: getHeader(config.headers, 'Idempotency-Key') || createId(),
    ownerId: user?._id || null,
    createdAt: new Date().toISOString(),
    state: 'pending',
    failure: null,
  };

  await runTransaction('readwrite', store => store.add(item));
  notifyOutboxChanged();
  return item;
}

export async function getOutboxItems() {
  const items = await runTransaction('readonly', store => store.getAll());
  return items.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

export async function removeOutboxItem(id) {
  await runTransaction('readwrite', store => store.delete(id));
  notifyOutboxChanged();
}

async function updateOutboxItem(id, changes) {
  const items = await getOutboxItems();
  const item = items.find(entry => entry.id === id);
  if (!item) return;
  await runTransaction('readwrite', store => store.put({ ...item, ...changes }));
  notifyOutboxChanged();
}

export async function retryOutboxItem(id, api) {
  await updateOutboxItem(id, { state: 'pending', failure: null });
  return syncOutbox(api);
}

export async function syncOutbox(api) {
  if (!navigator.onLine || syncing) return;

  const run = async () => {
    if (syncing) return;
    syncing = true;
    try {
      const user = getCurrentUser();
      const userId = user?._id || null;
      const items = await getOutboxItems();

      for (const item of items) {
        if (item.ownerId && item.ownerId !== userId) continue;
        if (item.state === 'failed') break;
        if (item.state === 'waiting-auth' && item.ownerId !== userId) continue;

        try {
          await api.request({
            method: item.method,
            url: item.url,
            baseURL: item.baseURL,
            params: item.params,
            data: item.hasBody ? item.body : undefined,
            headers: { 'Idempotency-Key': item.idempotencyKey },
            __offlineReplay: true,
          });
          await removeOutboxItem(item.id);
        } catch (error) {
          if (!error.response) break;

          if (error.response.status === 401 || error.response.status === 403) {
            await updateOutboxItem(item.id, {
              state: 'waiting-auth',
              failure: 'Sign in as the same account to sync this change.',
            });
          } else {
            await updateOutboxItem(item.id, {
              state: 'failed',
              failure: `The server rejected this change (HTTP ${error.response.status}). Review it and submit it again.`,
            });
          }
          break;
        }
      }
    } finally {
      syncing = false;
    }
  };

  if (navigator.locks?.request) {
    await navigator.locks.request('smunite-outbox-sync', run);
  } else {
    await run();
  }
}
