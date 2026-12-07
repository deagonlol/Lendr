import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { TopBadge } from '@/components/badge-row';
import { Button } from '@/components/button';
import { ListingCard } from '@/components/listing-card';
import { PhotoCarousel } from '@/components/photo-carousel';
import { PickupSpotList } from '@/components/pickup-spots';
import { QuickMessage } from '@/components/quick-message';
import { ReviewCard } from '@/components/review-card';
import { SaveButton } from '@/components/save-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useBrowseListings } from '@/hooks/use-browse';
import { useListing } from '@/hooks/use-listings';
import { useRentals } from '@/hooks/use-rentals';
import { useSales } from '@/hooks/use-sales';
import { useListingReviews } from '@/hooks/use-reviews';
import { requireSignIn, useCurrentUser } from '@/hooks/use-session';
import { useShelves } from '@/hooks/use-shelves';
import { useTheme } from '@/hooks/use-theme';
import { padToColumns, useGridColumns, useIsWide } from '@/hooks/use-wide';
import { useUser, useUserStats } from '@/hooks/use-users';
import { EMPTY_FILTERS, replacementValueFor, similarListings } from '@/lib/data/listings';
import { bookedDays, toDateString } from '@/lib/data/rentals';
import { isSaleDone } from '@/lib/data/sales';
import { formatDay, formatPrice, formatPricePerDay } from '@/lib/format';

const REVIEWS_SHOWN = 3;
const SIMILAR_SHOWN = 4;
/** A laptop shows two full rows of similar items. */
const SIMILAR_MAX = 10;

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listing = useListing(id);
  const owner = useUser(listing?.ownerId);
  const ownerStats = useUserStats(listing?.ownerId ?? '');
  const currentUser = useCurrentUser();
  const rentals = useRentals();
  const sales = useSales();
  const reviews = useListingReviews(id);
  const browsable = useBrowseListings(EMPTY_FILTERS, 'Newest');
  const theme = useTheme();
  const shelves = useShelves();
  const wide = useIsWide();
  const columns = useGridColumns();
  const onShelves = shelves.filter((shelf) => shelf.listingIds.includes(id)).length;
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  // "Saved · Add to a shelf" shows on the photo for a few seconds after saving.
  const [savedNote, setSavedNote] = useState(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
  }, []);
  function showSavedNote() {
    setSavedNote(true);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setSavedNote(false), 5000);
  }

  // The viewer's own borrow of this item that's still in progress, if any.
  const myOpenBorrow = useMemo(
    () =>
      rentals.find(
        (rental) =>
          rental.listingId === id &&
          rental.borrowerId === currentUser.id &&
          ['requested', 'accepted', 'picked_up'].includes(rental.status),
      ),
    [rentals, id, currentUser.id],
  );
  const incomingRequests = useMemo(
    () => rentals.filter((rental) => rental.listingId === id && rental.status === 'requested'),
    [rentals, id],
  );
  // The owner's borrows of this item that have a handoff ahead (pickup code, return code, or a
  // lost item that can still come back), so they can get back to the codes from here.
  const myActiveLends = useMemo(
    () =>
      rentals
        .filter(
          (rental) =>
            rental.listingId === id &&
            rental.lenderId === currentUser.id &&
            ['accepted', 'picked_up', 'lost'].includes(rental.status),
        )
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [rentals, id, currentUser.id],
  );
  // An accepted sale of this item that hasn't been handed over yet: the seller shows the code.
  const myPendingSale = useMemo(
    () =>
      sales.find(
        (sale) =>
          sale.listingId === id && sale.sellerId === currentUser.id && sale.status === 'accepted' && !isSaleDone(sale),
      ),
    [sales, id, currentUser.id],
  );
  const myOpenBuy = useMemo(
    () =>
      sales.find(
        (sale) =>
          sale.listingId === id &&
          sale.buyerId === currentUser.id &&
          (sale.status === 'requested' || (sale.status === 'accepted' && !isSaleDone(sale))),
      ),
    [sales, id, currentUser.id],
  );
  const incomingBuys = useMemo(
    () => sales.filter((sale) => sale.listingId === id && sale.status === 'requested'),
    [sales, id],
  );
  const bookedDates = useMemo(() => bookedDays(rentals, id), [rentals, id]);
  const similar = useMemo(
    () => (listing ? similarListings(listing, browsable, SIMILAR_MAX) : []),
    [listing, browsable],
  );

  if (!listing) {
    return (
      <ThemedView style={styles.notFound}>
        <ThemedText themeColor="textSecondary">Listing not found.</ThemedText>
      </ThemedView>
    );
  }

  const isOwnListing = listing.ownerId === currentUser.id;

  async function shareListing() {
    if (!listing) return;
    setError(null);
    try {
      const url = Linking.createURL(`/listing/${listing.id}`);
      await Share.share({ message: `${listing.title} on Lendr: ${url}` });
    } catch {
      setError('Sharing isn’t available here.');
    }
  }

  function renderActions() {
    if (!listing) return null;
    if (isOwnListing) {
      return (
        <>
          {myActiveLends.map((rental) => (
            <HandoffButton
              key={rental.id}
              personId={rental.borrowerId}
              label={(name) =>
                rental.status === 'accepted'
                  ? `Pickup with ${name} · ${formatDay(rental.startDate)}`
                  : rental.status === 'picked_up'
                    ? `Out with ${name} · due ${formatDay(rental.endDate)}`
                    : `Reported lost · ${name}`
              }
              onPress={() => router.push(`/rental/${rental.id}`)}
            />
          ))}
          {myPendingSale ? (
            <HandoffButton
              personId={myPendingSale.buyerId}
              label={(name) =>
                `Sale pickup with ${name}${myPendingSale.pickupDate ? ` · ${formatDay(myPendingSale.pickupDate)}` : ''}`
              }
              onPress={() => router.push(`/sale/${myPendingSale.id}`)}
            />
          ) : null}
          {incomingRequests.length > 0 ? (
            <Button
              title={`${incomingRequests.length} borrow request${incomingRequests.length === 1 ? '' : 's'}`}
              onPress={() => router.push(`/rental/${incomingRequests[0].id}`)}
            />
          ) : null}
          {incomingBuys.length > 0 ? (
            <Button
              title={`${incomingBuys.length} buy request${incomingBuys.length === 1 ? '' : 's'}`}
              onPress={() => router.push(`/sale/${incomingBuys[0].id}`)}
            />
          ) : null}
          <Button title="Edit listing" variant="secondary" onPress={() => router.push(`/edit-listing/${listing.id}`)} />
          {listing.paused ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              Paused: hidden from browse. Turn it back on in Edit listing.
            </ThemedText>
          ) : null}
        </>
      );
    }
    if (myOpenBuy && myOpenBuy.status === 'accepted') {
      return <Button title="View your pickup" onPress={() => router.push(`/sale/${myOpenBuy.id}`)} />;
    }
    if (listing.soldAt && !myOpenBorrow) {
      return (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          This item has been sold.
        </ThemedText>
      );
    }
    if (listing.paused && !myOpenBorrow) {
      return (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          Not available to borrow right now.
        </ThemedText>
      );
    }
    const canBuy = listing.salePrice != null && !listing.soldAt;
    // Buy and Rent sit side by side, like the Wireframes product page.
    return (
      <View style={styles.actionRow}>
        {canBuy ? (
          myOpenBuy ? (
            <Button
              title="View request"
              style={styles.flex}
              onPress={() => router.push(`/sale/${myOpenBuy.id}`)}
            />
          ) : (
            <Button
              title={listing.rentable === false ? `Buy for ${formatPrice(listing.salePrice!)}` : 'Buy'}
              style={styles.flex}
              onPress={() => requireSignIn('Log in to buy this.') && router.push(`/buy/${listing.id}`)}
            />
          )
        ) : null}
        {myOpenBorrow ? (
          <Button
            title="View borrow"
            variant={canBuy ? 'outline' : 'primary'}
            style={styles.flex}
            onPress={() => router.push(`/rental/${myOpenBorrow.id}`)}
          />
        ) : listing.rentable !== false ? (
          <Button
            title="Rent"
            variant={canBuy ? 'outline' : 'primary'}
            style={styles.flex}
            onPress={() => requireSignIn('Log in to rent this.') && router.push(`/request/${listing.id}`)}
          />
        ) : null}
      </View>
    );
  }

  const forSale = listing.salePrice != null && !listing.soldAt;
  const rentable = listing.rentable !== false;
  const firstName = owner?.name.split(' ')[0];

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: listing.title }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.six }]}
        contentInsetAdjustmentBehavior="automatic">
        {/* A laptop: photos on the left, details and buttons on the right, like a desktop store page. */}
        <View style={wide && styles.wideTop}>
          <View style={[styles.photos, wide && styles.widePhotos]}>
            <PhotoCarousel uris={listing.imageUris} label={listing.title}>
              {/* One save button: tap to save, then add it to a shelf from the note that pops up; or hold it. */}
              <SaveButton
                listingId={listing.id}
                listingTitle={listing.title}
                large
                onSaved={showSavedNote}
                onLongPress={() => router.push(`/add-to-shelf/${listing.id}`)}
              />
              {savedNote || onShelves > 0 ? (
                <Pressable
                  onPress={() => requireSignIn('Log in to make shelves.') && router.push(`/add-to-shelf/${listing.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={onShelves > 0 ? `On ${onShelves} of your shelves. Change shelves` : 'Add to a shelf'}
                  style={({ pressed }) => [styles.shelfNote, pressed && styles.pressed]}>
                  <ThemedText type="smallBold" style={styles.shelfNoteText}>
                    {onShelves > 0
                      ? `On ${onShelves} ${onShelves === 1 ? 'shelf' : 'shelves'} · Change`
                      : 'Saved · Add to a shelf'}
                  </ThemedText>
                </Pressable>
              ) : null}
            </PhotoCarousel>
          </View>

          <View style={[styles.body, wide && styles.wideBody]}>
            {/* What it is and what it costs. */}
            <View style={styles.summary}>
              <View style={styles.titleRow}>
                <ThemedText style={[styles.title, styles.flex]}>{listing.title}</ThemedText>
                <Pressable
                  onPress={shareListing}
                  accessibilityRole="button"
                  accessibilityLabel="Share listing"
                  hitSlop={8}
                  style={({ pressed }) => [styles.share, pressed && styles.pressed]}>
                  <SymbolView
                    name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
                    tintColor={theme.text}
                    size={22}
                  />
                </Pressable>
              </View>
              <View style={styles.priceRow}>
                {listing.soldAt ? (
                  <ThemedText style={styles.price} themeColor="textSecondary">
                    Sold
                  </ThemedText>
                ) : (
                  <>
                    <ThemedText style={[styles.price, { color: theme.accent }]}>
                      {rentable ? formatPricePerDay(listing.pricePerDay) : formatPrice(listing.salePrice ?? 0)}
                    </ThemedText>
                    {rentable && forSale ? (
                      <ThemedText themeColor="textSecondary">or buy for {formatPrice(listing.salePrice!)}</ThemedText>
                    ) : null}
                  </>
                )}
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {[`Size ${listing.size}`, listing.category, listing.brand].filter(Boolean).join(' · ')}
              </ThemedText>
            </View>

            <View style={styles.actions}>{renderActions()}</View>

            {/* The fine print for renting, next to the buttons it applies to. */}
            {!listing.soldAt && rentable && !listing.paused && !isOwnListing ? (
              <View style={[styles.facts, { borderColor: theme.border }]}>
                <Fact icon={{ ios: 'calendar', android: 'calendar_today', web: 'calendar_today' }}>
                  {availabilityLine(bookedDates, new Set(listing.blockedDates ?? []))}
                </Fact>
                <Fact icon={{ ios: 'shield', android: 'shield', web: 'shield' }}>
                  Missing-item fee {formatPrice(replacementValueFor(listing))}, only if it isn’t returned
                </Fact>
              </View>
            ) : null}
            {error ? (
              <ThemedText type="small" themeColor="danger">
                {error}
              </ThemedText>
            ) : null}

            {/* Who's lending it, then a message to them. */}
            <View style={[styles.block, { borderColor: theme.border }]}>
              <Pressable
                onPress={() => router.push(`/user/${listing.ownerId}`)}
                accessibilityRole="link"
                accessibilityHint="Opens the lender's profile"
                style={({ pressed }) => [styles.seller, pressed && styles.pressed]}>
                <Avatar name={owner?.name ?? '?'} uri={owner?.avatarUrl} />
                <View style={styles.flex}>
                  <View style={styles.nameRow}>
                    <ThemedText type="smallBold">{isOwnListing ? 'You' : (owner?.name ?? 'Unknown')}</ThemedText>
                    <TopBadge userId={listing.ownerId} />
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {ownerStats.rating !== null ? `★ ${ownerStats.rating.toFixed(1)} · ` : ''}
                    {ownerStats.lendCount} lent
                  </ThemedText>
                </View>
                <ThemedText themeColor="textSecondary">›</ThemedText>
              </Pressable>
              {/* Pre-filled instead of a "Message" button: one tap sends it. */}
              {!isOwnListing && !listing.soldAt ? <QuickMessage listingId={listing.id} name={firstName} /> : null}
            </View>

            {listing.description ? (
              <Section title="Description">
                <ThemedText>{listing.description}</ThemedText>
              </Section>
            ) : null}

            {listing.measurements || listing.fitNote ? (
              <Section title="Fit">
                {listing.measurements ? <ThemedText>{listing.measurements}</ThemedText> : null}
                {listing.fitNote ? <ThemedText themeColor="textSecondary">{listing.fitNote}</ThemedText> : null}
              </Section>
            ) : null}

            {listing.events.length > 0 ? (
              <Section title="Good for">
                <View style={styles.tags}>
                  {listing.events.map((event) => (
                    <Pressable
                      key={event}
                      onPress={() => router.push({ pathname: '/search', params: { event } })}
                      accessibilityRole="link"
                      accessibilityLabel={`More ${event} outfits`}
                      style={({ pressed }) => [styles.tag, { borderColor: theme.border }, pressed && styles.pressed]}>
                      <ThemedText type="small">{event}</ThemedText>
                    </Pressable>
                  ))}
                </View>
              </Section>
            ) : null}

            {listing.pickupSpots?.length ? (
              <Section title="Pickup spots">
                <PickupSpotList spots={listing.pickupSpots} />
              </Section>
            ) : null}

            {reviews.length > 0 ? (
              <Section title="From people who borrowed this">
                <View style={styles.reviews}>
                  {reviews.slice(0, REVIEWS_SHOWN).map((review) => (
                    <ReviewCard key={review.id} review={review} />
                  ))}
                </View>
                {reviews.length > REVIEWS_SHOWN ? (
                  <Pressable onPress={() => router.push(`/user/${listing.ownerId}`)} accessibilityRole="link">
                    <ThemedText type="small" themeColor="accent">
                      See all reviews on {firstName ?? 'their'}’s profile
                    </ThemedText>
                  </Pressable>
                ) : null}
              </Section>
            ) : null}

            {!isOwnListing ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/report/[userId]',
                    params: { userId: listing.ownerId, listingId: listing.id, reason: 'Item not as described' },
                  })
                }
                accessibilityRole="button"
                hitSlop={8}
                style={styles.reportLink}>
                <ThemedText type="small" themeColor="textSecondary">
                  Report this listing
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
        </View>

        {similar.length > 0 ? (
          <View style={[styles.similar, wide && styles.wideSimilar, { borderColor: theme.border }]}>
            <ThemedText style={styles.sectionTitle}>Similar items</ThemedText>
            <View style={styles.grid}>
              {chunk(padToColumns(similar.slice(0, wide ? columns * 2 : SIMILAR_SHOWN), columns), columns).map(
                (row, r) => (
                  <View key={r} style={styles.gridRow}>
                    {row.map((item, i) => (
                      <View key={item?.id ?? `empty-${i}`} style={styles.cell}>
                        {item ? <ListingCard listing={item} /> : null}
                      </View>
                    ))}
                  </View>
                ),
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </ThemedView>
  );
}

/** A titled part of the page, with even spacing between parts. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText style={styles.sectionTitle}>{title}</ThemedText>
      {children}
    </View>
  );
}

/** One line of fine print with an icon. */
function Fact({ icon, children }: { icon: ComponentProps<typeof SymbolView>['name']; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.fact}>
      <SymbolView name={icon} tintColor={theme.textSecondary} size={16} />
      <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
        {children}
      </ThemedText>
    </View>
  );
}

/** Splits items into rows of `size`. */
function chunk<T>(items: T[], size: number) {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
  return rows;
}

/** "Available today", or the next day it's free, from the days already booked or blocked. */
function availabilityLine(booked: Set<string>, blocked: Set<string>) {
  const day = new Date();
  for (let i = 0; i < 90; i++) {
    const date = toDateString(day);
    if (!booked.has(date) && !blocked.has(date)) {
      return i === 0 ? 'Available today · pick dates when you tap Rent' : `Next free: ${formatDay(date)}`;
    }
    day.setDate(day.getDate() + 1);
  }
  return 'Booked for the next few months';
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  photos: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  // A dark pill along the photo's bottom edge, like the save button's.
  shelfNote: {
    position: 'absolute',
    left: Spacing.three,
    bottom: Spacing.three,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    backgroundColor: Colors.photoOverlay,
  },
  shelfNoteText: {
    color: Colors.onPhoto,
  },
  body: {
    padding: Spacing.three,
    gap: Spacing.four,
  },
  summary: {
    gap: Spacing.one,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  title: {
    fontFamily: Fonts.heading,
    fontSize: 28,
    lineHeight: 34,
  },
  share: {
    paddingTop: Spacing.one,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: Spacing.two,
  },
  price: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 22,
    lineHeight: 30,
  },
  actions: {
    gap: Spacing.two,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
    paddingVertical: Spacing.two,
  },
  facts: {
    gap: Spacing.two,
    marginTop: -Spacing.two,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  // Lender and message, set off by lines above and below.
  block: {
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  seller: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    fontFamily: Fonts.heading,
    fontSize: 20,
    lineHeight: 26,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  tag: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  reviews: {
    gap: Spacing.three,
  },
  reportLink: {
    alignSelf: 'flex-start',
  },
  pressed: {
    opacity: 0.6,
  },
  // On the page's own black, with a line above, so the cards stand out.
  similar: {
    marginTop: Spacing.two,
    marginHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    gap: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  grid: {
    gap: Spacing.three,
  },
  gridRow: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  cell: {
    flex: 1,
  },
  wideTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.five,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  widePhotos: {
    flex: 11,
    maxWidth: 640,
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  wideBody: {
    flex: 9,
    maxWidth: 520,
    padding: 0,
  },
  wideSimilar: {
    marginHorizontal: Spacing.four,
    marginTop: Spacing.five,
  },
});

/** Takes the owner to a borrow or sale with a handoff ahead, named after the other person. */
function HandoffButton({
  personId,
  label,
  onPress,
}: {
  personId: string;
  label: (firstName: string) => string;
  onPress: () => void;
}) {
  const person = useUser(personId);
  return <Button title={label(person?.name.split(' ')[0] ?? 'them')} onPress={onPress} />;
}
