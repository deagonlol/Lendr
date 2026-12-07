/**
 * When this person last opened Notifications, so the feed can split New from Earlier and the
 * bell can count what's new. Stored on the device, per account.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createStore } from './data/store';

const keyFor = (userId: string) => `lendr.notifications.seen.v1.${userId}`;

/** Never opened: count only the last few days as new, so a first look isn't a wall of badges. */
const FIRST_LOOK_DAYS = 3;

/** userId → last opened (ms). Missing until it has loaded. */
const seenStore = createStore<Record<string, number>>({});
const loading = new Set<string>();

export const subscribeToSeen = seenStore.subscribe;
export const getSeenSnapshot = seenStore.get;

/** Loads the saved time once per account. */
export function loadSeen(userId: string) {
  if (loading.has(userId) || seenStore.get()[userId] !== undefined) return;
  loading.add(userId);
  AsyncStorage.getItem(keyFor(userId))
    .catch(() => null)
    .then((saved) => {
      const fallback = Date.now() - FIRST_LOOK_DAYS * 24 * 60 * 60 * 1000;
      const value = saved ? Number(saved) : fallback;
      // Opening the screen may already have set a newer time while this loaded.
      if (seenStore.get()[userId] === undefined) {
        seenStore.set({ ...seenStore.get(), [userId]: Number.isFinite(value) ? value : fallback });
      }
    });
}

export function markSeen(userId: string, at = Date.now()) {
  seenStore.set({ ...seenStore.get(), [userId]: at });
  AsyncStorage.setItem(keyFor(userId), String(at)).catch(() => {
    // Not worth bothering anyone about; the bell just counts again next launch.
  });
}
