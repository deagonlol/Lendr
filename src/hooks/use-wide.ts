import { Platform, useWindowDimensions } from 'react-native';

/**
 * Browser window sizes. The iPhone and Android apps are always `phone`.
 * - phone: under 600px. The phone layout, in a 480px column on web.
 * - medium: 600–899px (a tablet, a half-screen window). The phone layout, wider, with 3-column grids.
 * - wide: 900px and up (a laptop). The whole window, a sidebar instead of the tab bar, 4–5 column grids.
 */
export type LayoutSize = 'phone' | 'medium' | 'wide';

export const MEDIUM_MIN_WIDTH = 600;
export const WIDE_MIN_WIDTH = 900;
/** Big monitors get one more grid column. */
const EXTRA_WIDE_MIN_WIDTH = 1400;
/** Width of the phone layout's column on a medium window. */
export const MEDIUM_FRAME_WIDTH = 720;
/** Text-heavy screens (a chat, an order, a form) stay this wide on a laptop, so lines stay readable. */
export const READABLE_WIDTH = 720;
/** The laptop sidebar's width. */
export const SIDEBAR_WIDTH = 232;

export function useLayoutSize(): LayoutSize {
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'web') return 'phone';
  if (width >= WIDE_MIN_WIDTH) return 'wide';
  return width >= MEDIUM_MIN_WIDTH ? 'medium' : 'phone';
}

/** True in a laptop-sized browser window. */
export function useIsWide() {
  return useLayoutSize() === 'wide';
}

/** Columns for listing and shelf grids: 2 on a phone, 3 on a medium window, 4 on a laptop, 5 on a big monitor. */
export function useGridColumns() {
  const { width } = useWindowDimensions();
  const size = useLayoutSize();
  if (size === 'phone') return 2;
  if (size === 'medium') return 3;
  return width >= EXTRA_WIDE_MIN_WIDTH ? 5 : 4;
}

/**
 * Pads a grid's items with empty cells so the last row is full. Without this, a lone card in the
 * last row comes out wider than the rest (flex shares out the space the missing cards' gaps leave).
 */
export function padToColumns<T>(items: T[], columns: number): (T | null)[] {
  const extra = (columns - (items.length % columns)) % columns;
  return extra ? [...items, ...Array<null>(extra).fill(null)] : items;
}
