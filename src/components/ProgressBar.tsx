import React, {useEffect} from 'react';
import {StyleSheet, View} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {colors} from '@/theme';

/** Determinate when `progress` (0-100) is given, otherwise an indeterminate sliding bar. UI-thread animation. */
export function ProgressBar({progress, height = 6}: {progress?: number; height?: number}) {
  const slide = useSharedValue(0);
  const reduce = useReducedMotion();
  const indeterminate = progress === undefined;

  useEffect(() => {
    if (indeterminate && !reduce) {
      slide.value = 0;
      slide.value = withRepeat(withTiming(1, {duration: 1600}), -1, false);
    }
    return () => cancelAnimation(slide);
  }, [indeterminate, reduce, slide]);

  const animated = useAnimatedStyle(() => ({transform: [{translateX: `${-100 + slide.value * 450}%`}]}));

  return (
    <View
      style={[styles.track, {height}]}
      accessibilityRole="progressbar"
      accessibilityValue={indeterminate ? undefined : {min: 0, max: 100, now: Math.round(progress)}}>
      {indeterminate ? (
        <Animated.View style={[styles.bar, styles.indeterminate, reduce ? {transform: [{translateX: '0%'}]} : animated]} />
      ) : (
        <View style={[styles.bar, {width: `${Math.max(0, Math.min(100, progress))}%`}]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {backgroundColor: colors.track, overflow: 'hidden'},
  indeterminate: {width: '30%'},
  bar: {position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: colors.primary},
});
