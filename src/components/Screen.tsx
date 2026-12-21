import React from 'react';
import {KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, ViewStyle} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {colors} from '@/theme';

type Props = {children: React.ReactNode; scroll?: boolean; style?: ViewStyle; edges?: ('top' | 'bottom')[]};

export function Screen({children, scroll, style, edges = ['top']}: Props) {
  const content = scroll ? (
    <ScrollView contentContainerStyle={[styles.pad, style]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.pad, styles.flex, style]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.root} edges={edges}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.background},
  flex: {flex: 1},
  pad: {padding: 20, gap: 16},
});
