/**
 * Buy requests. A listing can be rented and, when it has a sale price, bought.
 * The buyer picks a pickup spot, day and time. Accepting marks the listing sold, closes other open
 * requests, and gives the seller a code; the buyer enters it at the meetup to finish the sale.
 */
import { supabase } from '../supabase';
import { formatDay, formatPrice, formatTime } from '../format';
import { getListingSnapshot, reloadListing } from './listings';
import { getOrCreateConversation, sendMessage } from './messages';
import { assertCanTransact, assertNotBlocked } from './moderation';
import { callPayments, PAYMENTS_ENABLED } from './payments';
import { toDateString } from './rentals';
import { rentalsStore } from './rentals-store';
import { toSale, unwrap, type SaleCodeRow, type SaleRow } from './rows';
import { salesStore } from './sales-store';
import { getCurrentUserId } from './session';
import { upsertById } from './store';
import type { Listing, PickupSpot, Rental, Sale } from './types';

export class SaleError extends Error {}

export const subscribeToSales = salesStore.subscribe;
export const getSalesSnapshot = salesStore.get;

export function setSales(sales: Sale[]) {
  salesStore.set(sales);
}

export function putSale(sale: Sale) {
  salesStore.set(upsertById(salesStore.get(), sale));
  return sale;
}

/** Stores a sale from the server, with its code when the seller has one to show. */
export async function putSaleRow(row: SaleRow) {
  let codes: SaleCodeRow[] = [];
  if (row.status === 'accepted' && !row.picked_up_at) {
    const { data } = await supabase.from('sale_codes').select('sale_id, code').eq('sale_id', row.id);
    codes = data ?? [];
  }
  return putSale(toSale(row, codes));
}

/** A request whose pickup day has passed can't be accepted anymore. */
export function isExpiredSale(sale: Sale, today: string) {
  return sale.status === 'requested' && sale.pickupDate !== undefined && sale.pickupDate < today;
}

/** Bought and handed over, or sold before buying had a meetup. */
export function isSaleDone(sale: Sale) {
  return sale.status === 'accepted' && (sale.pickedUpAt !== undefined || sale.pickupDate === undefined);
}

/**
 * The user's buy requests on one side, for the Orders tab, newest first. Open requests are active
 * for buyers and requests to answer for sellers; accepted ones waiting for pickup are active for
 * both. Handed-over sales and expired requests are past. Declined and cancelled ones are left out.
 */
export function saleOrdersFor(sales: Sale[], userId: string, role: 'buyer' | 'seller', today: string) {
  const mine = sales
    .filter((sale) => (role === 'buyer' ? sale.buyerId : sale.sellerId) === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = mine.filter((sale) => sale.status === 'requested' && !isExpiredSale(sale, today));
  const awaitingPickup = mine.filter((sale) => sale.status === 'accepted' && !isSaleDone(sale));
  return {
    active: [...(role === 'buyer' ? open : []), ...awaitingPickup],
    past: mine.filter((sale) => isSaleDone(sale) || isExpiredSale(sale, today)),
    requests: role === 'seller' ? open : [],
  };
}

/** Throws a SaleError explaining why a buy request isn't allowed. */
export function validateSaleRequest(sales: Sale[], listing: Listing, buyerId: string) {
  if (listing.ownerId === buyerId) {
    throw new SaleError("You can't buy your own item.");
  }
  if (listing.soldAt) {
    throw new SaleError('This item has been sold.');
  }
  if (listing.paused) {
    throw new SaleError("This item isn't available right now.");
  }
  if (listing.salePrice == null) {
    throw new SaleError("This item isn't for sale.");
  }
  if (sales.some((sale) => sale.listingId === listing.id && sale.buyerId === buyerId && sale.status === 'requested')) {
    throw new SaleError('You already asked to buy this item.');
  }
}

/** Throws unless this seller can accept the buy. An item out on borrow has to come back first. */
export function assertCanAcceptSale(rentals: Rental[], sale: Sale, actorId: string) {
  if (actorId !== sale.sellerId) throw new SaleError('Only the seller can accept.');
  if (sale.status !== 'requested') throw new SaleError('This request is no longer waiting for a response.');
  const out = rentals.some(
    (rental) => rental.listingId === sale.listingId && (rental.status === 'accepted' || rental.status === 'picked_up')
  );
  if (out) throw new SaleError('Finish the current borrow first.');
}

function findOrThrow(id: string) {
  const sale = salesStore.get().find((item) => item.id === id);
  if (!sale) throw new SaleError('Buy request not found.');
  return sale;
}

async function callSaleFunction(name: string, args: Record<string, unknown>) {
  const row = unwrap(await supabase.rpc(name, args).single<SaleRow>(), SaleError);
  return putSale(toSale(row));
}

export type SaleMeetup = { pickupSpot: PickupSpot; pickupDate: string; pickupTime: string };

/** Sends a buy request at the listed sale price, with where and when to meet, and posts it in the chat. */
export async function requestSale(listingId: string, meetup: SaleMeetup): Promise<Sale> {
  const listing = getListingSnapshot(listingId);
  if (!listing) throw new SaleError('Listing not found.');
  const buyerId = getCurrentUserId();
  assertCanTransact(buyerId, new Date());
  assertNotBlocked(buyerId, listing.ownerId);
  validateSaleRequest(salesStore.get(), listing, buyerId);

  const sale = await callSaleFunction('request_sale', {
    target_listing_id: listing.id,
    spot: meetup.pickupSpot,
    pickup_on: meetup.pickupDate,
    pickup_at: meetup.pickupTime,
  });
  const conversation = await getOrCreateConversation(listing.id);
  await sendMessage(
    conversation.id,
    `Want to buy this for ${formatPrice(sale.price)}. Pickup ${formatDay(meetup.pickupDate)}, ${formatTime(meetup.pickupTime)} at ${meetup.pickupSpot}.`
  );
  return sale;
}

export async function acceptSale(id: string) {
  const sale = findOrThrow(id);
  assertCanTransact(getCurrentUserId(), new Date());
  assertCanAcceptSale(rentalsStore.get(), sale, getCurrentUserId());
  if (isExpiredSale(sale, toDateString(new Date()))) throw new SaleError('This request expired: its pickup day has passed.');
  const accepted = PAYMENTS_ENABLED
    ? await acceptAndCharge(id)
    : await putSaleRow(unwrap(await supabase.rpc('accept_sale', { target_id: id }).single<SaleRow>(), SaleError));
  salesStore.set(
    salesStore.get().map((item) => {
      if (item.id === accepted.id) return accepted;
      if (item.listingId === accepted.listingId && item.status === 'requested') return { ...item, status: 'declined' };
      return item;
    })
  );
  rentalsStore.set(
    rentalsStore
      .get()
      .map((rental) =>
        rental.listingId === accepted.listingId && rental.status === 'requested' ? { ...rental, status: 'declined' } : rental
      )
  );
  await reloadListing(accepted.listingId);
  return accepted;
}

/** Charges the buyer's saved card, then runs accept_sale as this seller. */
async function acceptAndCharge(id: string) {
  try {
    const { sale } = await callPayments<{ sale: SaleRow }>('accept-sale', { saleId: id });
    return putSaleRow(sale);
  } catch (error) {
    throw new SaleError(error instanceof Error ? error.message : 'Couldn’t accept. Try again.');
  }
}

export async function declineSale(id: string) {
  const sale = findOrThrow(id);
  if (getCurrentUserId() !== sale.sellerId) throw new SaleError('Only the seller can decline.');
  if (sale.status !== 'requested') throw new SaleError('This request is no longer waiting for a response.');
  return callSaleFunction('decline_sale', { target_id: id });
}

export async function cancelSale(id: string) {
  const sale = findOrThrow(id);
  if (getCurrentUserId() !== sale.buyerId) throw new SaleError('Only the buyer can cancel.');
  if (sale.status !== 'requested') throw new SaleError('This request is no longer waiting for a response.');
  return callSaleFunction('cancel_sale', { target_id: id });
}

/** The buyer enters the seller's code at the meetup, which finishes the sale. */
export async function confirmSalePickup(id: string, code: string) {
  const sale = findOrThrow(id);
  if (getCurrentUserId() !== sale.buyerId) throw new SaleError('The buyer enters the pickup code.');
  if (sale.status !== 'accepted' || sale.pickedUpAt) throw new SaleError("This sale isn't waiting for pickup.");
  if (!/^\d{4}$/.test(code.trim())) throw new SaleError('Enter the 4-digit code.');
  return callSaleFunction('confirm_sale_pickup', { target_id: id, entered_code: code.trim() });
}
