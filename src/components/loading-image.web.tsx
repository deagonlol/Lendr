import { StyleSheet, type ImageStyle, type StyleProp } from 'react-native';

/** Copies in public/, so the exported HTML has real <img> tags that show before JavaScript runs. */
const SOURCES = {
  logo: '/splash-logo.png',
  wordmark: '/wordmark-dark.png',
};

/** An image on the loading screen, as a plain <img> so it's visible on the very first paint. */
export function LoadingImage({ name, style }: { name: keyof typeof SOURCES; style: StyleProp<ImageStyle> }) {
  const { width, height } = StyleSheet.flatten(style) ?? {};
  return <img src={SOURCES[name]} alt="" width={Number(width)} height={Number(height)} style={{ display: 'block' }} />;
}
