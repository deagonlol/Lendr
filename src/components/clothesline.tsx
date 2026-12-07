import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { LoadingImage, type LoadingImageName } from '@/components/loading-image';
import { Colors } from '@/constants/theme';

/*
 * The clothesline from the pitch deck (bar2_4.png, 3840px wide), shown at SCALE. Measured there:
 * line center y 126.5 (6px thick), clips 20×48 from y 104 to 151, every garment's top at y 149 (the
 * dress's straps at 142), each garment centered under its clip.
 */
const SCALE = 0.6;
const LINE_HEIGHT = 6 * SCALE;
const CLIP = { width: 20 * SCALE, height: 48 * SCALE, top: (104 - 126.5) * SCALE };
/** Space between garments along the line. The deck spreads five across a slide; a phone shows about three. */
const SPACING = 150;

const GARMENTS = {
  shirt: { width: 106, height: 127, top: 149, image: 'shirt-grey' },
  dress: { width: 106, height: 139, top: 142, image: 'dress-grey' },
  tee: { width: 152, height: 127, top: 149, image: 'tee-grey' },
  // Lendr's own pants (the logo), as wide as the deck's shorts. Square, so a little shorter than the rest.
  shorts: { width: 116, height: 116, top: 149, image: 'shorts-lime' },
  hoodie: { width: 134, height: 127, top: 149, image: 'hoodie-grey' },
} as const satisfies Record<string, { width: number; height: number; top: number; image: LoadingImageName }>;
type Garment = keyof typeof GARMENTS;

/** The deck's order. Repeats along the line; the lime shorts are every fifth piece. */
const ORDER: Garment[] = ['shirt', 'dress', 'tee', 'shorts', 'hoodie'];
const SHORTS_INDEX = ORDER.indexOf('shorts');
const CYCLE = ORDER.length * SPACING;

/** The line sits so the shorts end up centered on screen. */
/** Gap between each clip and the clothes under it, like the deck slides. */
const DROP = 6;

const LINE_ABOVE_CENTER = Math.round((149 - 126.5) * SCALE + (116 * SCALE) / 2 + DROP);

/** One trip across: slide a full lap of the line, land on the next lime shorts, swing to a stop, pause. */
const MOVE_MS = 1300;
const SETTLE_MS = 600;
const PAUSE_MS = 500;
const FIRST_DELAY_MS = 400;

// For useSyncExternalStore: false while hydrating the exported HTML (and in the build), true after.
const noSubscribe = () => () => {};
const isClient = () => true;
const isBuild = () => false;

/**
 * The loading clothesline, styled like the pitch deck: grey clothes with light clips on a grey line,
 * and Lendr's lime shorts. It slides across and lands on the shorts, over and over. Starts with the
 * shorts centered; the line and the rest fade in.
 */
export function Clothesline() {
  const reduceMotion = useReducedMotion();
  const windowWidth = useWindowDimensions().width;
  // On the web this is in the exported HTML, built with no window and no motion setting. The first
  // render matches that build exactly, or React throws the page away (hydration error #418); right
  // after mount it fills the real screen. The added pieces start see-through and fade in with `rest`.
  const hydrated = useSyncExternalStore(noSubscribe, isClient, isBuild);
  const width = hydrated ? windowWidth : 0;
  const travel = useSharedValue(0);
  const settle = useSharedValue(0);
  const rest = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      rest.set(1);
      return;
    }
    rest.set(withTiming(1, { duration: 300 }));
    const hold = (ms: number) => withTiming(0, { duration: ms });
    // 0 → 1 slides one full lap; back at 0 it looks identical, so the reset is invisible.
    travel.set(
      withDelay(
        FIRST_DELAY_MS,
        withRepeat(
          withSequence(
            withTiming(1, { duration: MOVE_MS, easing: Easing.inOut(Easing.cubic) }),
            withTiming(0, { duration: 0 }),
            withTiming(0, { duration: SETTLE_MS + PAUSE_MS }),
          ),
          -1,
        ),
      ),
    );
    // After each landing the clothes keep swinging a little, then settle. Same cycle length as travel.
    settle.set(
      withDelay(
        FIRST_DELAY_MS,
        withRepeat(
          withSequence(
            hold(MOVE_MS),
            withTiming(5, { duration: 150, easing: Easing.out(Easing.quad) }),
            withTiming(-2.5, { duration: 200, easing: Easing.inOut(Easing.quad) }),
            withTiming(0, { duration: SETTLE_MS - 350, easing: Easing.out(Easing.quad) }),
            hold(PAUSE_MS),
          ),
          -1,
        ),
      ),
    );
  }, [reduceMotion, travel, settle, rest]);

  // Enough pieces to cover the screen through a whole lap: from a screen-width left of the centered
  // shorts to a lap plus a screen-width to the right.
  const reach = Math.ceil((width / 2 + 100) / SPACING);
  const slots: number[] = [];
  for (let slot = -reach; slot <= ORDER.length + reach; slot++) slots.push(slot);

  const lineStyle = useAnimatedStyle(() => ({ opacity: rest.value }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[styles.line, lineStyle]} />
      {slots.map((slot) => (
        <HangingGarment key={slot} slot={slot} travel={travel} settle={settle} rest={rest} />
      ))}
    </View>
  );
}

type HangingGarmentProps = {
  /** Position along the line, in garments; 0 is the shorts that start centered. */
  slot: number;
  travel: SharedValue<number>;
  settle: SharedValue<number>;
  rest: SharedValue<number>;
};

/** One piece on the line with its clip. Swings from the clip while the line moves. */
function HangingGarment({ slot, travel, settle, rest }: HangingGarmentProps) {
  const garment = ORDER[(((slot + SHORTS_INDEX) % ORDER.length) + ORDER.length) % ORDER.length];
  const { width, height, top, image } = GARMENTS[garment];
  const centered = slot === 0;
  const w = width * SCALE;

  const style = useAnimatedStyle(() => {
    // Leans back while the line moves and straightens as it slows; then the settle swing.
    const lean = -8 * Math.sin(travel.value * Math.PI);
    return {
      opacity: centered ? 1 : rest.value,
      transform: [{ translateX: slot * SPACING - travel.value * CYCLE }, { rotate: `${lean + settle.value}deg` }],
    };
  });

  return (
    <Animated.View style={[styles.hanging, { width: w, marginLeft: -w / 2 }, style]}>
      {/* The offset goes on a wrapper: the web image only takes a width and height. */}
      <View style={{ marginTop: (top - 104) * SCALE + DROP }}>
        <LoadingImage name={image} style={{ width: w, height: height * SCALE }} />
      </View>
      <View style={styles.clip} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    marginTop: -LINE_ABOVE_CENTER - LINE_HEIGHT / 2,
    height: LINE_HEIGHT,
    backgroundColor: Colors.textSecondary,
  },
  // A garment hanging from its clip: the view's top is the clip's top, and it swings from there.
  hanging: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginTop: -LINE_ABOVE_CENTER + CLIP.top,
    alignItems: 'center',
    transformOrigin: 'top',
  },
  // Drawn over the garment, like the deck (it overlaps the top edge a little).
  clip: {
    position: 'absolute',
    top: 0,
    left: '50%',
    marginLeft: -CLIP.width / 2,
    width: CLIP.width,
    height: CLIP.height,
    backgroundColor: Colors.text,
  },
});
