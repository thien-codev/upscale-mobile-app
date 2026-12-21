import React from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import DebugSettingsScreen from '@/config/DebugSettingsScreen';
import ProcessingScreen from '@/screens/ProcessingScreen';
import RegisterScreen from '@/screens/RegisterScreen';
import ResultScreen from '@/screens/ResultScreen';
import BuyCreditsScreen from '@/screens/BuyCreditsScreen';
import TransactionsScreen from '@/screens/TransactionsScreen';
import SignInScreen from '@/screens/SignInScreen';
import {colors} from '@/theme';
import {Tabs} from './Tabs';
import type {RootStackParamList} from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  return (
    <Stack.Navigator screenOptions={{contentStyle: {backgroundColor: colors.background}, headerShown: false}}>
      <Stack.Screen name="Tabs" component={Tabs} />
      <Stack.Screen name="Processing" component={ProcessingScreen} options={{gestureEnabled: false}} />
      <Stack.Screen name="Result" component={ResultScreen} />
      <Stack.Screen name="SignIn" component={SignInScreen} options={{presentation: 'card'}} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="Transactions" component={TransactionsScreen} />
      <Stack.Screen name="BuyCredits" component={BuyCreditsScreen} />
      {__DEV__ ? (
        <Stack.Screen name="DebugSettings" component={DebugSettingsScreen} options={{headerShown: true, title: 'Debug'}} />
      ) : null}
    </Stack.Navigator>
  );
}
