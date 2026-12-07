import { useState, type ReactElement } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ListingCard } from '@/components/listing-card';
import { ReviewCard } from '@/components/review-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { padToColumns, useGridColumns } from '@/hooks/use-wide';
import type { Listing, Review } from '@/lib/data/types';

type ProfileFeedProps = {
  header: ReactElement;
  /** What's under the header: a grid of listings, or a list of reviews. */
  content: { kind: 'listings'; listings: Listing[] } | { kind: 'reviews'; reviews: Review[]; viewerId?: string };
  emptyText: string;
};

type Item =
  | { kind: 'row'; key: string; listings: (Listing | null)[] }
  | { kind: 'review'; key: string; review: Review; canReply: boolean };

/** Listings shown at first and added each time the end comes into view. */
const PAGE_SIZE = 20;

/**
 * A profile's scrolling page: the header, then the chosen section. One list for every section, so
 * switching from Closet to Reviews keeps your place instead of jumping back to the top.
 */
export function ProfileFeed({ header, content, emptyText }: ProfileFeedProps) {
  const columns = useGridColumns();
  const [shown, setShown] = useState(PAGE_SIZE);
  // Tall enough to scroll the header off screen even when the section is short, so switching
  // sections never pulls the page back down.
  const [headerHeight, setHeaderHeight] = useState(0);
  const { height: windowHeight } = useWindowDimensions();

  let items: Item[];
  let total = 0;
  if (content.kind === 'listings') {
    total = content.listings.length;
    const cells = padToColumns(content.listings.slice(0, shown), columns);
    items = [];
    for (let start = 0; start < cells.length; start += columns) {
      const row = cells.slice(start, start + columns);
      items.push({ kind: 'row', key: `row-${row[0]?.id ?? start}`, listings: row });
    }
  } else {
    items = content.reviews.map((review) => ({
      kind: 'review',
      key: review.id,
      review,
      canReply: content.viewerId !== undefined && review.revieweeId === content.viewerId && !review.reply,
    }));
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) =>
        item.kind === 'row' ? (
          <View style={styles.row}>
            {item.listings.map((listing, index) => (
              <View key={listing?.id ?? `empty-${index}`} style={styles.cell}>
                {listing ? <ListingCard listing={listing} /> : null}
              </View>
            ))}
          </View>
        ) : (
          <ReviewCard review={item.review} canReply={item.canReply} />
        )
      }
      onEndReached={() => setShown((count) => (count < total ? count + PAGE_SIZE : count))}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={<View onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>{header}</View>}
      ListEmptyComponent={
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          {emptyText}
        </ThemedText>
      }
      contentContainerStyle={[styles.content, { minHeight: headerHeight + windowHeight }]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    // One gap for both sections, so the tabs don't shift when you switch.
    gap: Spacing.three,
  },
  // Grid rows sit a little further apart, like ListingGrid.
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingBottom: Spacing.two,
  },
  cell: {
    flex: 1,
  },
  empty: {
    textAlign: 'center',
    paddingTop: Spacing.five,
  },
});
