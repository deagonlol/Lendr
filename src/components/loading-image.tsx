import { Image, type ImageStyle, type StyleProp } from 'react-native';

const SOURCES = {
  'shorts-lime': require('@/assets/images/loader/shorts-lime.png'),
  'shirt-grey': require('@/assets/images/loader/shirt-grey.png'),
  'dress-grey': require('@/assets/images/loader/dress-grey.png'),
  'tee-grey': require('@/assets/images/loader/tee-grey.png'),
  'hoodie-grey': require('@/assets/images/loader/hoodie-grey.png'),
};

export type LoadingImageName = keyof typeof SOURCES;

/** An image on the loading screen. Web uses a plain <img> instead (loading-image.web.tsx). */
export function LoadingImage({ name, style }: { name: LoadingImageName; style: StyleProp<ImageStyle> }) {
  return <Image source={SOURCES[name]} style={style} resizeMode="contain" />;
}
