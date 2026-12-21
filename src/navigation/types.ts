import type {NavigatorScreenParams} from '@react-navigation/native';

export type TabParamList = {
  Home: undefined;
  Enhance: undefined;
  History: undefined;
  Account: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Processing: {jobId: string};
  Result: {jobId: string};
  SignIn: undefined;
  Register: undefined;
  Transactions: undefined;
  BuyCredits: undefined;
  DebugSettings: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
