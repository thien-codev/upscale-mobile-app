import React from 'react';
import {Linking, Platform, StyleSheet, View} from 'react-native';
import {Button, Screen, Text} from '@/components';

export default function UpdateRequiredScreen({storeUrl}: {storeUrl?: string | null}) {
  return (
    <Screen>
      <View style={styles.center}>
        <Text variant="h1" accessibilityRole="header">
          Update required
        </Text>
        <Text variant="body" muted style={styles.msg}>
          This version of the app is no longer supported. Update to keep upscaling.
        </Text>
        {storeUrl ? (
          <Button title={Platform.OS === 'ios' ? 'Open the App Store' : 'Open Google Play'} onPress={() => Linking.openURL(storeUrl)} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {flex: 1, justifyContent: 'center', gap: 16},
  msg: {marginBottom: 8},
});
