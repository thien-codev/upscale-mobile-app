import React from 'react';
import {Text as RNText, TextProps} from 'react-native';
import {colors, type} from '@/theme';

type Variant = keyof typeof type;

export function Text({variant = 'body', muted, style, ...rest}: TextProps & {variant?: Variant; muted?: boolean}) {
  return <RNText maxFontSizeMultiplier={2} style={[type[variant], {color: muted ? colors.inkMuted : colors.ink}, style]} {...rest} />;
}
