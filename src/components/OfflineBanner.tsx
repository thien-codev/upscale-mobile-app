import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useNetInfo} from '@react-native-community/netinfo';
import {colors} from '@/theme';
import {Text} from './Text';

export function OfflineBanner() {
  const {isConnected, isInternetReachable} = useNetInfo();
  if (isConnected !== false && isInternetReachable !== false) {
    return null;
  }
  return (
    <View style={styles.bar} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text variant="small" style={styles.text}>
        You're offline. Some actions are unavailable.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {backgroundColor: colors.ink, paddingVertical: 6, paddingHorizontal: 16},
  text: {color: colors.onPrimary, textAlign: 'center'},
});
