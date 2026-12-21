import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, fonts} from '@/theme';

/** Text tabs with a 2px indicator, as in the design. */
export function TabBar({state, descriptors, navigation}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, {paddingBottom: Math.max(insets.bottom, 8)}]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key].options.title ?? route.name;
        const onPress = () => {
          const e = navigation.emit({type: 'tabPress', target: route.key, canPreventDefault: true});
          if (!focused && !e.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{selected: focused}}
            accessibilityLabel={label}
            onPress={onPress}
            style={styles.item}>
            <View style={[styles.indicator, focused && styles.indicatorOn]} />
            <Text style={[styles.label, focused && styles.labelOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong, backgroundColor: colors.background},
  item: {flex: 1, minHeight: 56, alignItems: 'center', paddingTop: 10, gap: 4},
  indicator: {width: 20, height: 2, backgroundColor: 'transparent'},
  indicatorOn: {backgroundColor: colors.primary},
  label: {fontFamily: fonts.display, fontSize: 14, color: colors.inkSubtle},
  labelOn: {color: colors.ink},
});
