import type { NavigatorScreenParams } from '@react-navigation/native';

export type AzkarStackParamList = {
  AzkarList: undefined;
  AzkarDetail: { category_id: number; categoryName?: string };
};

export type SettingsStackParamList = {
  SettingsMain: undefined;
  NotificationManagement: undefined;
  AddNotification: undefined;
  SavedAddresses: undefined;
  DevTools: undefined;
};

export type RootTabParamList = {
  Home: undefined;
  Azkar: NavigatorScreenParams<AzkarStackParamList> | undefined;
  Istigfar: undefined;
  Settings: NavigatorScreenParams<SettingsStackParamList> | undefined;
};
