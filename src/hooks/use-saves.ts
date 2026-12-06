import { useMemo, useState, useSyncExternalStore } from 'react';

import { useListings } from '@/hooks/use-listings';
import { useCurrentUser } from '@/hooks/use-session';
import { getSaveCountsSnapshot, getSavesSnapshot, subscribeToSaveCounts, subscribeToSaves } from '@/lib/data/saves';
import type { Listing } from '@/lib/data/types';

/** The signed-in user's saves. */
function useAllSaves() {
  return useSyncExternalStore(subscribeToSaves, getSavesSnapshot, getSavesSnapshot);
}

/** Whether the signed-in user saved the listing, and how many people saved it in total. */
export function useSaveState(listingId: string) {
  const saves = useAllSaves();
  const counts = useSyncExternalStore(subscribeToSaveCounts, getSaveCountsSnapshot, getSaveCountsSnapshot);
  const user = useCurrentUser();
  return useMemo(
    () => ({
      isSaved: saves.some((save) => save.listingId === listingId && save.userId === user.id),
      count: counts[listingId] ?? 0,
    }),
    [saves, counts, listingId, user.id],
  );
}

/** Listings the user saved, most recently saved first. */
export function useSavedListings(userId: string) {
  const saves = useAllSaves();
  const listings = useListings();
  return useMemo(
    () =>
      saves
        .filter((save) => save.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((save) => listings.find((listing) => listing.id === save.listingId))
        .filter((listing) => listing !== undefined),
    [saves, listings, userId],
  );
}

/**
 * Your saved pieces, but ones you unsave stay where they are until you leave the page, with the hanger
 * off, so a mistaken tap doesn't make a piece vanish. Tapping the hanger again saves it back.
 */
export function useSavedListingsKeepingUnsaved(userId: string) {
  const saved = useSavedListings(userId);
  const [shown, setShown] = useState<Listing[]>(saved);
  const added = saved.filter((listing) => !shown.some((item) => item.id === listing.id));
  // Newly saved pieces (e.g. from another tab) join at the top. Adjusting state while rendering is
  // React's pattern for state that follows a prop.
  if (added.length > 0) setShown([...added, ...shown]);
  const list = added.length > 0 ? [...added, ...shown] : shown;
  // Show each piece's latest details.
  return list.map((item) => saved.find((listing) => listing.id === item.id) ?? item);
}
