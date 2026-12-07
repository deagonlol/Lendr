import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { LEGAL_CONTACT } from '@/constants/legal';
import { useTheme } from '@/hooks/use-theme';

const LINKS: { label: string; href: Href }[] = [
  { label: 'How Lendr works', href: '/tour' },
  { label: 'Terms of Service', href: '/legal/terms' },
  { label: 'Privacy Policy', href: '/legal/privacy' },
];

/** About Lendr, opened from the ⓘ on Profile: the tour, the Terms and Privacy Policy, and the version. */
export default function AboutScreen() {
  const theme = useTheme();
  const version = Constants.expoConfig?.version;

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
          {LINKS.map((link, index) => (
            <Pressable
              key={link.label}
              onPress={() => router.push(link.href)}
              accessibilityRole="link"
              style={({ pressed }) => [
                styles.row,
                index > 0 && { borderTopWidth: 1, borderTopColor: theme.background },
                pressed && styles.pressed,
              ]}>
              <ThemedText style={styles.flex}>{link.label}</ThemedText>
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                tintColor={theme.textSecondary}
                size={16}
              />
            </Pressable>
          ))}
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
          {[version ? `Lendr ${version} (beta)` : 'Lendr (beta)', LEGAL_CONTACT ? `Questions? ${LEGAL_CONTACT}` : null]
            .filter(Boolean)
            .join('\n')}
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  list: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  pressed: {
    opacity: 0.6,
  },
  flex: {
    flex: 1,
  },
  footer: {
    textAlign: 'center',
  },
});
