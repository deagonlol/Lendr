import {
  NotoSansTamil_400Regular,
  NotoSansTamil_500Medium,
  NotoSansTamil_600SemiBold,
} from '@expo-google-fonts/noto-sans-tamil';
import { Outfit_700Bold, useFonts } from '@expo-google-fonts/outfit';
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
import { getAuthReadySnapshot, restoreSession, subscribeToAuthReady } from '@/lib/data/auth';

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
  const signedIn = session !== null;
  const authReady = useSyncExternalStore(subscribeToAuthReady, getAuthReadySnapshot, getAuthReadySnapshot);
  const [fontsLoaded, fontError] = useFonts({
    Outfit_700Bold,
    NotoSansTamil_400Regular,
    NotoSansTamil_500Medium,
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
        <StatusBar style="dark" />
        {loader}
      </>
    );
  }

  return (
    <>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="light" />
        {signedIn ? <ReminderSync /> : null}
        {/* In a laptop browser, keep the app phone-sized instead of stretching across the window. */}
        <View style={styles.page}>
          <View style={[styles.frame, { borderColor: Colors.border }]}>
            <Stack
              screenOptions={{
                headerTitleStyle: { fontFamily: Fonts.heading },
                headerTintColor: Colors.text,
                headerStyle: { backgroundColor: Colors.background },
                contentStyle: { backgroundColor: Colors.background },
              }}>
              {/* Browsing works signed out. Actions on these screens ask guests to log in. */}
              <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
              <Stack.Screen name="search" options={{ title: 'Search' }} />
              <Stack.Screen name="listing/[id]" options={{ title: '' }} />
              <Stack.Screen name="user/[id]" options={{ title: '' }} />

              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="profile" options={{ title: 'Profile' }} />
                <Stack.Screen name="list" options={{ title: 'List an item' }} />
                <Stack.Screen name="chat/[id]" options={{ title: '' }} />
                <Stack.Screen name="request/[listingId]" options={{ title: 'Rent' }} />
                <Stack.Screen name="buy/[listingId]" options={{ title: 'Request to buy' }} />
                <Stack.Screen name="sale/[id]" options={{ title: '' }} />
                <Stack.Screen name="rental/[id]" options={{ title: '' }} />
                <Stack.Screen name="review/[rentalId]" options={{ title: 'Review', presentation: 'modal' }} />
                <Stack.Screen name="edit-profile" options={{ title: 'Edit profile', presentation: 'modal' }} />
                <Stack.Screen name="edit-listing/[listingId]" options={{ title: 'Edit listing' }} />
                <Stack.Screen name="report/[userId]" options={{ title: 'Report', presentation: 'modal' }} />
                <Stack.Screen name="admin/reports" options={{ title: 'Reports' }} />
                <Stack.Screen name="shelf/[id]" options={{ title: '' }} />
                <Stack.Screen name="strikes" options={{ title: 'Your strikes' }} />
                <Stack.Screen name="saved" options={{ title: 'All saved' }} />
                <Stack.Screen name="drafts" options={{ title: 'Drafts' }} />
                <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
                <Stack.Screen name="tour" options={{ headerShown: false, presentation: 'modal' }} />
                <Stack.Screen name="propose/[rentalId]" options={{ title: 'Change plans', presentation: 'modal' }} />
                <Stack.Screen name="shelf/name" options={{ title: 'New shelf', presentation: 'modal' }} />
                <Stack.Screen
                  name="add-to-shelf/[listingId]"
                  options={{ title: 'Add to shelf', presentation: 'modal' }}
                />
              </Stack.Protected>

              {/* Readable whether or not someone is signed in. */}
              <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
              {/* Temporary: compare loading animations. Remove before merging the design PR. */}
              <Stack.Screen name="loading-lab" options={{ headerShown: false }} />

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
