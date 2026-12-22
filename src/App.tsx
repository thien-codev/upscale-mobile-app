import React, {useEffect, useState} from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {NavigationContainer} from '@react-navigation/native';
import {AppState, Platform} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {QueryClient, QueryClientProvider, focusManager, onlineManager} from '@tanstack/react-query';
import {OfflineBanner} from '@/components';
import {APP_VERSION, fetchAppConfig, needsUpdate} from '@/config/appConfig';
import {loadApiBaseUrlOverride} from '@/config/env';
import UpdateRequiredScreen from '@/screens/UpdateRequiredScreen';
import {purgeDownloads} from '@/features/download';
import {pruneCaches} from '@/features/storage';
import {listGuestJobs} from '@/state/guestJobs';
import {RootNavigator} from '@/navigation/RootNavigator';
import {registerSignOutCleanup, useSession} from '@/state/session';
import {useAppConfig} from '@/state/appConfig';
import {useDraft} from '@/state/draft';
import {colors} from '@/theme';

const queryClient = new QueryClient({
  defaultOptions: {queries: {retry: 1, staleTime: 15_000}},
});

// Pause polling in the background and when offline.
onlineManager.setEventListener(setOnline => NetInfo.addEventListener(s => setOnline(s.isConnected !== false && s.isInternetReachable !== false)));
registerSignOutCleanup(() => {
  purgeDownloads();
  queryClient.clear();
  useDraft.getState().reset();
});

export default function App() {
  const status = useSession(s => s.status);
  const [update, setUpdate] = useState<{storeUrl?: string | null} | null>(null);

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
    loadApiBaseUrlOverride().finally(() => {
      useSession.getState().bootstrap();
      listGuestJobs().catch(() => undefined); // loads guest job tokens into memory
      pruneCaches().catch(() => undefined); // keep downloaded results and picker copies bounded
      // Best effort: an unreachable server or an older backend without /app/config never blocks the app.
      fetchAppConfig()
        .then(c => {
          useAppConfig.setState({config: c});
          if (needsUpdate(APP_VERSION, c.minimum_app_version)) {
            setUpdate({storeUrl: Platform.OS === 'ios' ? c.ios_store_url : c.android_store_url});
          }
        })
        .catch(() => undefined);
    });
  }, []);

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          {update ? (
            <UpdateRequiredScreen storeUrl={update.storeUrl} />
          ) : status === 'loading' ? (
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
