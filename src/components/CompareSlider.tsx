import React from 'react';
import {Image, LayoutChangeEvent, StyleSheet, View} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {clamp, useAnimatedStyle, useSharedValue} from 'react-native-reanimated';
import {colors} from '@/theme';
import {Text} from './Text';

type Props = {originalUri?: string; enhancedUri: string; aspectRatio?: number; onEnhancedError?: () => void};

/**
 * Before/after slider. Gesture and clipping run on the UI thread (Reanimated worklets), so dragging
 * stays at display rate. The enhanced image is clipped by a masking view of animated width.
 */
export function CompareSlider({originalUri, enhancedUri, aspectRatio = 3 / 4, onEnhancedError}: Props) {
  const width = useSharedValue(0);
  const x = useSharedValue(0); // divider position in px
  const start = useSharedValue(0);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (width.value === 0) {
      x.value = w / 2;
    }
    width.value = w;
  };

  const pan = Gesture.Pan()
    .onBegin(() => {
      start.value = x.value;
    })
    .onUpdate(e => {
      x.value = clamp(start.value + e.translationX, 0, width.value);
    });

  const enhancedMask = useAnimatedStyle(() => ({left: x.value, right: 0}));
  const enhancedInner = useAnimatedStyle(() => ({left: -x.value, width: width.value}));
  const handle = useAnimatedStyle(() => ({transform: [{translateX: x.value - 17}]}));

  if (!originalUri) {
    return <Image source={{uri: enhancedUri}} style={[styles.box, {aspectRatio}]} resizeMode="contain" accessibilityLabel="Enhanced result" onError={onEnhancedError} />;
  }

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.box, {aspectRatio}]}
        onLayout={onLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Before and after comparison"
        accessibilityHint="Drag to compare the original and the enhanced result">
        <Image source={{uri: originalUri}} style={StyleSheet.absoluteFill} resizeMode="contain" />
        <Animated.View style={[styles.mask, enhancedMask]}>
          <Animated.View style={[styles.inner, enhancedInner]}>
            <Image source={{uri: enhancedUri}} style={StyleSheet.absoluteFill} resizeMode="contain" onError={onEnhancedError} />
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.handleWrap, handle]} pointerEvents="none">
          <View style={styles.line} />
          <View style={styles.knob}>
            <Text style={styles.knobText}>⇄</Text>
          </View>
        </Animated.View>
        <Text variant="small" style={[styles.tag, styles.tagLeft]}>
          Original
        </Text>
        <Text variant="small" style={[styles.tag, styles.tagRight]}>
          Enhanced
        </Text>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  box: {width: '100%', backgroundColor: '#1d2d3d', overflow: 'hidden'},
  mask: {position: 'absolute', top: 0, bottom: 0, overflow: 'hidden'},
  inner: {position: 'absolute', top: 0, bottom: 0},
  handleWrap: {position: 'absolute', top: 0, bottom: 0, width: 34, alignItems: 'center'},
  line: {position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.background},
  knob: {position: 'absolute', top: '50%', marginTop: -17, width: 34, height: 34, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center'},
  knobText: {fontWeight: '600'},
  tag: {position: 'absolute', top: 10, backgroundColor: 'rgba(29,31,32,0.7)', color: colors.onPrimary, paddingHorizontal: 7, paddingVertical: 3, textTransform: 'uppercase'},
  tagLeft: {left: 10},
  tagRight: {right: 10, backgroundColor: colors.primaryDark},
});
