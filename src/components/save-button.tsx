import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';
import { useSaveState } from '@/hooks/use-saves';
import { requireSignIn } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { toggleSave } from '@/lib/data/saves';

type SaveButtonProps = {
  listingId: string;
  /** Names the heart for screen readers ("Save Navy blazer"), since a page shows many of them. */
  listingTitle?: string;
  /** "overlay" sits on a photo; "inline" sits in text content. */
  variant?: 'overlay' | 'inline';
  /** Bigger, for the listing page's main photo. */
  large?: boolean;
  /** Called right after saving (not unsaving), e.g. to offer adding it to a shelf. */
  onSaved?: () => void;
  /** Press and hold, e.g. to pick shelves. */
  onLongPress?: () => void;
};

/** Heart that saves a listing, with the number of people who saved it. */
export function SaveButton({ listingId, listingTitle, variant = 'overlay', large = false, onSaved, onLongPress }: SaveButtonProps) {
  const theme = useTheme();
  const { isSaved, count } = useSaveState(listingId);

  return (
    <Pressable
      onPress={() => {
        if (!requireSignIn('Log in to save favorites.')) return;
        if (!isSaved) onSaved?.();
        toggleSave(listingId);
      }}
      onLongPress={onLongPress && (() => requireSignIn('Log in to make shelves.') && onLongPress())}
      accessibilityRole="button"
      accessibilityState={{ selected: isSaved }}
      accessibilityLabel={[isSaved ? 'Unsave' : 'Save', listingTitle].filter(Boolean).join(' ')}
      accessibilityHint={`${count} ${count === 1 ? 'person has' : 'people have'} saved this`}
      hitSlop={8}
      style={({ pressed }) => [
        styles.button,
        variant === 'overlay' && styles.overlay,
        variant === 'overlay' && large && styles.large,
        variant === 'inline' && [styles.inline, { borderColor: theme.border }],
        pressed && styles.pressed,
      ]}>
      <SymbolView
        name={
          isSaved
            ? { ios: 'heart.fill', android: 'favorite', web: 'favorite' }
            : { ios: 'heart', android: 'favorite_border', web: 'favorite_border' }
        }
        tintColor={isSaved ? theme.accent : variant === 'overlay' ? theme.onPhoto : theme.text}
        size={large ? 22 : variant === 'overlay' ? 18 : 16}
      />
      {/* Photos get a fixed-size heart so tapping it never changes its size; the count shows on the listing page. */}
      {variant === 'inline' && count > 0 ? (
        <ThemedText type="smallBold" style={{ color: theme.text }}>
          {count}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
  },
  overlay: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    // A dark pill so the white outline heart reads on any photo.
    backgroundColor: Colors.photoOverlay,
  },
  large: {
    top: Spacing.three,
    right: Spacing.three,
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  inline: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  pressed: {
    opacity: 0.6,
  },
});
