import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { NotificationsButton } from '@/components/notifications-button';
import { ProfileButton } from '@/components/profile-button';
import { ThemedText } from '@/components/themed-text';
import { Wordmark } from '@/components/wordmark';
import { Spacing } from '@/constants/theme';
import { useIsGuest } from '@/hooks/use-session';
import { useIsWide } from '@/hooks/use-wide';

type TabHeaderProps = {
  title: string;
  /** The search bar and anything under it (chips, segments). Same spacing on every tab. */
  children?: ReactNode;
  style?: object;
};

/**
 * The top of every tab: title on the left, bell and profile photo on the right, then the search
 * bar. One component so the title, icons, and search bar sit in exactly the same place everywhere.
 */
export function TabHeader({ title, children, style }: TabHeaderProps) {
  const guest = useIsGuest();
  const wide = useIsWide();
  // On a laptop the logo, bell and profile photo are in the sidebar. Home's title is the logo, so
  // its title row goes; the other tabs keep their name.
  if (wide) {
    return (
      <View style={[styles.header, styles.wideHeader, style]}>
        {title === 'Lendr' ? null : (
          <View style={styles.titleRow}>
            <ThemedText type="subtitle" themeColor="accent" numberOfLines={1} style={styles.title}>
              {title}
            </ThemedText>
          </View>
        )}
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.header, style]}>
      <View style={styles.titleRow}>
        {/* Home's title is the app name, so it shows the logo instead of text. */}
        {title === 'Lendr' ? (
          <View style={styles.title}>
            <Wordmark height={30} />
          </View>
        ) : (
          <ThemedText type="subtitle" themeColor="accent" numberOfLines={1} style={styles.title}>
            {title}
          </ThemedText>
        )}
        <View style={styles.actions}>
          {guest ? null : <NotificationsButton />}
          <ProfileButton />
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  // Same side padding as the page content below, so the search bar and cards line up.
  wideHeader: {
    paddingTop: Spacing.four,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 40,
  },
  title: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
