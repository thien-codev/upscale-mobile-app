import React from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, ViewStyle} from 'react-native';
import {MIN_TOUCH, colors, radii, type} from '@/theme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'dark';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  testID?: string;
};

export function Button({title, onPress, variant = 'primary', disabled, loading, style, testID}: Props) {
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{disabled: !!inactive, busy: !!loading}}
      disabled={inactive}
      onPress={onPress}
      style={({pressed}) => [styles.base, styles[variant], inactive && styles.disabled, pressed && styles.pressed, style]}>
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' ? colors.ink : colors.onPrimary} />
      ) : (
        <Text style={[styles.text, variant === 'secondary' && styles.textSecondary]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {minHeight: MIN_TOUCH, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16},
  primary: {backgroundColor: colors.primaryDark}, // light text on #5980a6 is only 3.7:1; on this 5.8:1
  dark: {backgroundColor: colors.ink},
  secondary: {borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: 'transparent'},
  disabled: {opacity: 0.45},
  pressed: {opacity: 0.85},
  text: {...type.button, color: colors.onPrimary},
  textSecondary: {color: colors.ink},
});
