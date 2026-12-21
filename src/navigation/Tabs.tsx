import React from 'react';
import {createBottomTabNavigator, type BottomTabBarProps} from '@react-navigation/bottom-tabs';
import AccountScreen from '@/screens/AccountScreen';
import EnhanceScreen from '@/screens/EnhanceScreen';
import HistoryScreen from '@/screens/HistoryScreen';
import HomeScreen from '@/screens/HomeScreen';
import {TabBar} from './TabBar';
import type {TabParamList} from './types';

const Tab = createBottomTabNavigator<TabParamList>();

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

export function Tabs() {
  return (
    <Tab.Navigator tabBar={renderTabBar} screenOptions={{headerShown: false}}>
      <Tab.Screen name="Home" component={HomeScreen} options={{title: 'Home'}} />
      <Tab.Screen name="Enhance" component={EnhanceScreen} options={{title: 'Enhance'}} />
      <Tab.Screen name="History" component={HistoryScreen} options={{title: 'History'}} />
      <Tab.Screen name="Account" component={AccountScreen} options={{title: 'Account'}} />
    </Tab.Navigator>
  );
}
