import React, {useEffect} from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {NavigationContainer} from '@react-navigation/native';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {loadApiBaseUrlOverride} from '@/config/env';
import {RootNavigator} from '@/navigation/RootNavigator';
import {useSession} from '@/state/session';
import {colors} from '@/theme';

const queryClient = new QueryClient({
  defaultOptions: {queries: {retry: 1, staleTime: 15_000}},
});

export default function App() {
  const status = useSession(s => s.status);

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
