import {
  NotoSansTamil_400Regular,
  NotoSansTamil_600SemiBold,
} from '@expo-google-fonts/noto-sans-tamil';
import { Poppins_700Bold, useFonts } from '@expo-google-fonts/poppins';
import { DarkTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { LoadingScreen } from '@/components/loading-screen';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { Colors, Fonts } from '@/constants/theme';
import { useScheduleReminders } from '@/hooks/use-notices';
import { useSession } from '@/hooks/use-session';
import { WideScreen } from '@/components/wide-screen';
import { MEDIUM_FRAME_WIDTH, useLayoutSize } from '@/hooks/use-wide';
import { getAuthReadySnapshot, restoreSession, subscribeToAuthReady } from '@/lib/data/auth';

/**
 * Home sits under any screen opened straight from a link (a shared listing, a reload), so the
 * header has a back arrow instead of being a dead end.
 */
export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();
restoreSession();

const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.accent,
    background: Colors.background,
    card: Colors.background,
    text: Colors.text,
    border: Colors.border,
    notification: Colors.accent,
  },
};

export default function RootLayout() {
  const session = useSession();
  const size = useLayoutSize();
  const wide = size === 'wide';
  // Pop-ups: a sheet on a phone, a centered dialog over the dimmed screen on a laptop.
  const dialog = (title: string) =>
    wide
      ? ({ title, presentation: 'transparentModal', contentStyle: styles.transparent } as const)
      : ({ title, presentation: 'modal' } as const);
  const signedIn = session !== null;
  const authReady = useSyncExternalStore(subscribeToAuthReady, getAuthReadySnapshot, getAuthReadySnapshot);
  const [fontsLoaded, fontError] = useFonts({
    Poppins_700Bold,
    NotoSansTamil_400Regular,
    NotoSansTamil_600SemiBold,
  });

  const fontsReady = fontsLoaded || fontError !== null;

  const ready = fontsReady && authReady;
  // The loading screen stays over the app until it has faded out.
  const [loaderGone, setLoaderGone] = useState(false);
  const hideNativeSplash = useCallback(() => void SplashScreen.hideAsync(), []);
  const onLoaderHidden = useCallback(() => setLoaderGone(true), []);

  // Show the loading screen until we know whether someone is signed in. It looks like the native
  // splash, which hides as soon as it's up. If fonts fail to load, render anyway with the system
  // font rather than hang.
  const loader = loaderGone ? null : (
    <LoadingScreen done={ready} onHidden={onLoaderHidden} onLayout={hideNativeSplash} />
  );
  // The loader is the second child in both cases, so it stays mounted (and keeps animating) when the app appears.
  if (!ready) {
    return (
      <>
        <StatusBar style="light" />
        {loader}
      </>
    );
  }

  return (
    <>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="light" />
        {signedIn ? <ReminderSync /> : null}
        {/*
          Web: a phone-sized column in a narrow window, a wider one on a tablet, and the whole window
          on a laptop, where each screen gets its own layout (components/wide-screen.tsx).
        */}
        <View style={styles.page}>
          <View
            style={[
              styles.frame,
              size === 'medium' && styles.mediumFrame,
              wide && styles.wideFrame,
              { borderColor: Colors.border },
            ]}>
            <Stack
              screenOptions={{
                headerTitleStyle: { fontFamily: Fonts.heading },
                headerTintColor: Colors.text,
                headerStyle: { backgroundColor: Colors.background },
                contentStyle: styles.screen,
                // On a laptop, WideScreen draws the top bar, lined up with each screen's content.
                headerShown: !wide,
              }}
              screenLayout={
                wide
                  ? ({ route, options, navigation, children }) => (
                      <WideScreen
                        routeName={route.name}
                        title={typeof options.title === 'string' ? options.title : undefined}
                        headerRight={options.headerRight}
                        canGoBack={navigation.canGoBack()}
                        goBack={() => navigation.goBack()}>
                        {children}
                      </WideScreen>
                    )
                  : undefined
              }>
              {/* Browsing works signed out. Actions on these screens ask guests to log in. */}
              <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
              <Stack.Screen name="search" options={{ title: 'Search' }} />
              <Stack.Screen name="listing/[id]" options={{ title: '' }} />
              <Stack.Screen name="user/[id]" options={{ title: '' }} />

              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="profile" options={{ title: 'Profile' }} />
                <Stack.Screen name="about" options={{ title: 'About Lendr' }} />
                <Stack.Screen name="list" options={{ title: 'List an item' }} />
                <Stack.Screen name="chat/[id]" options={{ title: '' }} />
                <Stack.Screen name="request/[listingId]" options={{ title: 'Rent' }} />
                <Stack.Screen name="buy/[listingId]" options={{ title: 'Request to buy' }} />
                <Stack.Screen name="sale/[id]" options={{ title: '' }} />
                <Stack.Screen name="rental/[id]" options={{ title: '' }} />
                <Stack.Screen name="review/[rentalId]" options={dialog('Review')} />
                <Stack.Screen name="edit-profile" options={dialog('Edit profile')} />
                <Stack.Screen name="edit-listing/[listingId]" options={{ title: 'Edit listing' }} />
                <Stack.Screen name="report/[userId]" options={dialog('Report')} />
                <Stack.Screen name="admin/reports" options={{ title: 'Reports' }} />
                <Stack.Screen name="shelf/[id]" options={{ title: '' }} />
                <Stack.Screen name="strikes" options={{ title: 'Your strikes' }} />
                <Stack.Screen name="saved" options={{ title: 'All saved' }} />
                <Stack.Screen name="drafts" options={{ title: 'Drafts' }} />
                <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
                <Stack.Screen name="payments" options={{ title: 'Payments' }} />
                <Stack.Screen name="tour" options={{ headerShown: false, presentation: 'modal' }} />
                <Stack.Screen name="propose/[rentalId]" options={dialog('Change plans')} />
                <Stack.Screen name="shelf/name" options={dialog('New shelf')} />
                <Stack.Screen name="add-to-shelf/[listingId]" options={dialog('Add to shelf')} />
              </Stack.Protected>

              {/* Readable whether or not someone is signed in. */}
              <Stack.Screen name="legal/[doc]" options={{ title: '' }} />

              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="sign-in" options={{ headerShown: false, title: 'Log in' }} />
                <Stack.Screen name="sign-up" options={{ title: 'Sign up' }} />
                <Stack.Screen name="forgot-password" options={{ title: 'Reset password' }} />
                <Stack.Screen name="confirm-email" options={{ title: 'Confirm email' }} />
              </Stack.Protected>
            </Stack>
            <SignInPrompt />
          </View>
        </View>
      </ThemeProvider>
      {loader}
    </>
  );
}

/** Schedules phone alerts once someone is signed in. Renders nothing. */
function ReminderSync() {
  useScheduleReminders();
  return null;
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  screen: {
    backgroundColor: Colors.background,
  },
  transparent: {
    backgroundColor: 'transparent',
  },
  // A tablet or half-screen window: the phone layout, wider.
  mediumFrame: {
    maxWidth: MEDIUM_FRAME_WIDTH,
  },
  // A laptop browser: the whole window, like a normal web app.
  wideFrame: {
    maxWidth: '100%',
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  frame: Platform.select({
    web: {
      flex: 1,
      width: '100%',
      maxWidth: 480,
      alignSelf: 'center',
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderRightWidth: StyleSheet.hairlineWidth,
    },
    default: { flex: 1 },
  }),
});
