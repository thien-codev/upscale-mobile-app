// Tokens taken from the design artboards (Upscaler Mobile).
export const colors = {
  primary: '#5980a6',
  primaryDark: '#416180',
  ink: '#1d1f20',
  inkMuted: 'rgba(29,31,32,0.72)',
  inkSubtle: '#5f6264', // >= 4.5:1 on #f2f2f3 (design uses 60% ink, which is lighter)
  background: '#f2f2f3',
  surface: '#ffffff',
  border: 'rgba(29,31,32,0.16)',
  borderStrong: 'rgba(29,31,32,0.35)',
  track: '#e9e9ea',
  onPrimary: '#f2f2f3',
  danger: '#b00020',
} as const;

export const fonts = {
  body: 'Barlow_400Regular',
  bodyMedium: 'Barlow_500Medium',
  bodySemi: 'Barlow_600SemiBold',
  display: 'BarlowCondensed_600SemiBold',
  displayRegular: 'BarlowCondensed_400Regular',
} as const;

export const spacing = {xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32} as const;
export const radii = {sm: 4} as const;
export const MIN_TOUCH = 48;

export const type = {
  h1: {fontFamily: fonts.display, fontSize: 30, lineHeight: 33},
  hero: {fontFamily: fonts.display, fontSize: 36, lineHeight: 38},
  title: {fontFamily: fonts.display, fontSize: 22, lineHeight: 26},
  eyebrow: {fontFamily: fonts.display, fontSize: 14, letterSpacing: 0.84, textTransform: 'uppercase' as const},
  body: {fontFamily: fonts.body, fontSize: 15, lineHeight: 22},
  strong: {fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 22},
  small: {fontFamily: fonts.body, fontSize: 13, lineHeight: 18},
  mono: {fontFamily: 'Menlo', fontSize: 12},
  button: {fontFamily: fonts.display, fontSize: 18},
} as const;
