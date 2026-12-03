import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { LoadingImage } from '@/components/loading-image';
import { Colors } from '@/constants/theme';

/** Same image and size as the native splash (app.json, expo-splash-screen), so the handoff is seamless. */
const LOGO_SIZE = 200;

/** Shorts dip, then zoom past the screen while the lime fades, then everything fades into the app. */
const DIP_MS = 180;
const ZOOM_MS = 450;
const FADE_MS = 150;

type LoadingScreenProps = {
  /** True once the app is ready: plays the zoom out, then calls onHidden. */
  done?: boolean;
  onHidden?: () => void;
  /** Called once it's on screen, to hide the native splash underneath. */
  onLayout?: () => void;
};

/**
 * The loading screen on every platform: the shorts logo on lime, matching the native splash. When
 * the app is ready, the shorts dip and zoom past the screen. They're nearly the app's black, so the
 * zoom lands on the app. On web it's in the exported HTML, so it shows before any JavaScript runs.
 * Uses only images (no fonts), since it's up while the fonts load.
 */
export function LoadingScreen({ done = false, onHidden, onLayout }: LoadingScreenProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const lime = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!done) return;
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished && onHidden) runOnJS(onHidden)();
    };
    if (reduceMotion) {
      opacity.set(withTiming(0, { duration: 250 }, finish));
      return;
    }
    scale.set(
      withSequence(
        withTiming(0.85, { duration: DIP_MS, easing: Easing.out(Easing.quad) }),
        withTiming(14, { duration: ZOOM_MS, easing: Easing.in(Easing.cubic) }),
      ),
    );
    lime.set(withDelay(DIP_MS + ZOOM_MS / 3, withTiming(0, { duration: (ZOOM_MS * 2) / 3 })));
    opacity.set(withDelay(DIP_MS + ZOOM_MS - 30, withTiming(0, { duration: FADE_MS }, finish)));
  }, [done, onHidden, reduceMotion, scale, lime, opacity]);

  const containerStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const limeStyle = useAnimatedStyle(() => ({ opacity: lime.value }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.container, containerStyle]}
      pointerEvents={done ? 'none' : 'auto'}
      onLayout={onLayout}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Lendr">
      <Animated.View style={[StyleSheet.absoluteFill, styles.lime, limeStyle]} />
      <Animated.View style={[styles.logo, logoStyle]}>
        <LoadingImage name="logo" style={styles.logo} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    zIndex: 100,
  },
  lime: {
    backgroundColor: Colors.accent,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
