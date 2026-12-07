import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { PickupSpotRow } from '@/components/pickup-spots';
import { PaymentMethod } from '@/components/payment-method';
import { PriceBreakdown } from '@/components/price-breakdown';
import { RestrictionBanner } from '@/components/restriction-banner';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TimePicker } from '@/components/time-picker';
import { Spacing } from '@/constants/theme';
import { useListing } from '@/hooks/use-listings';
import { usePaymentAccount } from '@/hooks/use-payment-account';
import { PAYMENTS_ENABLED } from '@/lib/data/payments';
import { useNow } from '@/hooks/use-now';
import { useUser } from '@/hooks/use-users';
import { timesForDate } from '@/lib/data/availability';
import { toDateString } from '@/lib/data/rentals';
import { requestSale } from '@/lib/data/sales';
import { PICKUP_SPOTS, type PickupSpot } from '@/lib/data/types';
import { salePrice } from '@/lib/fees';
import { formatDay, formatPrice } from '@/lib/format';

/** How many days ahead a buyer can pick for the meetup. */
const PICKUP_DAYS = 7;

/** Pick where and when to meet, then send a buy request at the listed price. */
export default function BuyScreen() {
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const listing = useListing(listingId);
  const seller = useUser(listing?.ownerId);
  const now = useNow();
  const [spot, setSpot] = useState<PickupSpot | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { account: payment, reload: reloadPayment } = usePaymentAccount();
  const cardOk = !PAYMENTS_ENABLED || payment?.cardBrand != null;

  const today = toDateString(now);
  const days = useMemo(() => {
    const list: string[] = [];
    const date = new Date(`${today}T12:00:00`);
    for (let i = 0; i < PICKUP_DAYS; i++) {
      list.push(toDateString(date));
      date.setDate(date.getDate() + 1);
    }
    return list;
  }, [today]);

  if (!listing || listing.salePrice == null) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText themeColor="textSecondary">Not for sale.</ThemedText>
      </ThemedView>
    );
  }

  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const isPast = (option: string) => day === today && option <= nowTime;
  const times = timesForDate(seller?.pickupWindows, day);
  const sellerName = seller?.name.split(' ')[0] ?? 'The seller';
  const canSubmit = spot !== null && day !== null && time !== null && times.includes(time) && !isPast(time);

  async function handleSubmit() {
    if (!listing || !spot || !day || !time || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const sale = await requestSale(listing.id, { pickupSpot: spot, pickupDate: day, pickupTime: time });
      router.replace(`/sale/${sale.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setSubmitting(false);
    }
  }

  const dayLabel = (date: string) =>
    date === today ? 'Today' : date === days[1] ? 'Tomorrow' : formatDay(date);

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Buy' }} />
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
          <View>
            <ThemedText type="subtitle">{listing.title}</ThemedText>
            <ThemedText themeColor="textSecondary">{formatPrice(listing.salePrice)}</ThemedText>
          </View>
          <RestrictionBanner />

          <View style={styles.section}>
            <ThemedText type="smallBold">Where</ThemedText>
            <ChipGroup
              options={listing.pickupSpots?.length ? listing.pickupSpots : PICKUP_SPOTS}
              value={spot}
              onChange={setSpot}
            />
            {spot ? <PickupSpotRow spot={spot} /> : null}
          </View>

          <View style={styles.section}>
            <ThemedText type="smallBold">When</ThemedText>
            <ChipGroup
              options={days}
              value={day}
              onChange={(next) => {
                setDay(next);
                setTime(null);
              }}
              labelOf={dayLabel}
            />
          </View>

          {day ? (
            <View style={styles.section}>
              <TimePicker label="Time" times={times} value={time} onChange={setTime} isDisabled={isPast} />
              {times.length === 0 ? (
                <ThemedText type="small" themeColor="danger">
                  {sellerName} isn’t usually free that day.
                </ThemedText>
              ) : null}
            </View>
          ) : null}

          <PriceBreakdown kind="sale" role="payer" label="Item" price={salePrice(listing.salePrice)} />
          {PAYMENTS_ENABLED ? (
            <PaymentMethod
              account={payment}
              onSaved={reloadPayment}
              note="You’re charged only if the seller accepts, plus sales tax. They’re paid when you pick it up."
            />
          ) : null}
          {error ? (
            <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
              {error}
            </ThemedText>
          ) : null}
          <Button
            title={listing.soldAt ? 'Sold' : 'Send request'}
            onPress={handleSubmit}
            disabled={!canSubmit || !cardOk || submitting || listing.soldAt != null}
          />
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {sellerName} has until then to accept.
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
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
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
});
