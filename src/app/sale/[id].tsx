import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { HandoffCode, HandoffCodeEntry } from '@/components/handoff-code';
import { PickupSpotRow } from '@/components/pickup-spots';
import { PriceBreakdown } from '@/components/price-breakdown';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useOrderListing } from '@/hooks/use-listings';
import { useSale } from '@/hooks/use-sales';
import { useCurrentUser } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { useUser } from '@/hooks/use-users';
import { getOrCreateConversation } from '@/lib/data/messages';
import { toDateString } from '@/lib/data/rentals';
import { acceptSale, cancelSale, confirmSalePickup, declineSale, isExpiredSale, isSaleDone } from '@/lib/data/sales';
import type { SaleStatus } from '@/lib/data/types';
import { salePrice } from '@/lib/fees';
import { formatDay, formatPrice, formatTime } from '@/lib/format';

const STATUS_LABELS: Record<SaleStatus, string> = {
  requested: 'Buy request',
  accepted: 'Sold',
  declined: 'Declined',
  cancelled: 'Cancelled',
};

/** One buy request, with accept and decline for the seller. */
export default function SaleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sale = useSale(id);
  const listing = useOrderListing(sale?.listingId);
  const user = useCurrentUser();
  const theme = useTheme();
  const role = sale?.buyerId === user.id ? 'borrower' : sale?.sellerId === user.id ? 'lender' : null;
  const other = useUser(role === 'borrower' ? sale?.sellerId : sale?.buyerId);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');

  if (!sale || !role) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText themeColor="textSecondary">Buy request not found.</ThemedText>
      </ThemedView>
    );
  }

  const otherName = other?.name ?? (role === 'borrower' ? 'the seller' : 'the buyer');
  const firstName = otherName.split(' ')[0];

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  }

  async function openChat() {
    if (!listing) return;
    try {
      const conversation = await getOrCreateConversation(listing.id, role === 'lender' ? sale?.buyerId : undefined);
      router.push(`/chat/${conversation.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open chat.');
    }
  }

  const today = toDateString(new Date());
  const expired = isExpiredSale(sale, today);
  const done = isSaleDone(sale);
  const awaitingPickup = sale.status === 'accepted' && !done;
  const title = expired
    ? 'Expired'
    : awaitingPickup
      ? 'Pickup'
      : done
        ? role === 'lender'
          ? 'Sold'
          : 'Bought'
        : STATUS_LABELS[sale.status];
  const meetup =
    sale.pickupDate && sale.pickupSpot
      ? `${formatDay(sale.pickupDate)}${sale.pickupTime ? `, ${formatTime(sale.pickupTime)}` : ''} · ${sale.pickupSpot}`
      : null;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title }} />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        {listing ? (
          <Pressable
            onPress={() => router.push(`/listing/${listing.id}`)}
            accessibilityRole="link"
            style={styles.itemRow}>
            <Image accessibilityLabel=""
              source={listing.imageUris[0]}
              style={[styles.thumb, { backgroundColor: theme.backgroundElement }]}
              contentFit="cover"
            />
            <View style={styles.flex}>
              <ThemedText type="smallBold">{listing.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatPrice(sale.price)}
              </ThemedText>
            </View>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => router.push(`/user/${other?.id ?? ''}`)}
          accessibilityRole="link"
          style={styles.person}>
          <Avatar name={otherName} uri={other?.avatarUrl} size={32} />
          <ThemedText type="small" style={styles.flex}>
            {otherName}
          </ThemedText>
          <ThemedText themeColor="textSecondary">›</ThemedText>
        </Pressable>

        {meetup && !done && sale.status !== 'declined' && sale.status !== 'cancelled' ? (
          <View style={styles.meetup}>
            <ThemedText type="small" themeColor="textSecondary">
              Pickup
            </ThemedText>
            <ThemedText type="smallBold">{meetup}</ThemedText>
            {sale.pickupSpot ? <PickupSpotRow spot={sale.pickupSpot} /> : null}
          </View>
        ) : null}

        {sale.status === 'requested' && !expired && role === 'lender' ? (
          <View style={styles.row}>
            <Button title="Decline" variant="secondary" style={styles.flex} onPress={() => run(() => declineSale(sale.id))} />
            <Button title="Accept" style={styles.flex} onPress={() => run(() => acceptSale(sale.id))} />
          </View>
        ) : null}

        {sale.status === 'requested' && !expired && role === 'borrower' ? (
          <View style={styles.stack}>
            <ThemedText themeColor="textSecondary">Waiting for {firstName}.</ThemedText>
            <Button title="Cancel request" variant="secondary" onPress={() => run(() => cancelSale(sale.id))} />
          </View>
        ) : null}

        {expired ? (
          <ThemedText themeColor="textSecondary">The pickup day passed before {role === 'lender' ? 'you' : firstName} accepted.</ThemedText>
        ) : null}

        {/* At the meetup: the seller shows the code, the buyer types it in. */}
        {awaitingPickup && role === 'lender' ? (
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText style={styles.center}>Show {firstName} this code at pickup.</ThemedText>
            <HandoffCode value={sale.pickupCode} />
          </View>
        ) : null}
        {awaitingPickup && role === 'borrower' ? (
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText>At pickup, enter the code on {firstName}’s screen.</ThemedText>
            <HandoffCodeEntry
              value={code}
              onChange={setCode}
              onSubmit={() => run(() => confirmSalePickup(sale.id, code))}
              label="Confirm pickup"
            />
          </View>
        ) : null}

        {done ? (
          <ThemedText themeColor="textSecondary">
            {role === 'lender' ? `Sold to ${firstName}` : 'Yours'}
            {sale.pickedUpAt ? ` · ${formatMonthDay(sale.pickedUpAt)}` : ''}
          </ThemedText>
        ) : null}

        {sale.status === 'declined' || sale.status === 'cancelled' ? (
          <ThemedText themeColor="textSecondary">{STATUS_LABELS[sale.status]}.</ThemedText>
        ) : null}

        {sale.status !== 'declined' && sale.status !== 'cancelled' && !expired ? (
          <PriceBreakdown
            kind="sale"
            role={role === 'borrower' ? 'payer' : 'payee'}
            label="Item"
            price={salePrice(sale.price)}
          />
        ) : null}

        {error ? (
          <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
            {error}
          </ThemedText>
        ) : null}

        <Button title={`Message ${firstName}`} variant="secondary" onPress={openChat} />
      </ScrollView>
    </ThemedView>
  );
}

/** e.g. "Dec 6" */
function formatMonthDay(iso: string) {
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  flex: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  thumb: {
    width: 56,
    height: 72,
    borderRadius: 8,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  stack: {
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
  meetup: {
    gap: Spacing.half,
  },
  card: {
    borderRadius: 12,
    padding: Spacing.three,
    gap: Spacing.three,
  },
});
