import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { LoadingImage } from '@/components/loading-image';
import { Colors } from '@/constants/theme';

/** Same image and size as the native splash (app.json, expo-splash-screen), so the handoff is seamless. */
const LOGO_SIZE = 200;

/**
 * How the loading screen moves. Try them all at /loading-lab.
 * - fade: still logo, quick fade into the app.
 * - pulse: logo breathes while loading, then fades.
 * - pop: logo springs in, then fades.
 * - zoom: logo dips, then zooms past the screen into the app.
 * - curtain: the lime screen slides up like a shade.
 * - drop: logo drops in and settles like it's hanging, then fades.
 */
export const LOADING_STYLES = ['fade', 'pulse', 'pop', 'zoom', 'curtain', 'drop'] as const;
export type LoadingStyle = (typeof LOADING_STYLES)[number];

type LoadingScreenProps = {
  variant?: LoadingStyle;
  /** True once the app is ready: plays the exit, then calls onHidden. */
  done?: boolean;
  onHidden?: () => void;
  /** Called once it's on screen, to hide the native splash underneath. */
  onLayout?: () => void;
};

/**
 * The loading screen on every platform: the shorts logo on lime, matching the native splash. On web
 * it's in the exported HTML, so it shows before any JavaScript runs. Uses only images (no fonts),
 * since it's up while the fonts load.
 */
export function LoadingScreen({ variant = 'zoom', done = false, onHidden, onLayout }: LoadingScreenProps) {
  const reduceMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const scale = useSharedValue(variant === 'pop' && !reduceMotion ? 0.6 : 1);
  const lift = useSharedValue(variant === 'drop' && !reduceMotion ? -height / 2 : 0);
  const logoOpacity = useSharedValue(variant === 'pop' && !reduceMotion ? 0 : 1);
  const lime = useSharedValue(1);
  const slide = useSharedValue(0);
  const opacity = useSharedValue(1);

  // While loading.
  useEffect(() => {
    if (reduceMotion) return;
    if (variant === 'pulse') {
      const breathe = { duration: 700, easing: Easing.inOut(Easing.sin) };
      scale.set(withRepeat(withSequence(withTiming(1.07, breathe), withTiming(1, breathe)), -1));
    } else if (variant === 'pop') {
      logoOpacity.set(withTiming(1, { duration: 150 }));
      scale.set(withSpring(1, { damping: 9, stiffness: 180 }));
    } else if (variant === 'drop') {
      lift.set(withSpring(0, { damping: 7, stiffness: 120 }));
    }
  }, [variant, reduceMotion, scale, logoOpacity, lift]);

  // Once ready.
  useEffect(() => {
    if (!done) return;
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished && onHidden) runOnJS(onHidden)();
    };
    if (reduceMotion || variant === 'fade' || variant === 'pulse' || variant === 'pop' || variant === 'drop') {
      opacity.set(withTiming(0, { duration: 250 }, finish));
    } else if (variant === 'zoom') {
      scale.set(
        withSequence(
          withTiming(0.85, { duration: 180, easing: Easing.out(Easing.quad) }),
          withTiming(14, { duration: 450, easing: Easing.in(Easing.cubic) }),
        ),
      );
      lime.set(withDelay(330, withTiming(0, { duration: 300 })));
      opacity.set(withDelay(600, withTiming(0, { duration: 150 }, finish)));
    } else if (variant === 'curtain') {
      slide.set(withTiming(-height, { duration: 500, easing: Easing.inOut(Easing.cubic) }, finish));
    }
  }, [done, onHidden, reduceMotion, variant, height, scale, lime, opacity, slide]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: slide.value }],
  }));
  const limeStyle = useAnimatedStyle(() => ({ opacity: lime.value }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ translateY: lift.value }, { scale: scale.value }],
  }));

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
