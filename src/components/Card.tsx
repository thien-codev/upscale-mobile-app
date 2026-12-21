import React from 'react';
import {StyleSheet, View, ViewProps} from 'react-native';
import {colors} from '@/theme';

export function Card({style, ...rest}: ViewProps) {
  return <View style={[styles.card, style]} {...rest} />;
}

const styles = StyleSheet.create({
  card: {borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 16, gap: 12},
});
