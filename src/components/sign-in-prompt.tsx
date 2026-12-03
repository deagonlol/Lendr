import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { createStore } from '@/lib/data/store';

/** What the guest tried to do, e.g. "Log in to save favorites." Null when the pop-up is closed. */
const promptStore = createStore<string | null>(null);

/** Opens the log in pop-up. Guests stay where they are until they choose to log in. */
export function askToSignIn(message = 'Log in to do that.') {
  promptStore.set(message);
}

function close() {
  promptStore.set(null);
}

/** The pop-up itself. Rendered once, in the root layout. */
export function SignInPrompt() {
  const theme = useTheme();
  const message = useSyncExternalStore(promptStore.subscribe, promptStore.get, promptStore.get);

  function go(path: '/sign-in' | '/sign-up') {
    close();
    router.push(path);
  }

  return (
    <Modal visible={message !== null} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close">
        {/* Taps on the card itself don't close it. */}
        <Pressable
          style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
          onPress={() => {}}>
          <ThemedText type="subtitle" style={styles.center}>
            {message}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.center}>
            Lendr is for UT students. Log in with your UT email to borrow, lend and message.
          </ThemedText>
          <View style={styles.buttons}>
            <Button title="Log in" onPress={() => go('/sign-in')} />
            <Button title="Create an account" variant="outline" onPress={() => go('/sign-up')} />
            <Pressable onPress={close} accessibilityRole="button" hitSlop={8} style={styles.notNow}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                Not now
              </ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
  buttons: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  notNow: {
    alignSelf: 'center',
    paddingVertical: Spacing.two,
  },
});
