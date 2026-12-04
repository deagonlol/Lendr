import { SymbolView } from 'expo-symbols';
import { useEffect, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { WideSidebar } from '@/components/wide-sidebar';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import { READABLE_WIDTH } from '@/hooks/use-wide';

/**
 * How each screen lays out in a laptop browser window:
 * - full: the whole window, no sidebar (the tour, the loading lab).
 * - auth: log in and sign up, as a centered column, no sidebar.
 * - dialog: a centered card over the dimmed screen underneath; click outside or Esc to close.
 * - tabs: the five tabs, next to the sidebar.
 * - wide: browsing and detail screens that use the full width (search, a listing, a profile, a shelf).
 * - readable: everything else (a chat, an order, a form), centered at a readable width.
 */
type Kind = 'full' | 'auth' | 'dialog' | 'tabs' | 'wide' | 'readable';

const KINDS: Record<string, Kind> = {
  tour: 'full',
  'loading-lab': 'full',
  'sign-in': 'auth',
  'sign-up': 'auth',
  'forgot-password': 'auth',
  'confirm-email': 'auth',
  'review/[rentalId]': 'dialog',
  'edit-profile': 'dialog',
  'report/[userId]': 'dialog',
  'propose/[rentalId]': 'dialog',
  'shelf/name': 'dialog',
  'add-to-shelf/[listingId]': 'dialog',
  '(tabs)': 'tabs',
  search: 'wide',
  'listing/[id]': 'wide',
  'user/[id]': 'wide',
  'shelf/[id]': 'wide',
  saved: 'wide',
  profile: 'wide',
  'admin/reports': 'wide',
};

export function isDialogRoute(name: string) {
  return KINDS[name] === 'dialog';
}

type HeaderRight = (props: { tintColor?: string; canGoBack: boolean }) => ReactNode;

type WideScreenProps = {
  routeName: string;
  title?: string;
  headerRight?: HeaderRight;
  canGoBack: boolean;
  goBack: () => void;
  children: ReactElement;
};

/** Wraps every screen of the root stack in a laptop browser window (the stack's `screenLayout`). */
export function WideScreen({ routeName, title, headerRight, canGoBack, goBack, children }: WideScreenProps) {
  const kind = KINDS[routeName] ?? 'readable';

  if (kind === 'full') return children;

  if (kind === 'dialog') {
    return (
      <Dialog title={title} close={goBack}>
        {children}
      </Dialog>
    );
  }

  if (kind === 'auth') {
    return (
      <View style={styles.authPage}>
        <View style={styles.authColumn}>
          {routeName !== 'sign-in' ? (
            <Header title={title} canGoBack={canGoBack} goBack={goBack} headerRight={headerRight} />
          ) : null}
          <View style={styles.fill}>{children}</View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.withSidebar}>
      <WideSidebar />
      <View style={styles.fill}>
        {kind === 'tabs' ? (
          children
        ) : (
          <View style={[styles.fill, kind === 'readable' && styles.readable]}>
            <Header title={title} canGoBack={canGoBack} goBack={goBack} headerRight={headerRight} />
            <View style={styles.fill}>{children}</View>
          </View>
        )}
      </View>
    </View>
  );
}

/** A centered card over the dimmed screen underneath. Clicking outside, the ✕, or Esc closes it. */
function Dialog({ title, close, children }: { title?: string; close: () => void; children: ReactElement }) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  return (
    <View style={styles.dialogPage}>
      <Pressable
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={[StyleSheet.absoluteFill, styles.backdrop]}
      />
      <View style={styles.dialog} accessibilityViewIsModal>
        <View style={[styles.dialogHeader, { borderBottomColor: Colors.border }]}>
          <ThemedText style={styles.title} numberOfLines={1}>
            {title}
          </ThemedText>
          <IconButton icon="close" label="Close" onPress={close} />
        </View>
        <View style={styles.fill}>{children}</View>
      </View>
    </View>
  );
}

type HeaderProps = { title?: string; canGoBack: boolean; goBack: () => void; headerRight?: HeaderRight };

/** The top bar for pushed screens, lined up with the screen's content instead of the window edge. */
function Header({ title, canGoBack, goBack, headerRight }: HeaderProps) {
  return (
    <View style={styles.header}>
      {canGoBack ? <IconButton icon="back" label="Back" onPress={goBack} /> : null}
      <ThemedText style={[styles.title, styles.fill]} numberOfLines={1} accessibilityRole="header">
        {title}
      </ThemedText>
      {headerRight?.({ tintColor: Colors.text, canGoBack })}
    </View>
  );
}

function IconButton({ icon, label, onPress }: { icon: 'back' | 'close'; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={(state) => [
        styles.iconButton,
        (state as { hovered?: boolean }).hovered && { backgroundColor: Colors.backgroundElement },
        state.pressed && styles.pressed,
      ]}>
      <SymbolView
        name={
          icon === 'back'
            ? { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }
            : { ios: 'xmark', android: 'close', web: 'close' }
        }
        tintColor={Colors.text}
        size={22}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  withSidebar: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.background,
  },
  readable: {
    width: '100%',
    maxWidth: READABLE_WIDTH,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 64,
    paddingHorizontal: Spacing.three,
  },
  title: {
    fontFamily: Fonts.heading,
    fontSize: 20,
    lineHeight: 26,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  authPage: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  authColumn: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    paddingTop: Spacing.five,
  },
  dialogPage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.five,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  dialog: {
    width: '100%',
    maxWidth: 560,
    height: '100%',
    maxHeight: 760,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: Colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 60,
    paddingLeft: Spacing.four,
    paddingRight: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
