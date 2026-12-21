import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {MIN_TOUCH, colors, fonts, radii} from '@/theme';

type Props<T extends string | number> = {
  options: {value: T; label: string; disabled?: boolean; locked?: boolean}[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
};

export function SegmentedControl<T extends string | number>({options, value, onChange, accessibilityLabel}: Props<T>) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map(o => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{selected, disabled: o.disabled}}
            accessibilityHint={o.locked ? 'Requires signing in' : undefined}
            disabled={o.disabled}
            onPress={() => onChange(o.value)}
            style={[styles.item, selected && styles.selected, o.disabled && styles.disabled]}>
            <Text style={[styles.label, selected && styles.labelSelected]}>{o.locked ? `${o.label} 🔒` : o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: radii.sm, overflow: 'hidden'},
  item: {flex: 1, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', paddingVertical: 12},
  selected: {backgroundColor: colors.primaryDark},
  disabled: {opacity: 0.45},
  label: {fontFamily: fonts.body, fontSize: 15, color: colors.ink},
  labelSelected: {color: colors.onPrimary},
});
