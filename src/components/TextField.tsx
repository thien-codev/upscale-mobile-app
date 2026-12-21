import React from 'react';
import {StyleSheet, Text, TextInput, TextInputProps, View, type TextInputInstance} from 'react-native';
import {colors, fonts, radii, type} from '@/theme';

type Props = TextInputProps & {label: string; error?: string};

export const TextField = React.forwardRef<TextInputInstance, Props>(function TextFieldInner({label, error, style, ...rest}, ref) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.inkSubtle}
        style={[styles.input, !!error && styles.inputError, style]}
        {...rest}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  field: {gap: 6},
  label: {...type.body, fontFamily: fonts.bodySemi, color: colors.ink},
  input: {minHeight: 48, padding: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radii.sm, fontFamily: fonts.body, fontSize: 16, color: colors.ink},
  inputError: {borderColor: colors.danger},
  error: {...type.small, color: colors.danger},
});
