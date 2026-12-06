import { Image } from 'expo-image';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  PanResponder,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** A square in the photo's own pixels, ready for expo-image-manipulator's crop. */
export type PhotoCrop = {
  originX: number;
  originY: number;
  width: number;
  height: number;
};

type PhotoCropperProps = {
  uri: string;
  /** The photo's size in pixels. */
  width: number;
  height: number;
  onDone: (crop: PhotoCrop) => void;
  onCancel: () => void;
};

/** The smallest crop square on screen, so the corner handle stays easy to grab. */
const MIN_SIZE = 80;
const HANDLE = 28;
/** Room left for the title, hint and buttons when fitting the photo on screen. */
const CHROME_HEIGHT = 240;

type Box = { x: number; y: number; size: number };
type Area = { width: number; height: number };

/** The square moved by (dx, dy), kept inside the photo. */
function moveBox(from: Box, dx: number, dy: number, area: Area): Box {
  return {
    size: from.size,
    x: Math.min(Math.max(from.x + dx, 0), area.width - from.size),
    y: Math.min(Math.max(from.y + dy, 0), area.height - from.size),
  };
}

/** The square grown or shrunk from its top-left corner, kept square and inside the photo. */
function resizeBox(from: Box, delta: number, area: Area): Box {
  const room = Math.min(area.width - from.x, area.height - from.y);
  const smallest = Math.min(MIN_SIZE, room);
  return {
    ...from,
    size: Math.min(Math.max(from.size + delta, smallest), room),
  };
}

/**
 * Pick the part of a photo to search with: a square you drag to move and resize from its corner.
 * It starts as the biggest square that fits, so "Search" right away works like before. Photo
 * search looks at a square anyway, so the square shows exactly what it will see.
 * Used on the web, where the photo picker has no crop step; phones use the system's own.
 */
export function PhotoCropper({ uri, width, height, onDone, onCancel }: PhotoCropperProps) {
  const theme = useTheme();
  const window = useWindowDimensions();
  const [available, setAvailable] = useState(0);

  // The photo, scaled to fit the space on screen.
  const maxWidth = available || Math.min(window.width - Spacing.three * 2, 600);
  const maxHeight = Math.max(window.height - CHROME_HEIGHT, 200);
  const scale = Math.min(maxWidth / width, maxHeight / height);
  const shown = { width: width * scale, height: height * scale };

  const fullSquare = (): Box => {
    const size = Math.min(shown.width, shown.height);
    return { x: (shown.width - size) / 2, y: (shown.height - size) / 2, size };
  };
  const [box, setBox] = useState<Box | null>(null);
  const current = box ?? fullSquare();

  // Read through refs so the gesture handlers, made once, see the latest sizes.
  const live = useRef({ current, shown });
  useLayoutEffect(() => {
    live.current = { current, shown };
  });
  const start = useRef<Box>(current);

  const handlers = useMemo(() => {
    // Distances are measured from where the finger first landed, not from gesture.dx, which some
    // browsers report from the previous move.
    const touchStart = { x: 0, y: 0 };
    const grab = (event: GestureResponderEvent) => {
      start.current = live.current.current;
      touchStart.x = event.nativeEvent.pageX;
      touchStart.y = event.nativeEvent.pageY;
    };
    const moved = (event: GestureResponderEvent) => ({
      dx: event.nativeEvent.pageX - touchStart.x,
      dy: event.nativeEvent.pageY - touchStart.y,
    });
    const base = {
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: grab,
    };
    // The handlers only read refs when a touch happens, never while rendering.
    return {
      // eslint-disable-next-line react-hooks/refs
      move: PanResponder.create({
        ...base,
        onPanResponderMove: (event) => {
          const { dx, dy } = moved(event);
          setBox(moveBox(start.current, dx, dy, live.current.shown));
        },
      }),
      // eslint-disable-next-line react-hooks/refs
      resize: PanResponder.create({
        ...base,
        onStartShouldSetPanResponderCapture: () => true,
        onPanResponderMove: (event) => {
          const { dx, dy } = moved(event);
          setBox(resizeBox(start.current, Math.max(dx, dy), live.current.shown));
        },
      }),
    };
  }, []);

  const finish = () => {
    const toPixels = (value: number) => Math.round(value / scale);
    const side = Math.min(toPixels(current.size), width, height);
    onDone({
      originX: Math.min(toPixels(current.x), width - side),
      originY: Math.min(toPixels(current.y), height - side),
      width: side,
      height: side,
    });
  };

  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (Math.abs(next - available) > 1) {
      setAvailable(next);
      setBox(null); // refit the square to the new size
    }
  };

  const shade = Colors.photoOverlay;
  return (
    <Modal visible animationType="fade" onRequestClose={onCancel}>
      <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
        <View style={styles.text}>
          <ThemedText type="subtitle" accessibilityRole="header">
            Crop your photo
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Drag the square onto the piece you want. Drag its corner to resize.
          </ThemedText>
        </View>

        <View style={styles.stage} onLayout={onLayout}>
          <View style={shown}>
            <Image source={{ uri }} style={shown} contentFit="fill" accessibilityLabel="" />
            {/* Dim everything outside the square. */}
            <View
              pointerEvents="none"
              style={[
                styles.shade,
                {
                  backgroundColor: shade,
                  left: 0,
                  top: 0,
                  right: 0,
                  height: current.y,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.shade,
                {
                  backgroundColor: shade,
                  left: 0,
                  right: 0,
                  top: current.y + current.size,
                  bottom: 0,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.shade,
                {
                  backgroundColor: shade,
                  left: 0,
                  width: current.x,
                  top: current.y,
                  height: current.size,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.shade,
                {
                  backgroundColor: shade,
                  left: current.x + current.size,
                  right: 0,
                  top: current.y,
                  height: current.size,
                },
              ]}
            />
            <View
              {...handlers.move.panHandlers}
              style={[
                styles.box,
                {
                  left: current.x,
                  top: current.y,
                  width: current.size,
                  height: current.size,
                  borderColor: theme.accent,
                },
              ]}>
              <View
                {...handlers.resize.panHandlers}
                accessibilityLabel="Resize"
                style={[styles.handle, { backgroundColor: theme.accent }]}
              />
            </View>
          </View>
        </View>

        <View style={styles.actions}>
          <View style={styles.action}>
            <Button title="Cancel" variant="secondary" onPress={onCancel} />
          </View>
          <View style={styles.action}>
            <Button title="Search" onPress={finish} />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  text: {
    gap: Spacing.one,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shade: {
    position: 'absolute',
  },
  box: {
    position: 'absolute',
    borderWidth: 2,
    // Dragging the square shouldn't select text or scroll the page on the web.
    userSelect: 'none',
    touchAction: 'none',
    cursor: 'move',
  },
  handle: {
    position: 'absolute',
    right: -HANDLE / 2,
    bottom: -HANDLE / 2,
    width: HANDLE,
    height: HANDLE,
    borderRadius: HANDLE / 2,
    touchAction: 'none',
    cursor: 'nwse-resize',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  action: {
    flex: 1,
  },
});
