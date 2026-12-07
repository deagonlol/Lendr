import { useSyncExternalStore } from 'react';

import { askToSignIn } from '@/components/sign-in-prompt';
import { getSessionSnapshot, getViewerSnapshot, isGuest, subscribeToSession } from '@/lib/data/auth';
import type { User } from '@/lib/data/types';

/** The signed-in user, or null when signed out. */
export function useSession() {
  return useSyncExternalStore(subscribeToSession, getSessionSnapshot, getSessionSnapshot);
}

/**
 * The signed-in user, or the GUEST stand-in when browsing signed out. Never throws, so screens
 * that guests can open (and screens re-rendering during sign-out) don't crash.
 */
export function useCurrentUser(): User {
  return useSyncExternalStore(subscribeToSession, getViewerSnapshot, getViewerSnapshot);
}

/** True when browsing without an account. */
export function useIsGuest() {
  return isGuest(useCurrentUser());
}

/**
 * For actions that need an account: shows guests the log in pop-up and returns false. Use as
 * `if (!requireSignIn('Log in to save favorites.')) return;` at the top of a handler.
 */
export function requireSignIn(message?: string) {
  if (getSessionSnapshot()) return true;
  askToSignIn(message);
  return false;
}
