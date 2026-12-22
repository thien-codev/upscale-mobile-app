import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useNetInfo} from '@react-native-community/netinfo';
import {useQueryClient} from '@tanstack/react-query';
import {strings} from '@/i18n/errors';
import {reportServerStatus, useServerStatus} from '@/state/serverStatus';
import {colors} from '@/theme';
import {Text} from './Text';

/** Top-of-screen notice: no connection, or the server is down (5xx / maintenance) with a Retry. */
export function OfflineBanner() {
  const {isConnected, isInternetReachable} = useNetInfo();
  const down = useServerStatus(s => s.down);
  const status = useServerStatus(s => s.status);
  const qc = useQueryClient();
  const offline = isConnected === false || isInternetReachable === false;
  if (!offline && !down) {
    return null;
  }
  return (
    <View style={styles.bar} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text variant="small" style={styles.text}>
        {offline ? "You're offline. Some actions are unavailable." : status === 503 ? strings.maintenance : strings.server}
      </Text>
      {!offline ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry"
          style={styles.retry}
          onPress={() => {
            reportServerStatus(false);
            qc.invalidateQueries();
          }}>
          <Text variant="small" style={styles.retryText}>
            Retry
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {backgroundColor: colors.ink, paddingVertical: 6, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12},
  text: {color: colors.onPrimary, textAlign: 'center', flexShrink: 1},
  retry: {minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center'},
  retryText: {color: colors.onPrimary, textDecorationLine: 'underline'},
});
