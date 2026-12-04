import { router, usePathname, type Href } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ThemedText } from '@/components/themed-text';
import { Wordmark } from '@/components/wordmark';
import { Fonts, Spacing } from '@/constants/theme';
import { useUnreadChatCount } from '@/hooks/use-conversations';
import { useNotices } from '@/hooks/use-notices';
import { requireSignIn, useCurrentUser, useIsGuest } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { SIDEBAR_WIDTH } from '@/hooks/use-wide';

type Item = {
  label: string;
  href: Href;
  path: string;
  icon: SymbolViewProps['name'];
  /** Tabs that need an account: guests get the log in pop-up instead. */
  guestMessage?: string;
};

/** Same tabs, order and icons as the phone tab bar. */
const ITEMS: Item[] = [
  { label: 'HOME', href: '/', path: '/', icon: { ios: 'house', android: 'home', web: 'home' } },
  {
    label: 'CLOSET',
    href: '/closet',
    path: '/closet',
    icon: { ios: 'hanger', android: 'checkroom', web: 'checkroom' },
    guestMessage: 'Log in to see your closet.',
  },
  {
    label: 'LEND',
    // Cast: the generated route types predate the Lend tab.
    href: '/lend' as Href,
    path: '/lend',
    icon: { ios: 'plus.square', android: 'add_box', web: 'add_box' },
    guestMessage: 'Log in to lend your clothes.',
  },
  {
    label: 'INBOX',
    href: '/inbox',
    path: '/inbox',
    icon: { ios: 'ellipsis.bubble', android: 'chat', web: 'chat' },
    guestMessage: 'Log in to see your messages.',
  },
  {
    label: 'ORDERS',
    href: '/orders',
    path: '/orders',
    icon: { ios: 'tshirt', android: 'apparel', web: 'apparel' },
    guestMessage: 'Log in to see your orders.',
  },
];

/**
 * The laptop sidebar, on every screen except the full-window ones (tour, log in): the Lendr logo,
 * the five tabs, and your notifications and profile at the bottom. Replaces the phone's tab bar and
 * the logo, bell and profile photo in each tab's header.
 */
export function WideSidebar() {
  const theme = useTheme();
  const pathname = usePathname();
  const unreadChats = useUnreadChatCount();
  const guest = useIsGuest();

  return (
    <View style={[styles.sidebar, { borderRightColor: theme.border, backgroundColor: theme.background }]}>
      <Pressable
        onPress={() => router.navigate('/')}
        accessibilityRole="link"
        accessibilityLabel="Lendr home"
        style={styles.logo}>
        <Wordmark height={32} />
      </Pressable>
      <View style={styles.items} accessibilityRole="tablist">
        {ITEMS.map((item) => (
          <SidebarRow
            key={item.label}
            label={item.label}
            icon={item.icon}
            active={pathname === item.path}
            badge={item.path === '/inbox' ? unreadChats : 0}
            onPress={() => {
              if (item.guestMessage && !requireSignIn(item.guestMessage)) return;
              router.navigate(item.href);
            }}
          />
        ))}
      </View>
      <View style={styles.bottom}>{guest ? <GuestLogIn /> : <SignedInFooter pathname={pathname} />}</View>
    </View>
  );
}

function SignedInFooter({ pathname }: { pathname: string }) {
  const user = useCurrentUser();
  const notices = useNotices().length;
  return (
    <>
      <SidebarRow
        label="NOTIFICATIONS"
        icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
        active={pathname === '/notifications'}
        badge={notices}
        onPress={() => router.navigate('/notifications')}
      />
      <SidebarRow
        label={user.name.split(' ')[0].toUpperCase()}
        avatar={<Avatar name={user.name} uri={user.avatarUrl} size={26} />}
        active={pathname === '/profile'}
        onPress={() => router.navigate('/profile')}
        accessibilityLabel="Your profile"
      />
    </>
  );
}

function GuestLogIn() {
  return (
    <SidebarRow
      label="LOG IN"
      icon={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }}
      active={false}
      onPress={() => requireSignIn()}
    />
  );
}

type SidebarRowProps = {
  label: string;
  icon?: SymbolViewProps['name'];
  avatar?: React.ReactNode;
  active: boolean;
  badge?: number;
  onPress: () => void;
  accessibilityLabel?: string;
};

function SidebarRow({ label, icon, avatar, active, badge = 0, onPress, accessibilityLabel }: SidebarRowProps) {
  const theme = useTheme();
  const color = active ? theme.accent : theme.textSecondary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel ?? (badge > 0 ? `${label}, ${badge} new` : label)}
      style={(state) => {
        // `hovered` only exists on web.
        const hovered = (state as { hovered?: boolean }).hovered;
        return [
          styles.row,
          active
            ? { backgroundColor: theme.backgroundElement }
            : hovered
              ? { backgroundColor: theme.backgroundCard }
              : null,
          state.pressed && styles.pressed,
        ];
      }}>
      <View style={styles.icon}>
        {avatar ?? (icon ? <SymbolView name={icon} tintColor={color} size={24} /> : null)}
      </View>
      <ThemedText style={[styles.label, { color: active ? theme.accent : theme.text }]} numberOfLines={1}>
        {label}
      </ThemedText>
      {badge > 0 ? (
        <View style={[styles.badge, { backgroundColor: theme.accent }]}>
          <ThemedText style={[styles.badgeText, { color: theme.onAccent }]}>{badge > 99 ? '99+' : badge}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: SIDEBAR_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.four,
  },
  logo: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.five,
  },
  items: {
    gap: Spacing.one,
  },
  bottom: {
    marginTop: 'auto',
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    height: 48,
    paddingHorizontal: Spacing.three,
    borderRadius: 14,
  },
  pressed: {
    opacity: 0.7,
  },
  icon: {
    width: 26,
    alignItems: 'center',
  },
  label: {
    flex: 1,
    fontFamily: Fonts.bodySemiBold,
    fontSize: 14,
    letterSpacing: 0.4,
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 12,
    lineHeight: 16,
  },
});
