/**
 * What the activity log follows on its own (test versions): network state given by the phone,
 * app opened / put in background, uncaught errors, screen shown.
 */
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { isActivityLogEnabled, loadActivityLog, logActivity } from './activityLog';
import { appVersion } from './appVersion';

let started = false;

export function startActivityLog() {
  if (started || !isActivityLogEnabled()) return;
  started = true;
  loadActivityLog().then(() => logActivity('app', 'started', { version: appVersion }));

  let lastNet = '';
  NetInfo.addEventListener((state) => {
    const summary = `${state.type} connected=${state.isConnected} reachable=${state.isInternetReachable}`;
    if (summary === lastNet) return;
    lastNet = summary;
    logActivity('net', 'phone network state', {
      type: state.type,
      connected: state.isConnected,
      reachable: state.isInternetReachable,
    });
  });

  AppState.addEventListener('change', (state) => logActivity('app', `app ${state}`));

  const ErrorUtils = (global as any).ErrorUtils;
  if (ErrorUtils?.setGlobalHandler) {
    const previous = ErrorUtils.getGlobalHandler?.();
    ErrorUtils.setGlobalHandler((error: any, isFatal?: boolean) => {
      logActivity('error', isFatal ? 'fatal error' : 'error', {
        error: error?.message ?? String(error),
        where: String(error?.stack ?? '').split('\n').slice(0, 3).join(' | '),
      });
      previous?.(error, isFatal);
    });
  }
}

/** Name of the screen shown, from the navigation state. */
export function currentRouteName(state: any): string | null {
  let route = state?.routes?.[state?.index ?? 0];
  while (route?.state?.routes) route = route.state.routes[route.state.index ?? 0];
  return route?.name ?? null;
}

let lastScreen: string | null = null;
export function logScreen(state: any) {
  const name = currentRouteName(state);
  if (!name || name === lastScreen) return;
  lastScreen = name;
  logActivity('action', `screen ${name}`);
}
