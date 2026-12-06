import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SaveButton } from '@/components/save-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Listing } from '@/lib/data/types';
import { formatPrice, formatPricePerDay } from '@/lib/format';

/**
 * A listing tile, like the Wireframes Home page: a dark grey card with the photo on top and the name,
 * size · brand and lime price inside. Memoized: Home shows hundreds of these, and a card only changes
 * when its listing does.
 */
export const ListingCard = memo(function ListingCard({ listing }: { listing: Listing }) {
  const theme = useTheme();

  return (
    // The save button sits beside the link, not inside it: a button can't live inside a link on the web.
    <View style={styles.card}>
      {/*
        A real link, so the web gets an href: open in a new tab, copy link, long-press. Link's Slot
        replaces the Pressable's style, so layout goes on Link and the states on the inner View.
      */}
      <Link href={`/listing/${listing.id}`} push asChild style={styles.link}>
        <Pressable>
          {(state) => (
            <View
              style={[
                styles.surface,
                { backgroundColor: theme.backgroundCard },
                // Hover (web only): a lighter card.
                (state as { hovered?: boolean }).hovered && { backgroundColor: theme.backgroundElement },
                state.pressed && styles.pressed,
              ]}>
              {/* The title below names the card, so the photo is decorative: empty alt on the web. */}
              <Image
                source={listing.imageUris[0]}
                style={[styles.image, { backgroundColor: theme.backgroundElement }]}
                contentFit="cover"
                transition={150}
                accessibilityLabel=""
              />
              <View style={styles.info}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {listing.title}
                </ThemedText>
                <ThemedText type="small" numberOfLines={1} style={{ color: theme.textSecondary }}>
                  {listing.brand ? `${listing.size} · ${listing.brand}` : `Size ${listing.size}`}
                </ThemedText>
                {/* Just the rental price; the buy price is on the listing page. */}
                <ThemedText type="smallBold" numberOfLines={1} style={{ color: theme.accent }}>
                  {listing.soldAt
                    ? 'Sold'
                    : listing.rentable === false
                      ? formatPrice(listing.salePrice ?? 0)
                      : formatPricePerDay(listing.pricePerDay)}
                </ThemedText>
              </View>
            </View>
          )}
        </Pressable>
      </Link>
      <SaveButton listingId={listing.id} listingTitle={listing.title} />
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
  },
  /** No overflow clipping here or on card, or it would cut off the link's focus ring. */
  link: {
    flex: 1,
    borderRadius: 20,
  },
  surface: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.7,
  },
  image: {
    width: '100%',
    aspectRatio: 1,
  },
  info: {
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    gap: Spacing.half,
  },
});
