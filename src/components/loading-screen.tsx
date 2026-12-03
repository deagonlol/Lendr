import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { LoadingImage } from '@/components/loading-image';
import { Colors } from '@/constants/theme';

/** Same image and size as the native splash (app.json, expo-splash-screen), so the handoff is seamless. */
const LOGO_SIZE = 200;
const WORDMARK_HEIGHT = 34;
const WORDMARK_ASPECT = 2400 / 763;

type LoadingScreenProps = {
  /** True once the app is ready: fades out, then calls onHidden. */
  done?: boolean;
  onHidden?: () => void;
  /** Called once it's on screen, to hide the native splash underneath. */
  onLayout?: () => void;
};

/**
 * The loading screen on every platform: lime, with the shorts logo swaying like it's on a hanger
 * and the wordmark fading up under it. Its first frame matches the native splash, and on web it's
 * in the exported HTML, so it shows before any JavaScript runs. Uses only images (no fonts), since
 * it's up while the fonts load.
 */
export function LoadingScreen({ done = false, onHidden, onLayout }: LoadingScreenProps) {
  const reduceMotion = useReducedMotion();
  const sway = useSharedValue(0);
  const wordmark = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    wordmark.value = withDelay(150, withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) }));
    if (reduceMotion) return;
    const swing = { duration: 900, easing: Easing.inOut(Easing.sin) };
    sway.value = withDelay(
      300,
      withSequence(withTiming(-5, swing), withRepeat(withSequence(withTiming(5, swing), withTiming(-5, swing)), -1))
    );
  }, [reduceMotion, sway, wordmark]);

  useEffect(() => {
    if (!done) return;
    opacity.value = withTiming(0, { duration: 250 }, (finished) => {
      if (finished && onHidden) runOnJS(onHidden)();
    });
  }, [done, onHidden, opacity]);

  const containerStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sway.value}deg` }] }));
  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmark.value,
    transform: [{ translateY: (1 - wordmark.value) * 8 }],
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.container, containerStyle]}
      pointerEvents={done ? 'none' : 'auto'}
      onLayout={onLayout}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Lendr">
      <View style={styles.logoBox}>
        <Animated.View style={[styles.logo, logoStyle]}>
          <LoadingImage name="logo" style={styles.logoImage} />
        </Animated.View>
        <Animated.View style={[styles.wordmark, wordmarkStyle]}>
          <LoadingImage name="wordmark" style={styles.wordmarkImage} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
    zIndex: 100,
  },
  // The logo stays exactly centered, like the native splash; the wordmark hangs below it.
  logoBox: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    // Swing from the waistband, near the top of the shorts.
    transformOrigin: '50% 29%',
  },
  logoImage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  wordmark: {
    position: 'absolute',
    top: LOGO_SIZE * 0.78,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  wordmarkImage: {
    height: WORDMARK_HEIGHT,
    width: WORDMARK_HEIGHT * WORDMARK_ASPECT,
  },
});
