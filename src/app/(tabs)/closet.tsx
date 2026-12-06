import { router } from 'expo-router';
import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DraftList } from '@/components/draft-card';
import { GuestGate } from '@/components/guest-gate';
import { ListingCard } from '@/components/listing-card';
import { SearchBar } from '@/components/search-bar';
import { ShelfCard } from '@/components/shelf-card';
import { TabHeader } from '@/components/tab-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Spacing } from '@/constants/theme';
import { useListingsByOwner } from '@/hooks/use-listings';
import { useSavedListings } from '@/hooks/use-saves';
import { useCurrentUser } from '@/hooks/use-session';
import { useShelves, type ShelfWithListings } from '@/hooks/use-shelves';
import { useTabBarPadding } from '@/hooks/use-tab-bar-space';
import { padToColumns, useGridColumns } from '@/hooks/use-wide';
import { listingMentions } from '@/lib/data/listings';
import type { Listing } from '@/lib/data/types';

const ALL_SAVED_ID = 'all-saved';

/** One line of the closet page: a section heading, a note, the drafts, or a row of cards. */
type Row =
  | {
      kind: 'heading';
      key: string;
      title: string;
      action?: { label: string; onPress: () => void };
    }
  | { kind: 'note'; key: string; text: string }
  | { kind: 'drafts'; key: string }
  | { kind: 'shelves'; key: string; items: (ShelfWithListings | null)[] }
  | { kind: 'listings'; key: string; items: (Listing | null)[] };

/**
 * Your closet, on one page: your shelves first (everything you hang up lands on "All saved", then
 * the shelves you make), then the pieces you've listed, with any drafts. Searching shows the saved
 * pieces and your listings that match.
 */
export default function ClosetScreen() {
  return (
    <GuestGate title="My Closet" message="Log in to list your clothes and save favorites.">
      <ClosetScreenContent />
    </GuestGate>
  );
}

function ClosetScreenContent() {
  const tabBarPadding = useTabBarPadding(Spacing.five);
  const columns = useGridColumns();
  const user = useCurrentUser();
  const saved = useSavedListings(user.id);
  const mine = useListingsByOwner(user.id);
  const shelves = useShelves();
  const [query, setQuery] = useState('');
  const searching = query.trim().length > 0;

  const rows = useMemo(() => {
    const chunk = <T,>(items: T[]) => {
      const padded = padToColumns(items, columns);
      return Array.from({ length: padded.length / columns }, (_, i) => padded.slice(i * columns, (i + 1) * columns));
    };
    const out: Row[] = [];

    // Shelves, or the saved pieces that match a search.
    if (searching) {
      const pieces = saved.filter((listing) => listingMentions(listing, query));
      out.push({ kind: 'heading', key: 'saved', title: 'Saved' });
      if (pieces.length === 0)
        out.push({
          kind: 'note',
          key: 'saved-none',
          text: 'Nothing you saved matches.',
        });
      chunk(pieces).forEach((items, i) => out.push({ kind: 'listings', key: `saved-${i}`, items }));
    } else {
      const allSaved: ShelfWithListings = {
        id: ALL_SAVED_ID,
        ownerId: user.id,
        name: 'All saved',
        listingIds: [],
        createdAt: '',
        listings: saved,
      };
      out.push({
        kind: 'heading',
        key: 'shelves',
        title: 'Shelves',
        action: {
          label: 'New shelf',
          onPress: () => router.push('/shelf/name'),
        },
      });
      out.push({
        kind: 'note',
        key: 'shelves-note',
        text: 'Tap the hanger on any piece to save it to All saved. Make shelves to group looks for an event.',
      });
      chunk([allSaved, ...shelves]).forEach((items, i) => out.push({ kind: 'shelves', key: `shelves-${i}`, items }));
    }

    // What you've listed.
    const listed = searching ? mine.filter((listing) => listingMentions(listing, query)) : mine;
    out.push({ kind: 'heading', key: 'mine', title: 'Your listings' });
    if (!searching) out.push({ kind: 'drafts', key: 'drafts' });
    if (listed.length === 0) {
      out.push({
        kind: 'note',
        key: 'mine-none',
        text: searching
          ? 'None of your listings match.'
          : 'Nothing listed yet. Use the Lend tab to list a piece others can borrow or buy.',
      });
    }
    chunk(listed).forEach((items, i) => out.push({ kind: 'listings', key: `mine-${i}`, items }));
    return out;
  }, [columns, mine, query, saved, searching, shelves, user.id]);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <TabHeader title="My Closet">
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search your closet…"
            returnKeyType="search"
            clearButtonMode="while-editing"
            autoCorrect={false}
          />
        </TabHeader>
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          renderItem={({ item }) => <ClosetRow row={item} />}
          contentContainerStyle={[styles.list, tabBarPadding]}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function ClosetRow({ row }: { row: Row }): ReactElement | null {
  switch (row.kind) {
    case 'heading':
      return (
        <View style={styles.heading}>
          <ThemedText accessibilityRole="header" style={styles.headingTitle}>
            {row.title}
          </ThemedText>
          {row.action ? (
            <Pressable
              onPress={row.action.onPress}
              accessibilityRole="button"
              // Real padding, cancelled by margin, so the target is 44pt tall without moving the row.
              style={styles.actionTarget}>
              <ThemedText type="smallBold" themeColor="accent" style={styles.action}>
                + {row.action.label}
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
      );
    case 'note':
      return (
        <ThemedText type="small" themeColor="textSecondary">
          {row.text}
        </ThemedText>
      );
    case 'drafts':
      return <DraftList />;
    case 'shelves':
      return (
        <View style={styles.row}>
          {row.items.map((shelf, i) => (
            <View key={shelf?.id ?? `empty-${i}`} style={styles.cell}>
              {shelf ? <ShelfCard shelf={shelf} href={shelf.id === ALL_SAVED_ID ? '/saved' : undefined} /> : null}
            </View>
          ))}
        </View>
      );
    case 'listings':
      return (
        <View style={styles.row}>
          {row.items.map((listing, i) => (
            <View key={listing?.id ?? `empty-${i}`} style={styles.cell}>
              {listing ? <ListingCard listing={listing} /> : null}
            </View>
          ))}
        </View>
      );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: Spacing.three,
  },
  headingTitle: {
    fontFamily: Fonts.heading,
    fontSize: 20,
    lineHeight: 26,
  },
  actionTarget: {
    paddingVertical: 14,
    marginVertical: -14,
    paddingLeft: Spacing.three,
    marginLeft: -Spacing.three,
  },
  action: {
    fontSize: 12,
    lineHeight: 16,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  cell: {
    flex: 1,
  },
});
