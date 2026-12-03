/**
 * The signed-in user. Kept separate from auth.ts so data modules can ask "who is signed in?"
 * without importing sign-in logic (which itself depends on moderation).
 */
import { createStore } from './store';
import type { User } from './types';

export class NotSignedInError extends Error {}

const sessionStore = createStore<User | null>(null);

/**
 * Stands in for the viewer when nobody is signed in, so browse screens work for guests. Its id
 * matches no one, so nothing reads as theirs. Actions check isGuest() and ask them to log in.
 */
export const GUEST: User = { id: '', name: 'Guest', email: '', joinedAt: '1970-01-01T00:00:00Z', pickupWindows: [] };

export function isGuest(user: User) {
  return user === GUEST;
}

export const subscribeToSession = sessionStore.subscribe;
export const getSessionSnapshot = sessionStore.get;
/** The signed-in user, or GUEST. */
export const getViewerSnapshot = () => sessionStore.get() ?? GUEST;

export function startSession(user: User) {
  sessionStore.set(user);
}

export function endSession() {
  sessionStore.set(null);
}

/** The signed-in user's id. Only call from screens behind the auth guard. */
export function getCurrentUserId(): string {
  const user = sessionStore.get();
  if (!user) {
    throw new NotSignedInError('Not signed in.');
  }
  return user.id;
}
