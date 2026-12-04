import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useFeed } from '@/hooks/use-notices';
import { useNow } from '@/hooks/use-now';
import { useCurrentUser } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { FEED_DAYS, formatAgo, time, type FeedItem } from '@/lib/data/feed';
import { markSeen } from '@/lib/notifications-seen';
import { sendTestNotification } from '@/lib/schedule-reminders';

/**
 * What happened: requests, pickups, returns, reviews, and messages, newest first. Opening it marks
 * everything read; what was new stays under "New" until you leave.
 */
export default function NotificationsScreen() {
  const user = useCurrentUser();
  const { items, seenAt } = useFeed();
  const now = useNow();
  const [testStatus, setTestStatus] = useState<string | null>(null);
  // The last visit, held for this visit, so items stay under New while you read them.
  const [lastVisit, setLastVisit] = useState<number | undefined>(seenAt);
  if (lastVisit === undefined && seenAt !== undefined) setLastVisit(seenAt);

  // Once the last visit is held, mark everything read (and clear the bell).
  useEffect(() => {
    if (lastVisit !== undefined) markSeen(user.id);
  }, [lastVisit, user.id]);

  const fresh = lastVisit === undefined ? [] : items.filter((item) => time(item.at) > lastVisit);
  const earlier = items.filter((item) => !fresh.includes(item));

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {items.length === 0 ? (
          <ThemedText themeColor="textSecondary" style={styles.center}>
            Nothing yet. Requests, pickups, returns, reviews, and messages show up here.
          </ThemedText>
        ) : null}
        <Section title="New" items={fresh} now={now} isNew />
        <Section title="Earlier" items={earlier} now={now} />
        {items.length > 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            Showing the last {FEED_DAYS} days.
          </ThemedText>
        ) : null}
        {__DEV__ ? (
          <View style={styles.test}>
            <Button
              title="Send a test notification"
              variant="secondary"
              onPress={async () => {
                setTestStatus('Scheduling…');
                const problem = await sendTestNotification();
                setTestStatus(problem ?? 'Sent. It shows up in about 5 seconds, even with the app open.');
              }}
            />
            {testStatus ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                {testStatus}
              </ThemedText>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </ThemedView>
  );
}

function Section({ title, items, now, isNew = false }: { title: string; items: FeedItem[]; now: Date; isNew?: boolean }) {
  const theme = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {title}
      </ThemedText>
      <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
        {items.map((item, index) => (
          <Pressable
            key={item.key}
            onPress={() => router.push(item.href as Href)}
            accessibilityRole="link"
            accessibilityLabel={[isNew ? 'New' : null, item.title, item.detail].filter(Boolean).join('. ')}
            style={({ pressed }) => [
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
              pressed && styles.pressed,
            ]}>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: !isNew
                    ? 'transparent'
                    : item.tone === 'danger'
                      ? theme.danger
                      : theme.accent,
                },
              ]}
            />
            <View style={styles.text}>
              <ThemedText
                type={isNew ? 'smallBold' : 'small'}
                themeColor={item.tone === 'danger' ? 'danger' : 'text'}>
                {item.title}
              </ThemedText>
              {item.detail ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {item.detail}
                </ThemedText>
              ) : null}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {formatAgo(item.at, now)}
            </ThemedText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.four,
  },
  section: {
    gap: Spacing.two,
  },
  list: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  pressed: {
    opacity: 0.6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  test: {
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
});
