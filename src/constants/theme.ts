/**
 * Dark lime palette from the Wireframes file:
 * Lime #9BA215, Black Primary #0F0F0F, Grey Secondary #292929,
 * Light Grey #6F6F6F, White Secondary #D9D9D9.
 */
export const Colors = {
  text: '#D9D9D9',
  textSecondary: '#6F6F6F',
  background: '#0F0F0F',
  backgroundElement: '#292929',
  backgroundSelected: '#3A3A3A',
  /** Cards that sit on the black background: listing tiles, the request banner on Orders. Wireframes #1B1B1B. */
  backgroundCard: '#1B1B1B',
  border: '#292929',
  accent: '#9BA215',
  onAccent: '#0F0F0F',
  danger: '#E85D5D',
  /** Dims the page behind a dialog or menu. */
  scrim: 'rgba(0, 0, 0, 0.6)',
  /** Buttons and pills that sit on a photo: the page black, see-through. */
  photoOverlay: 'rgba(15, 15, 15, 0.6)',
  /** Icons and text on photoOverlay. */
  onPhoto: '#FFFFFF',
} as const;

export type ThemeColor = keyof typeof Colors;

/**
 * Font family names as loaded in the root layout. Custom fonts need one family per weight
 * (fontWeight doesn't pick a file on Android), so use these instead of fontWeight.
 * Poppins is the display face, the same family as the logo's lettering (assets/brand); Noto Sans
 * Tamil is the UI/body face.
 */
export const Fonts = {
  heading: 'Poppins_700Bold',
  body: 'NotoSansTamil_400Regular',
  bodySemiBold: 'NotoSansTamil_600SemiBold',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;
