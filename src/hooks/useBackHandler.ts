/**
 * Android back button handler for a screen: the handler returns true to stop the default action.
 *
 * Replaces @react-native-community/hooks' useBackHandler, whose cleanup calls
 * BackHandler.removeEventListener: React Native 0.77+ no longer has it, so leaving the screen crashed.
 */
import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

export function useBackHandler(handler: () => boolean) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => handlerRef.current());
    return () => subscription.remove();
  }, []);
}
