import { useState, type ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { ListingCard } from '@/components/listing-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { padToColumns, useGridColumns } from '@/hooks/use-wide';
import type { Listing } from '@/lib/data/types';
import { useTabBarPadding } from '@/hooks/use-tab-bar-space';

type ListingGridProps = {
  listings: Listing[];
  header?: ReactElement;
  emptyText?: string;
};

/** Cards rendered at first and added each time the end comes into view. */
const PAGE_SIZE = 20;

/** Grid of listings (2 columns on a phone, up to 5 on a laptop) that keeps loading more as you scroll. */
export function ListingGrid({ listings, header, emptyText = 'No listings yet.' }: ListingGridProps) {
  const tabBarPadding = useTabBarPadding(Spacing.five);
  const [shown, setShown] = useState(PAGE_SIZE);
  const columns = useGridColumns();
  return (
    <FlatList
      key={columns}
      data={padToColumns(listings.slice(0, shown), columns)}
      onEndReached={() => setShown((count) => (count < listings.length ? count + PAGE_SIZE : count))}
      onEndReachedThreshold={0.6}
      keyExtractor={(item, index) => item?.id ?? `empty-${index}`}
      numColumns={columns}
      renderItem={({ item }) => (
        <View style={styles.cell}>{item ? <ListingCard listing={item} /> : null}</View>
      )}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          {emptyText}
        </ThemedText>
      }
      columnWrapperStyle={styles.row}
      contentContainerStyle={[styles.content, tabBarPadding]}
      contentInsetAdjustmentBehavior="automatic"
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.four,
  },
  row: {
    gap: Spacing.three,
  },
  cell: {
    flex: 1,
  },
  empty: {
    textAlign: 'center',
    paddingTop: Spacing.five,
  },
});
