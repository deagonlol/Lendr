import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { useListings, useOrderListings } from '@/hooks/use-listings';
import { useNow } from '@/hooks/use-now';
import { useProposals } from '@/hooks/use-proposals';
import { useRentals } from '@/hooks/use-rentals';
import { useReviewsAbout } from '@/hooks/use-reviews';
import { useSales } from '@/hooks/use-sales';
import { useCurrentUser } from '@/hooks/use-session';
import { feedFor, time } from '@/lib/data/feed';
import { getConversationsSnapshot, getMessagesSnapshot, subscribeToConversations, subscribeToMessages } from '@/lib/data/messages';
import { notificationPlans } from '@/lib/data/notification-plans';
import { getUsersSnapshot, subscribeToUsers } from '@/lib/data/users';
import { getSeenSnapshot, loadSeen, subscribeToSeen } from '@/lib/notifications-seen';
import { listenForNotificationOpens, syncScheduledNotifications } from '@/lib/schedule-reminders';

/**
 * The notifications feed (what happened, newest first), when the person last opened it, and how
 * many items are newer than that, for the bell.
 */
export function useFeed() {
  const user = useCurrentUser();
  const rentals = useRentals();
  const sales = useSales();
  const proposals = useProposals();
  const reviews = useReviewsAbout(user.id);
  const liveListings = useListings();
  const orderListings = useOrderListings();
  // Past orders' listings too, so a deleted or paused item still has its name here.
  const listings = useMemo(() => [...liveListings, ...orderListings], [liveListings, orderListings]);
  const conversations = useSyncExternalStore(subscribeToConversations, getConversationsSnapshot, getConversationsSnapshot);
  const messages = useSyncExternalStore(subscribeToMessages, getMessagesSnapshot, getMessagesSnapshot);
  const users = useSyncExternalStore(subscribeToUsers, getUsersSnapshot, getUsersSnapshot);
  const seen = useSyncExternalStore(subscribeToSeen, getSeenSnapshot, getSeenSnapshot);
  const now = useNow();

  useEffect(() => loadSeen(user.id), [user.id]);

  const items = useMemo(() => {
    const mine = new Set(
      conversations.filter((conversation) => conversation.participantIds.includes(user.id)).map((c) => c.id)
    );
    return feedFor(
      {
        userId: user.id,
        rentals,
        sales,
        proposals,
        reviews,
        messages: messages.filter((message) => mine.has(message.conversationId)),
        listings,
        users,
      },
      now
    );
  }, [user.id, rentals, sales, proposals, reviews, conversations, messages, listings, users, now]);

  const seenAt = seen[user.id];
  // Until the saved time loads, show nothing as new rather than flashing a count.
  const newCount = seenAt === undefined ? 0 : items.filter((item) => time(item.at) > seenAt).length;
  return { items, seenAt, newCount };
}

/** Keeps the device's scheduled pickup and return alerts in step with open borrows. */
export function useScheduleReminders() {
  const user = useCurrentUser();
  const rentals = useRentals();
  const listings = useListings();
  const now = useNow();
  const plans = useMemo(
    () => notificationPlans({ userId: user.id, rentals, listings, now }),
    [user.id, rentals, listings, now]
  );

  useEffect(() => {
    void syncScheduledNotifications(plans);
  }, [plans]);

  useEffect(() => listenForNotificationOpens((url) => router.push(url as Href)), []);
}
