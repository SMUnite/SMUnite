import React, { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import {
  getOutboxItems,
  removeOutboxItem,
  retryOutboxItem,
  syncOutbox,
} from '../api/offlineOutbox';
import { useAuth } from '../context/AuthContext';
import './OfflineSyncStatus.css';

function describeItem(item) {
  const labels = {
    applicants: 'Applicants',
    applicationforms: 'Applications',
    chedactivities: 'CHED activities',
    events: 'Events',
    memberships: 'Memberships',
    partners: 'Partners',
    ranking: 'Rankings',
    documents: 'Documents',
  };
  const moduleName = Object.entries(labels).find(([key]) => item.path.includes(`/api/${key}`))?.[1]
    || 'System';
  const action = item.method === 'post' ? 'Create'
    : item.method === 'delete' ? 'Delete'
      : 'Update';
  return `${moduleName} · ${action}`;
}

export default function OfflineSyncStatus() {
  const { user } = useAuth();
  const [online, setOnline] = useState(navigator.onLine);
  const [items, setItems] = useState([]);
  const [storageError, setStorageError] = useState('');
  const [syncing, setSyncing] = useState(false);

  const refreshItems = useCallback(async () => {
    try {
      setItems(await getOutboxItems());
      setStorageError('');
    } catch (error) {
      console.error('Unable to read the offline queue:', error);
      setStorageError('Offline storage is unavailable. Changes cannot be queued on this device.');
    }
  }, []);

  const runSync = useCallback(async () => {
    if (!navigator.onLine) return;
    setSyncing(true);
    try {
      await syncOutbox(api);
    } catch (error) {
      console.error('Unable to sync offline changes:', error);
      setStorageError('Could not access the offline queue. Keep this page open and try again.');
    } finally {
      setSyncing(false);
      await refreshItems();
    }
  }, [refreshItems]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      runSync();
    };
    const goOffline = () => setOnline(false);
    const queueChanged = () => refreshItems();

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('smunite:outbox-changed', queueChanged);
    refreshItems();

    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('smunite:outbox-changed', queueChanged);
    };
  }, [refreshItems, runSync]);

  useEffect(() => {
    if (online) runSync();
  }, [online, user?._id, runSync]);

  const visibleItems = items.filter(item => !item.ownerId || item.ownerId === user?._id);
  const failedItems = visibleItems.filter(item => item.state === 'failed' || item.state === 'waiting-auth');
  const pendingCount = visibleItems.filter(item => item.state === 'pending').length;
  const isVisible = !online || visibleItems.length > 0 || storageError;

  const discardItem = async (item) => {
    if (!window.confirm('Discard this unsynced change from this device? It will not be sent to SMUnite.')) return;
    try {
      await removeOutboxItem(item.id);
      await refreshItems();
    } catch (error) {
      console.error('Unable to discard the offline change:', error);
      setStorageError('Could not remove this queued change from offline storage.');
    }
  };

  const handleRetry = async (item) => {
    setSyncing(true);
    try {
      await retryOutboxItem(item.id, api);
    } catch (error) {
      console.error('Unable to retry the offline change:', error);
      setStorageError('Could not retry the queued change.');
    } finally {
      setSyncing(false);
      await refreshItems();
    }
  };

  if (!isVisible) return null;

  return (
    <aside className="offline-sync" aria-live="polite" aria-label="Offline and sync status">
      <div className="offline-sync__heading">
        <strong>{online ? 'Connection restored' : 'You’re offline'}</strong>
        <span className={`offline-sync__dot${online ? ' is-online' : ''}`} />
      </div>
      <p>
        {!online
          ? 'Eligible changes are stored on this device and will sync when the app is online again.'
          : syncing
            ? 'Syncing queued changes…'
            : pendingCount > 0
              ? `${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting to sync.`
              : visibleItems.length > 0
                ? 'Review changes that need attention below.'
                : 'Queued changes have been synced.'}
      </p>
      {storageError && <p className="offline-sync__error">{storageError}</p>}
      {failedItems.map(item => (
        <div className="offline-sync__item" key={item.id}>
          <div>
            <strong>{describeItem(item)}</strong>
            <span>{item.failure || 'This change needs attention.'}</span>
          </div>
          <div className="offline-sync__actions">
            {item.state === 'waiting-auth' && <button type="button" onClick={() => handleRetry(item)} disabled={!online || syncing}>Retry</button>}
            {item.state === 'failed' && <button type="button" onClick={() => handleRetry(item)} disabled={!online || syncing}>Retry</button>}
            <button type="button" className="is-secondary" onClick={() => discardItem(item)}>Discard</button>
          </div>
        </div>
      ))}
    </aside>
  );
}
