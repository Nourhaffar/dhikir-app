import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootTabParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootTabParamList>();

type TabWithoutRequiredParams = {
  [K in keyof RootTabParamList]: undefined extends RootTabParamList[K]
    ? K
    : never;
}[keyof RootTabParamList];

let pendingTabRoute: TabWithoutRequiredParams | null = null;

/**
 * Navigates to a top-level tab screen immediately when the container is ready,
 * or queues the route until `flushPendingNavigation` is called on mount.
 */
export function navigateToTab(routeName: TabWithoutRequiredParams): void {
  if (navigationRef.isReady()) {
    pendingTabRoute = null;
    switch (routeName) {
      case 'Home':
        navigationRef.navigate('Home');
        break;
      case 'Azkar':
        navigationRef.navigate('Azkar');
        break;
      case 'Istigfar':
        navigationRef.navigate('Istigfar');
        break;
      case 'Settings':
        navigationRef.navigate('Settings');
        break;
    }
    return;
  }

  pendingTabRoute = routeName;
}

/**
 * Executes any queued tab navigation once NavigationContainer is ready.
 */
export function flushPendingNavigation(): void {
  if (!pendingTabRoute || !navigationRef.isReady()) {
    return;
  }

  const route = pendingTabRoute;
  pendingTabRoute = null;
  navigateToTab(route);
}
