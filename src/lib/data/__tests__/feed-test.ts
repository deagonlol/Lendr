import { feedFor, formatAgo } from '../feed';
import type { Listing, Message, Rental, Review, Sale, User } from '../types';

const now = new Date('2026-11-12T10:00:00Z');
const listing: Listing = {
  id: 'l1',
  ownerId: 'lender',
  title: 'Black satin dress',
  description: '',
  category: 'Dresses',
  events: ['Formal'],
  size: 'S',
  pricePerDay: 10,
  imageUris: [],
  createdAt: '2026-11-01T00:00:00Z',
};
const users = [
  { id: 'me', name: 'Ava Smith' },
  { id: 'lender', name: 'Maya Lee' },
] as User[];
const rental = (overrides: Partial<Rental> = {}): Rental => ({
  id: 'r1',
  listingId: 'l1',
  borrowerId: 'me',
  lenderId: 'lender',
  startDate: '2026-11-10',
  endDate: '2026-11-11',
  pickupSpot: 'Gregory Gym',
  status: 'returned',
  createdAt: '2026-11-08T00:00:00Z',
  ...overrides,
});
const run = (userId: string, extra: { rentals?: Rental[]; sales?: Sale[]; reviews?: Review[]; messages?: Message[] }) =>
  feedFor(
    {
      userId,
      rentals: extra.rentals ?? [],
      sales: extra.sales ?? [],
      proposals: [],
      reviews: extra.reviews ?? [],
      messages: extra.messages ?? [],
      listings: [listing],
      users,
    },
    now
  );

describe('feedFor', () => {
  it('tells the lender about a request, the pickup, and the return, newest first', () => {
    const items = run('lender', {
      rentals: [rental({ pickedUpAt: '2026-11-10T15:00:00Z', returnedAt: '2026-11-11T18:00:00Z' })],
    });
    expect(items.map((item) => item.title)).toEqual([
      'Ava returned your Black satin dress',
      'Ava picked up your Black satin dress',
      'Ava wants to borrow your Black satin dress',
    ]);
  });

  it("doesn't tell the borrower about their own request", () => {
    expect(run('me', { rentals: [rental()] })).toEqual([]);
  });

  it('shows a buy request to the seller only', () => {
    const sale: Sale = {
      id: 's1',
      listingId: 'l1',
      buyerId: 'me',
      sellerId: 'lender',
      price: 40,
      status: 'requested',
      createdAt: '2026-11-11T00:00:00Z',
    };
    expect(run('lender', { sales: [sale] })[0]).toMatchObject({
      title: 'Ava wants to buy your Black satin dress',
      href: '/sale/s1',
    });
    expect(run('me', { sales: [sale] })).toEqual([]);
  });

  it('keeps one line per chat, from the latest message the other person sent', () => {
    const message = (id: string, senderId: string, text: string, createdAt: string): Message => ({
      id,
      conversationId: 'c1',
      senderId,
      text,
      createdAt,
    });
    const items = run('me', {
      messages: [
        message('m1', 'lender', 'Hi!', '2026-11-11T09:00:00Z'),
        message('m2', 'lender', 'Running late', '2026-11-11T10:00:00+00:00'),
        message('m3', 'me', 'No worries', '2026-11-11T11:00:00Z'),
      ],
    });
    expect(items).toEqual([
      expect.objectContaining({ title: 'Message from Maya', detail: 'Running late', href: '/chat/c1' }),
    ]);
  });

  it('drops things older than the feed window', () => {
    expect(run('lender', { rentals: [rental({ createdAt: '2026-08-01T00:00:00Z' })] })).toEqual([]);
  });
});

describe('formatAgo', () => {
  it('shortens recent times', () => {
    expect(formatAgo('2026-11-12T09:59:30Z', now)).toBe('now');
    expect(formatAgo('2026-11-12T09:15:00Z', now)).toBe('45m');
    expect(formatAgo('2026-11-12T07:00:00Z', now)).toBe('3h');
    expect(formatAgo('2026-11-10T10:00:00Z', now)).toBe('2d');
  });
});
