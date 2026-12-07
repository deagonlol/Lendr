import { router } from 'expo-router';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TabHeader } from '@/components/tab-header';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useIsGuest } from '@/hooks/use-session';
import { getAccountFailedSnapshot, retryLoad, subscribeToAccountFailed } from '@/lib/data/auth';

type GuestGateProps = {
  /** The tab's title, so the header matches the signed-in screen. */
  title: string;
  /** Why logging in is worth it, e.g. "Log in to message lenders." */
  message: string;
  children: ReactNode;
};

/**
 * Shows a tab's content when signed in, or a log in prompt when browsing as a guest. When there's a
 * saved sign-in that didn't load (offline at launch), it says so and offers Try again instead.
 */
export function GuestGate({ title, message, children }: GuestGateProps) {
  const guest = useIsGuest();
  const accountFailed = useSyncExternalStore(
    subscribeToAccountFailed,
    getAccountFailedSnapshot,
    getAccountFailedSnapshot,
  );
  const [retrying, setRetrying] = useState(false);
  if (!guest) return children;

  if (accountFailed) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <TabHeader title={title} />
        <View style={styles.body} accessibilityRole="alert">
          <ThemedText type="subtitle" style={styles.center}>
            Couldn’t load your account
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.center}>
            You’re still signed in. Check your connection, then try again.
          </ThemedText>
          <View style={styles.buttons}>
            <Button
              title={retrying ? 'Trying…' : 'Try again'}
              disabled={retrying}
              onPress={() => {
                setRetrying(true);
                void retryLoad().finally(() => setRetrying(false));
              }}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <TabHeader title={title} />
      <View style={styles.body}>
        <ThemedText type="subtitle" style={styles.center}>
          {message}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          Lendr is for UT students. Log in with your UT email, or browse the closet first.
        </ThemedText>
        <View style={styles.buttons}>
          <Button title="Log in" onPress={() => router.push('/sign-in')} />
          <Button title="Create an account" variant="outline" onPress={() => router.push('/sign-up')} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
  buttons: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
});
