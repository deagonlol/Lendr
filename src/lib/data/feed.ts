/**
 * The notifications feed: what happened that involves the person, newest first. Built from the
 * times the app already stores (requests sent, pickups, returns, reviews, messages), so it needs
 * no table of its own. Home's Coming up card covers what still needs doing.
 */
import type { Listing, Message, Rental, RentalProposal, Review, Sale, User } from './types';

export type FeedItem = {
  key: string;
  /** When it happened (ISO). */
  at: string;
  title: string;
  detail?: string;
  tone: 'danger' | 'accent' | 'muted';
  href: string;
};

type FeedInput = {
  userId: string;
  rentals: Rental[];
  sales: Sale[];
  proposals: RentalProposal[];
  /** Reviews about this person that are public already. */
  reviews: Review[];
  /** Messages in this person's chats. */
  messages: Message[];
  listings: Listing[];
  users: User[];
};

/** How far back the feed goes. */
export const FEED_DAYS = 60;

export function feedFor(input: FeedInput, now: Date): FeedItem[] {
  const { userId, rentals, sales, proposals, reviews, messages, listings, users } = input;
  const itemOf = (listingId: string) => listings.find((listing) => listing.id === listingId)?.title ?? 'item';
  const firstNameOf = (id: string) => users.find((user) => user.id === id)?.name.split(' ')[0] ?? 'Someone';
  const items: FeedItem[] = [];

  for (const rental of rentals) {
    const lending = rental.lenderId === userId;
    const borrowing = rental.borrowerId === userId;
    if (!lending && !borrowing) continue;
    const item = itemOf(rental.listingId);
    const other = firstNameOf(lending ? rental.borrowerId : rental.lenderId);
    const href = `/rental/${rental.id}`;

    if (lending) {
      items.push({
        key: `requested-${rental.id}`,
        at: rental.createdAt,
        title: `${other} wants to borrow your ${item}`,
        tone: 'accent',
        href,
      });
    }
    if (rental.pickedUpAt) {
      items.push({
        key: `picked-up-${rental.id}`,
        at: rental.pickedUpAt,
        title: lending ? `${other} picked up your ${item}` : `You picked up the ${item}`,
        tone: 'muted',
        href,
      });
    }
    if (rental.returnedAt) {
      items.push({
        key: `returned-${rental.id}`,
        at: rental.returnedAt,
        title: lending ? `${other} returned your ${item}` : `You returned the ${item}`,
        detail: `Leave ${other} a review`,
        tone: 'muted',
        href,
      });
    }
    if (rental.lostAt) {
      items.push({
        key: `lost-${rental.id}`,
        at: rental.lostAt,
        title: `The ${item} was reported lost`,
        tone: 'danger',
        href,
      });
    }
  }

  for (const sale of sales) {
    if (sale.pickedUpAt && (sale.sellerId === userId || sale.buyerId === userId)) {
      const selling = sale.sellerId === userId;
      items.push({
        key: `sale-picked-up-${sale.id}`,
        at: sale.pickedUpAt,
        title: selling
          ? `${firstNameOf(sale.buyerId)} picked up your ${itemOf(sale.listingId)}`
          : `You bought the ${itemOf(sale.listingId)}`,
        tone: 'muted',
        href: `/sale/${sale.id}`,
      });
    }
    if (sale.sellerId !== userId) continue;
    items.push({
      key: `buy-${sale.id}`,
      at: sale.createdAt,
      title: `${firstNameOf(sale.buyerId)} wants to buy your ${itemOf(sale.listingId)}`,
      tone: 'accent',
      href: `/sale/${sale.id}`,
    });
  }

  for (const proposal of proposals) {
    if (proposal.proposerId === userId) continue;
    const rental = rentals.find((candidate) => candidate.id === proposal.rentalId);
    if (!rental || (rental.borrowerId !== userId && rental.lenderId !== userId)) continue;
    items.push({
      key: `proposal-${proposal.id}`,
      at: proposal.createdAt,
      title: `${firstNameOf(proposal.proposerId)} suggested ${
        rental.status === 'requested' ? 'a counter-offer' : 'new plans'
      } for the ${itemOf(rental.listingId)}`,
      tone: 'accent',
      href: `/rental/${rental.id}`,
    });
  }

  for (const review of reviews) {
    if (review.revieweeId !== userId) continue;
    items.push({
      key: `review-${review.id}`,
      at: review.createdAt,
      title: `${firstNameOf(review.reviewerId)} left you a review`,
      detail: `${'★'.repeat(review.rating)}${review.comment ? ` · ${review.comment}` : ''}`,
      tone: 'muted',
      href: '/profile',
    });
  }

  // One line per chat: the latest message from the other person.
  const latest = new Map<string, Message>();
  for (const message of messages) {
    if (message.senderId === userId) continue;
    const current = latest.get(message.conversationId);
    if (!current || time(message.createdAt) > time(current.createdAt)) latest.set(message.conversationId, message);
  }
  for (const message of latest.values()) {
    items.push({
      key: `message-${message.conversationId}`,
      at: message.createdAt,
      title: `Message from ${firstNameOf(message.senderId)}`,
      detail: message.text || 'Sent a photo',
      tone: 'accent',
      href: `/chat/${message.conversationId}`,
    });
  }

  const since = new Date(now);
  since.setDate(since.getDate() - FEED_DAYS);
  return items
    .filter((item) => time(item.at) >= since.getTime() && time(item.at) <= now.getTime())
    .sort((a, b) => time(b.at) - time(a.at));
}

/** Times come back from the server in more than one ISO format, so compare them as numbers. */
export const time = (iso: string) => new Date(iso).getTime();

/** "now", "5m", "3h", "2d", or a short date past a week. */
export function formatAgo(iso: string, now: Date) {
  const minutes = Math.floor((now.getTime() - time(iso)) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}
