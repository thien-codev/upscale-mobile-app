import React, {useEffect} from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {NavigationContainer} from '@react-navigation/native';
import {AppState, Platform} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {QueryClient, QueryClientProvider, focusManager, onlineManager} from '@tanstack/react-query';
import {OfflineBanner} from '@/components';
import {loadApiBaseUrlOverride} from '@/config/env';
import {RootNavigator} from '@/navigation/RootNavigator';
import {registerSignOutCleanup, useSession} from '@/state/session';
import {useDraft} from '@/state/draft';
import {colors} from '@/theme';

const queryClient = new QueryClient({
  defaultOptions: {queries: {retry: 1, staleTime: 15_000}},
});

// Pause polling in the background and when offline.
onlineManager.setEventListener(setOnline => NetInfo.addEventListener(s => setOnline(s.isConnected !== false && s.isInternetReachable !== false)));
registerSignOutCleanup(() => {
  queryClient.clear();
  useDraft.getState().reset();
});

export default function App() {
  const status = useSession(s => s.status);

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (Platform.OS !== 'web') {
        focusManager.setFocused(s === 'active');
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    // Splash stays up until the API base URL override (dev) and session are resolved.
    loadApiBaseUrlOverride().finally(() => useSession.getState().bootstrap());
  }, []);

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          {status === 'loading' ? (
            <View style={styles.splash}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : (
            <NavigationContainer>
              <OfflineBanner />
              <RootNavigator />
            </NavigationContainer>
          )}
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  splash: {flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background},
});
