import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { Fonts } from '@/constants/theme';
import { useUnreadChatCount } from '@/hooks/use-conversations';
import { useTheme } from '@/hooks/use-theme';

/** Home, Closet, Lend, Inbox, Orders, with Lend in the middle (see the Wireframes Figma). */
export default function TabLayout() {
  const theme = useTheme();
  const unreadChats = useUnreadChatCount();

  return (
    <NativeTabs
      backgroundColor={theme.background}
      indicatorColor={theme.backgroundElement}
      tintColor={theme.accent}
      labelStyle={{
        default: { fontFamily: Fonts.bodySemiBold, color: theme.textSecondary },
        selected: { fontFamily: Fonts.bodySemiBold, color: theme.accent },
      }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>HOME</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="closet">
        <NativeTabs.Trigger.Label>CLOSET</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="hanger" md="checkroom" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="lend">
        <NativeTabs.Trigger.Label>LEND</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'plus.square', selected: 'plus.square.fill' }} md="add_box" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="inbox">
        <NativeTabs.Trigger.Label>INBOX</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'ellipsis.bubble', selected: 'ellipsis.bubble.fill' }} md="chat" />
        <NativeTabs.Trigger.Badge hidden={unreadChats === 0}>{String(unreadChats)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="orders">
        <NativeTabs.Trigger.Label>ORDERS</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'tshirt', selected: 'tshirt.fill' }} md="apparel" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
