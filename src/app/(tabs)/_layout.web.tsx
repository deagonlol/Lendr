import { Tabs } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import {
  StyleSheet,
  View,
  useWindowDimensions,
  type ColorValue,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Fonts } from "@/constants/theme";
import { useUnreadChatCount } from "@/hooks/use-conversations";
import { TabBarSpaceContext } from "@/hooks/use-tab-bar-space";
import { requireSignIn } from "@/hooks/use-session";
import { useTheme } from "@/hooks/use-theme";
import { useIsWide } from "@/hooks/use-wide";

/**
 * Web uses JS tabs, since native tabs are built for iOS and Android. Same tabs and order as the
 * native bar: Home, Closet, Lend, Inbox, Orders. On a laptop the bar is hidden: the sidebar
 * (components/wide-sidebar.tsx) takes its place on every screen.
 *
 * On a phone the bar floats: a rounded, see-through pill above the bottom edge that the page scrolls
 * under (the blur is CSS in app/+html.tsx), like the iOS 26 tab bar the native app uses. Tab screens
 * pad their lists by TabBarSpaceContext so the last row clears it.
 */
const BAR_HEIGHT = 68;
const BAR_INSET = 12;
export default function TabLayout() {
  const theme = useTheme();
  const unreadChats = useUnreadChatCount();
  const wide = useIsWide();
  // Five labels stop fitting below about 300px (a phone at 200% zoom): show icons only.
  const compact = useWindowDimensions().width < 300;
  // Above the home bar when the phone has one (saved to the home screen), else a little off the edge.
  const insets = useSafeAreaInsets();
  const barBottom =
    insets.bottom > 0 ? Math.max(insets.bottom - 8, BAR_INSET) : BAR_INSET;
  const space = wide ? 0 : BAR_HEIGHT + barBottom + BAR_INSET;

  return (
    <TabBarSpaceContext.Provider value={space}>
      <Tabs
        tabBar={wide ? () => null : undefined}
        safeAreaInsets={{ bottom: 0 }}
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: !compact,
          tabBarActiveTintColor: theme.accent,
          tabBarInactiveTintColor: theme.textSecondary,
          tabBarActiveBackgroundColor: "rgba(255, 255, 255, 0.1)",
          tabBarStyle: [styles.bar, { bottom: barBottom }],
          tabBarItemStyle: styles.item,
          tabBarBackground: () => (
            <View nativeID="tab-glass" style={styles.glass} />
          ),
          tabBarLabelStyle: { fontFamily: Fonts.bodySemiBold, fontSize: 11 },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
            tabBarAccessibilityLabel: "Home",
            tabBarLabel: "Home",
            tabBarIcon: icon({ ios: "house", android: "home", web: "home" }),
          }}
        />
        <Tabs.Screen
          name="closet"
          listeners={{ tabPress: guestOnly("Log in to see your closet.") }}
          options={{
            title: "Closet",
            tabBarAccessibilityLabel: "Closet",
            tabBarLabel: "Closet",
            tabBarIcon: icon({
              ios: "hanger",
              android: "checkroom",
              web: "checkroom",
            }),
          }}
        />
        <Tabs.Screen
          name="lend"
          listeners={{ tabPress: guestOnly("Log in to lend your clothes.") }}
          options={{
            title: "Lend",
            tabBarAccessibilityLabel: "Lend",
            tabBarLabel: "Lend",
            tabBarIcon: icon({
              ios: "plus.square",
              android: "add_box",
              web: "add_box",
            }),
          }}
        />
        <Tabs.Screen
          name="inbox"
          listeners={{ tabPress: guestOnly("Log in to see your messages.") }}
          options={{
            title: "Inbox",
            tabBarAccessibilityLabel: "Inbox",
            tabBarLabel: "Inbox",
            tabBarBadge: unreadChats > 0 ? unreadChats : undefined,
            tabBarBadgeStyle: {
              backgroundColor: theme.accent,
              color: theme.onAccent,
            },
            tabBarIcon: icon({
              ios: "ellipsis.bubble",
              android: "chat",
              web: "chat",
            }),
          }}
        />
        <Tabs.Screen
          name="orders"
          listeners={{ tabPress: guestOnly("Log in to see your orders.") }}
          options={{
            title: "Orders",
            tabBarAccessibilityLabel: "Orders",
            tabBarLabel: "Orders",
            tabBarIcon: icon({
              ios: "tshirt",
              android: "apparel",
              web: "apparel",
            }),
          }}
        />
      </Tabs>
    </TabBarSpaceContext.Provider>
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

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    // The tab library pins the bar to left: 0 and right: 0, so margins set the gap from the edges.
    marginHorizontal: BAR_INSET,
    zIndex: 10,
    height: BAR_HEIGHT,
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 6,
    borderRadius: BAR_HEIGHT / 2,
    borderTopWidth: 0,
    backgroundColor: "transparent",
    overflow: "hidden",
    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.5)",
  },
  // Dark and see-through; the page shows blurred through it (backdrop-filter in app/+html.tsx).
  glass: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(36, 36, 36, 0.84)",
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  // The selected tab's soft pill (the tab paints the color; this rounds it).
  item: {
    marginVertical: 6,
    borderRadius: (BAR_HEIGHT - 12) / 2,
    overflow: "hidden",
  },
});
