import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { Colors } from '@/constants/theme';
import { useIsWide } from '@/hooks/use-wide';

/** The scroll methods a ScrollView or a FlatList has. */
type Scrollable = {
  scrollTo?: (options: { x: number; animated?: boolean }) => void;
  scrollToOffset?: (options: { offset: number; animated?: boolean }) => void;
};

/**
 * ‹ › buttons for a sideways-scrolling row, for laptops: a mouse can't swipe sideways, and browsers
 * hide the scrollbar. Spread `props` on the horizontal ScrollView or FlatList and render `arrows`
 * next to it inside a container with `position: 'relative'`. Phones get nothing extra.
 */
export function useRailArrows() {
  const wide = useIsWide();
  const list = useRef<Scrollable | null>(null);
  const [offset, setOffset] = useState(0);
  const [viewWidth, setViewWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);

  function scrollBy(direction: 1 | -1) {
    const max = Math.max(0, contentWidth - viewWidth);
    const next = Math.min(max, Math.max(0, offset + direction * viewWidth * 0.8));
    const node = list.current;
    if (node?.scrollToOffset) node.scrollToOffset({ offset: next, animated: true });
    else node?.scrollTo?.({ x: next, animated: true });
  }

  const props = {
    // A callback ref, so it fits both a ScrollView and a FlatList.
    ref: (node: unknown) => {
      list.current = node as Scrollable | null;
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => setOffset(event.nativeEvent.contentOffset.x),
    scrollEventThrottle: 32,
    onLayout: (event: LayoutChangeEvent) => setViewWidth(event.nativeEvent.layout.width),
    onContentSizeChange: (width: number) => setContentWidth(width),
  };

  const arrows = wide ? (
    <>
      {offset > 4 ? <Arrow side="left" onPress={() => scrollBy(-1)} /> : null}
      {offset + viewWidth < contentWidth - 4 ? <Arrow side="right" onPress={() => scrollBy(1)} /> : null}
    </>
  ) : null;

  return { props, arrows };
}

function Arrow({ side, onPress }: { side: 'left' | 'right'; onPress: () => void }) {
  const left = side === 'left';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={left ? 'Scroll back' : 'Scroll for more'}
      style={(state) => [
        styles.arrow,
        left ? styles.left : styles.right,
        (state as { hovered?: boolean }).hovered && styles.hovered,
        state.pressed && styles.pressed,
      ]}>
      <SymbolView
        name={
          left
            ? { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }
            : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }
        }
        tintColor={Colors.text}
        size={24}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30, 30, 30, 0.92)',
    borderWidth: 1,
    borderColor: Colors.backgroundSelected,
    zIndex: 2,
  },
  left: {
    left: 4,
  },
  right: {
    right: 4,
  },
  hovered: {
    backgroundColor: Colors.backgroundSelected,
  },
  pressed: {
    opacity: 0.7,
  },
});
