import { Tabs } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";

import { Fonts } from "@/constants/theme";
import { useUnreadChatCount } from "@/hooks/use-conversations";
import { requireSignIn } from "@/hooks/use-session";
import { useTheme } from "@/hooks/use-theme";
import { useIsWide } from "@/hooks/use-wide";

/**
 * Web uses JS tabs, since native tabs are built for iOS and Android. Same tabs and order as the
 * native bar: Home, Closet, Lend, Inbox, Orders. On a laptop the bar is hidden: the sidebar
 * (components/wide-sidebar.tsx) takes its place on every screen.
 */
export default function TabLayout() {
  const theme = useTheme();
  const unreadChats = useUnreadChatCount();
  const wide = useIsWide();

  return (
    <Tabs
      tabBar={wide ? () => null : undefined}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.background,
          borderTopColor: theme.border,
        },
        tabBarLabelStyle: { fontFamily: Fonts.bodySemiBold, fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarLabel: "HOME",
          tabBarIcon: icon({ ios: "house", android: "home", web: "home" }),
        }}
      />
      <Tabs.Screen
        name="closet"
        listeners={{ tabPress: guestOnly("Log in to see your closet.") }}
        options={{
          title: "Closet",
          tabBarLabel: "CLOSET",
          tabBarIcon: icon({ ios: "hanger", android: "checkroom", web: "checkroom" }),
        }}
      />
      <Tabs.Screen
        name="lend"
        listeners={{ tabPress: guestOnly("Log in to lend your clothes.") }}
        options={{
          title: "Lend",
          tabBarLabel: "LEND",
          tabBarIcon: icon({ ios: "plus.square", android: "add_box", web: "add_box" }),
        }}
      />
      <Tabs.Screen
        name="inbox"
        listeners={{ tabPress: guestOnly("Log in to see your messages.") }}
        options={{
          title: "Inbox",
          tabBarLabel: "INBOX",
          tabBarBadge: unreadChats > 0 ? unreadChats : undefined,
          tabBarBadgeStyle: {
            backgroundColor: theme.accent,
            color: theme.onAccent,
          },
          tabBarIcon: icon({ ios: "ellipsis.bubble", android: "chat", web: "chat" }),
        }}
      />
      <Tabs.Screen
        name="orders"
        listeners={{ tabPress: guestOnly("Log in to see your orders.") }}
        options={{
          title: "Orders",
          tabBarLabel: "ORDERS",
          tabBarIcon: icon({ ios: "tshirt", android: "apparel", web: "apparel" }),
        }}
      />
    </Tabs>
  );
}

/** Tabs that need an account: guests get the log in pop-up and stay where they are. */
function guestOnly(message: string) {
  return (event: { preventDefault: () => void }) => {
    if (!requireSignIn(message)) event.preventDefault();
  };
}

/** The same outline icons the native tab bar uses. */
function icon(name: SymbolViewProps["name"]) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <SymbolView name={name} tintColor={color} size={size} />;
  }
  return TabIcon;
}
