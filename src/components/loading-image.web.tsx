import { StyleSheet, type ImageStyle, type StyleProp } from 'react-native';

import type { LoadingImageName } from './loading-image';

/** Copies in public/, so the exported HTML has real <img> tags that show before JavaScript runs. */
function source(name: LoadingImageName) {
  return `/loader/${name}.png`;
}

/** An image on the loading screen, as a plain <img> so it's visible on the very first paint. */
export function LoadingImage({ name, style }: { name: LoadingImageName; style: StyleProp<ImageStyle> }) {
  const { width, height } = StyleSheet.flatten(style) ?? {};
  return <img src={source(name)} alt="" width={Number(width)} height={Number(height)} style={{ display: 'block' }} />;
}
