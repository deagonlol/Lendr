import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { ChatThread } from '@/components/chat-thread';
import { ChipGroup } from '@/components/chip-group';
import { SearchBar } from '@/components/search-bar';
import { TabHeader } from '@/components/tab-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { GuestGate } from '@/components/guest-gate';
import { Spacing } from '@/constants/theme';
import { useConversationSummaries, type ConversationSummary } from '@/hooks/use-conversations';
import { useCurrentUser } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { useIsWide } from '@/hooks/use-wide';
import { formatMessageTime } from '@/lib/format';
import { useTabBarPadding } from '@/hooks/use-tab-bar-space';

/** Same split as Orders: chats about things you rent or buy, and chats about your own listings. */
const FILTERS = ['All', 'Renting', 'Lending'] as const;
type Filter = (typeof FILTERS)[number];

const EMPTY: Record<Filter, string> = {
  All: 'No messages yet. Message an owner from any listing.',
  'Renting': 'No chats about things you’re renting or buying yet. Message an owner from any listing.',
  'Lending': 'No one has messaged you about your listings yet.',
};

/** Your conversations, newest first, searchable by person, item, or message. */
export default function InboxScreen() {
  return (
    <GuestGate title="Inbox" message="Log in to message lenders and borrowers.">
      <InboxScreenContent />
    </GuestGate>
  );
}

function InboxScreenContent() {
  const tabBarPadding = useTabBarPadding(Spacing.five);
  const summaries = useConversationSummaries();
  const wide = useIsWide();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  // On a laptop the chosen conversation opens on the right instead of as its own screen.
  const [openId, setOpenId] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return summaries.filter((summary) => {
      if (filter === 'Renting' && summary.role !== 'borrower') return false;
      if (filter === 'Lending' && summary.role !== 'lender') return false;
      if (!q) return true;
      return [summary.otherUserName, summary.listing?.title, summary.lastMessage?.text].some((text) =>
        text?.toLowerCase().includes(q),
      );
    });
  }, [summaries, query, filter]);

  const list = (
    <SafeAreaView style={styles.container} edges={['top']}>
      <TabHeader title="Inbox">
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search messages…"
          returnKeyType="search"
          clearButtonMode="while-editing"
          autoCorrect={false}
        />
        <ChipGroup variant="segment" options={FILTERS} value={filter} onChange={(next) => next && setFilter(next)} />
      </TabHeader>
      <FlatList
        data={shown}
        keyExtractor={(item) => item.conversation.id}
        renderItem={({ item }) => (
          <ConversationRow
            summary={item}
            selected={wide && item.conversation.id === openId}
            onOpen={wide ? () => setOpenId(item.conversation.id) : undefined}
          />
        )}
        ListEmptyComponent={
          <ThemedText themeColor="textSecondary" style={styles.empty}>
            {query.trim() ? 'No conversations match your search.' : EMPTY[filter]}
          </ThemedText>
        }
        contentContainerStyle={[styles.list, tabBarPadding]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
      />
    </SafeAreaView>
  );

  if (!wide) return <ThemedView style={styles.container}>{list}</ThemedView>;

  // A laptop: conversations on the left, the open one on the right, like a desktop messages app.
  return (
    <ThemedView style={[styles.container, styles.split]}>
      <View style={[styles.listPane, { borderRightColor: theme.border }]}>{list}</View>
      <View style={styles.container}>
        {openId ? (
          <ChatThread key={openId} id={openId} embedded />
        ) : (
          <View style={styles.pick}>
            <ThemedText themeColor="textSecondary">Pick a conversation to read it here.</ThemedText>
          </View>
        )}
      </View>
    </ThemedView>
  );
}

type ConversationRowProps = {
  summary: ConversationSummary;
  /** The one open on the right (laptop). */
  selected?: boolean;
  /** Open it in place (laptop). Without this, it opens the chat screen. */
  onOpen?: () => void;
};

function ConversationRow({ summary, selected = false, onOpen }: ConversationRowProps) {
  const theme = useTheme();
  const currentUser = useCurrentUser();
  const { conversation, otherUserName, otherUserAvatarUrl, listing, lastMessage, unread } = summary;
  const preview = lastMessage
    ? `${lastMessage.senderId === currentUser.id ? 'You: ' : ''}${lastMessage.text || (lastMessage.imagePath ? '📷 Photo' : '')}`
    : 'No messages yet';

  return (
    <Pressable
      onPress={onOpen ?? (() => router.push(`/chat/${conversation.id}`))}
      accessibilityRole="link"
      accessibilityLabel={`${otherUserName}${unread > 0 ? `, ${unread} unread` : ''}. ${preview}`}
      accessibilityState={{ selected }}
      style={(state) => [
        styles.row,
        { borderColor: selected ? theme.accent : theme.border },
        (selected || (state as { hovered?: boolean }).hovered) && { backgroundColor: theme.backgroundCard },
        state.pressed && styles.pressed,
      ]}>
      <View>
        <Avatar name={otherUserName} uri={otherUserAvatarUrl} size={48} />
        {unread > 0 ? (
          <View style={[styles.unreadDot, { backgroundColor: theme.accent, borderColor: theme.background }]} />
        ) : null}
      </View>
      <View style={styles.rowText}>
        <View style={styles.rowTop}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.flex}>
            {otherUserName}
          </ThemedText>
          {lastMessage ? (
            <ThemedText type="small" themeColor="accent">
              {formatMessageTime(lastMessage.createdAt)}
            </ThemedText>
          ) : null}
        </View>
        {listing ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {summary.role === 'lender' ? `Your listing · ${listing.title}` : `Renting · ${listing.title}`}
          </ThemedText>
        ) : null}
        {/* Grey like the line above, so the name stands out; unread messages stay white and bold. */}
        <ThemedText
          type={unread > 0 ? 'smallBold' : 'small'}
          themeColor={unread > 0 ? 'text' : 'textSecondary'}
          numberOfLines={1}>
          {preview}
        </ThemedText>
      </View>
      {listing ? (
        <Image accessibilityLabel=""
          source={listing.imageUris[0]}
          style={[styles.thumb, { backgroundColor: theme.backgroundElement }]}
          contentFit="cover"
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  split: {
    flexDirection: 'row',
  },
  listPane: {
    width: 400,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  pick: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  controls: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  list: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.two,
  },
  empty: {
    textAlign: 'center',
    padding: Spacing.five,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: 20,
  },
  pressed: {
    opacity: 0.6,
  },
  rowText: {
    flex: 1,
    gap: Spacing.half,
  },
  rowTop: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  thumb: {
    width: 44,
    height: 56,
    borderRadius: 6,
  },
});
