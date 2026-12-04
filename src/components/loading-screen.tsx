import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Clothesline } from '@/components/clothesline';
import { Colors } from '@/constants/theme';

type LoadingScreenProps = {
  /** True once the app is ready: fades out, then calls onHidden. */
  done?: boolean;
  onHidden?: () => void;
  /** Called once it's on screen, to hide the native splash underneath. */
  onLayout?: () => void;
};

/**
 * The loading screen on every platform: the pitch deck's clothesline on black, sliding across and
 * landing on the lime Lendr pants until the app is ready, then a quick fade. Its first frame is the
 * pants alone, like the native splash (app.json). On web it's in the exported HTML, so it shows
 * before any JavaScript runs. Uses only images and plain views (no fonts), since it's up while the
 * fonts load.
 */
export function LoadingScreen({ done = false, onHidden, onLayout }: LoadingScreenProps) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!done) return;
    opacity.set(
      withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (finished && onHidden) runOnJS(onHidden)();
      }),
    );
  }, [done, onHidden, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.container, style]}
      pointerEvents={done ? 'none' : 'auto'}
      onLayout={onLayout}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Lendr">
      <Clothesline />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.background,
    zIndex: 100,
  },
});
