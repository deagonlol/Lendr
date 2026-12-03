import { Image, type ImageStyle, type StyleProp } from 'react-native';

const SOURCES = {
  logo: require('@/assets/images/splash-icon.png'),
  wordmark: require('@/assets/images/wordmark-dark.png'),
};

/** An image on the loading screen. Web uses a plain <img> instead (loading-image.web.tsx). */
export function LoadingImage({ name, style }: { name: keyof typeof SOURCES; style: StyleProp<ImageStyle> }) {
  return <Image source={SOURCES[name]} style={style} resizeMode="contain" />;
}
