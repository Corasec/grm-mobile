import { DatabaseProvider } from '@nozbe/watermelondb/react';
import { createStackNavigator } from '@react-navigation/stack';
import React, { useEffect } from 'react';
import { AppState, Dimensions, StyleSheet, Text, View } from 'react-native';
import { Button } from 'react-native-paper';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import CustomLoadingSpinner from '../components/CustomLoadingSpinner/CustomLoadingSpinner';
import TrainingBanner, { isTrainingProfile } from '../components/TrainingBanner/TrainingBanner';
import HomeRouter from '../screens/Home';
import { fetchMobileProfile } from '../services/authService';
import { fetchAdministrativeRegions } from '../services/issues/AdministrativeRegionService';
import { syncServiceInstance } from '../services/shared/SyncService';
import { logout, setProfile } from '../store/ducks/authentication.duck';
import { setGlobalLoading } from '../store/ducks/global.duck';
import { i18n } from '../translations/i18n';
import { colors } from '../utils/colors';
import { INITIAL_DATA_FETCHED_STORAGE_KEY } from '../utils/constants';
import { hasMobileAccountType } from '../utils/account';
import { databaseServiceInstance, getData, hasUnsentLocalChanges, storeData } from '../utils/storageManager';
import { onSessionRejected } from '../utils/session';
import { showToast } from '../utils/utils';
import { refusalText } from '../utils/syncRefusals';
import * as Notifications from 'expo-notifications';
import { useNavigation } from '@react-navigation/native';
import { clearAttention, refreshAttention } from '../services/attentionService';

const { width } = Dimensions.get('screen');

const theme = {
  roundness: 12,
  colors: {
    ...colors,
    background: 'white',
    placeholder: '#dedede',
    text: '#707070',
  },
};

const Stack = createStackNavigator();
const PrivateRoutes = () => {
  const dispatch = useDispatch();
  const [dbReady, setDbReady] = React.useState(!!databaseServiceInstance.database);
  const [profileLoaded, setProfileLoaded] = React.useState(false);
  const [profileError, setProfileError] = React.useState<Error | null>(null);
  // shallowEqual: re-rendered only when the session changes, not on every change of the app state
  const { profile } = useSelector((state: any) => state.get('authentication').toObject(), shallowEqual);
  const navigation = useNavigation<any>();

  // "To handle" list and phone notifications: recomputed after each synchronisation and at start;
  // cleared at logout (nothing of the account stays planned on the phone). The reminders are asked
  // to the server after a complete synchronisation only, not after each sending of a save.
  useEffect(() => {
    if (!dbReady) return;
    refreshAttention();
    const stopListening = syncServiceInstance.onSyncFinished((mode) => refreshAttention(mode === 'full'));
    return stopListening;
  }, [dbReady]);

  useEffect(() => () => {
    clearAttention();
  }, []);

  // Tapping a notification opens "To handle"
  useEffect(() => {
    if (!dbReady) return;
    const openAttention = () => navigation.navigate('Main', { screen: 'Home', params: { screen: 'Attention' } });
    let cancelled = false;
    // Opened by tapping a notification (app closed or in the background)
    Notifications.getLastNotificationResponseAsync()
      .then((initial) => {
        if (initial && !cancelled) {
          Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
          setTimeout(openAttention, 500);
        }
      })
      .catch(() => undefined);
    const subscription = Notifications.addNotificationResponseReceivedListener(() => openAttention());
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [dbReady]);

  const fetchConstants = async () => {
    const hasInitialData = await getData(INITIAL_DATA_FETCHED_STORAGE_KEY);

    if (!hasInitialData) {
      try {
        dispatch(setGlobalLoading(true))
        const FETCH_ALL_PAGES = true;
        await fetchAdministrativeRegions(FETCH_ALL_PAGES);
        await storeData(INITIAL_DATA_FETCHED_STORAGE_KEY, true);
        dispatch(setGlobalLoading(false))
      } catch (error) {
        console.error(error);
        dispatch(setGlobalLoading(false))
      }
    }
  };

  const loadMobileProfile = async () => {
    // Reuse the stored profile only if it comes from the current API (it has an account type);
    // profiles stored by older app versions are refreshed.
    if (hasMobileAccountType(profile)) {
      setProfileLoaded(true);
      // Refresh it in the background when online, so that server changes (covered villages, fixes
      // of the location list...) reach the phone without logging out. Offline: keep the stored one.
      fetchMobileProfile().then((freshProfile) => {
        if (!freshProfile?.error && hasMobileAccountType(freshProfile)) {
          dispatch(setProfile(freshProfile));
        }
      });
      return;
    }

    const profileResponse = await fetchMobileProfile();
    if (profileResponse.error) {
      console.error(profileResponse.error);
      setProfileError(profileResponse.error);
    } else {
      dispatch(setProfile(profileResponse));
      setProfileLoaded(true);
    }
  };

  // What the server did not take from this phone: told once, the issue list keeps showing it
  useEffect(
    () =>
      syncServiceInstance.onRefusals((refusals) => {
        refusals.forEach((refusal) => showToast(refusalText(refusal)));
      }),
    []
  );

  useEffect(() => {
    const loadProfile = async () => {
      await loadMobileProfile();
    };
    loadProfile();
  }, []);

  useEffect(() => {
    if (!profileLoaded) return;
    if (!databaseServiceInstance.database) {
      // Wait for the database to be initialized asynchronously
      const checkDb = setInterval(() => {
        if (databaseServiceInstance.database) {
          setDbReady(true);
          syncServiceInstance.syncAll();
          fetchConstants();
          clearInterval(checkDb);
        }
      }, 100);
      return () => clearInterval(checkDb);
    } else {
      setDbReady(true);
      syncServiceInstance.syncAll();
      fetchConstants();
    }
  }, [profileLoaded]);

  useEffect(() => {
    let syncAllInterval;

    // Guard: clear any existing interval before setting a new one
    if (dbReady) {
      const SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
      // const SYNC_INTERVAL_MS = 1.5 * 60 * 1000; // 1.5 minutes
      // const SYNC_INTERVAL_MS = 7000;
      // const SYNC_INTERVAL_MS = 20000000000000; //
      // Nothing when a synchronisation already ran meanwhile (back to the app, a screen, a save)
      syncAllInterval = setInterval(() => {
        syncServiceInstance.syncIfOlderThan(SYNC_INTERVAL_MS - 30 * 1000).catch(() => undefined);
      }, SYNC_INTERVAL_MS);
    }

    return () => {
      if (syncAllInterval) {
        clearInterval(syncAllInterval);
      }
    };
  }, [dbReady]);

  // Back to the app (after a phone call, another app, the screen off): synchronise at once rather
  // than wait for the next round, so the lists and the issue screens are up to date
  useEffect(() => {
    if (!dbReady) return undefined;
    let lastState = AppState.currentState;
    const subscription = AppState.addEventListener('change', (state) => {
      if (lastState.match(/inactive|background/) && state === 'active') {
        syncServiceInstance.syncIfOlderThan(60 * 1000).catch(() => undefined);
      }
      lastState = state;
    });
    return () => subscription.remove();
  }, [dbReady]);

  // Account deactivated in the dashboard or token deleted: block the app without deleting anything
  const [sessionRejected, setSessionRejected] = React.useState(false);
  // The server refuses this app version (older than the last mandatory one): update needed
  const [appObsolete, setAppObsolete] = React.useState(false);
  const [hasUnsentData, setHasUnsentData] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);

  useEffect(
    () =>
      onSessionRejected(async ({ obsolete }) => {
        setSessionRejected(true);
        setAppObsolete(obsolete);
        setHasUnsentData(await hasUnsentLocalChanges());
      }),
    []
  );

  const retrySession = async () => {
    setRetrying(true);
    const profileResponse = await fetchMobileProfile();
    setRetrying(false);
    if (!profileResponse.error) {
      dispatch(setProfile(profileResponse));
      setSessionRejected(false);
    }
  };

  if (sessionRejected)
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'white' }}>
        <Text style={{ fontSize: 18, textAlign: 'center', color: colors.primary, fontWeight: '600', marginBottom: 16 }}>
          {i18n.t(appObsolete ? 'app_obsolete_title' : 'session_rejected_title')}
        </Text>
        <Text style={{ textAlign: 'center', color: colors.secondary, marginBottom: 16 }}>
          {i18n.t(appObsolete ? 'app_obsolete_message' : 'session_rejected_message')}
        </Text>
        {hasUnsentData && !appObsolete && (
          <Text style={{ textAlign: 'center', color: colors.error, marginBottom: 24 }}>
            {i18n.t('session_rejected_unsent_data')}
          </Text>
        )}
        <Button
          theme={theme}
          style={[styles.reloadButton, { backgroundColor: '#24c38b' }]}
          textColor="white"
          loading={retrying}
          disabled={retrying}
          onPress={retrySession}
        >
          {i18n.t('retry')}
        </Button>
        <View style={{ marginVertical: 10 }} />
        <Button
          theme={theme}
          style={[styles.reloadButton, { backgroundColor: colors.lightgray }]}
          textColor="white"
          onPress={() => {
            setSessionRejected(false);
            dispatch(logout());
          }}
        >
          {i18n.t('logout')}
        </Button>
      </View>
    );

  if (profileError)
    return (
        <View style={{ flex: 1, justifyContent: 'space-between', alignItems: 'center' }}>
          <View/>
          <Text
            style={{
              fontSize: 20,
              textAlign: 'center',
              marginVertical: 16,
              marginHorizontal: 14,
              color: colors.primary,
              fontWeight: '600',
            }}
          >
            Something wrong has occurred. Please try again.
          </Text>
          <View>
            <Button
              theme={theme}
              style={[
                styles.reloadButton,
                {
                  backgroundColor: '#24c38b',
                },
              ]}
              textColor="white"
              onPress={() => {
                setProfileError(null);
                setProfileLoaded(false);
                loadMobileProfile();
              }}
            >
              {i18n.t('reload')}
            </Button>
            <View style={{ marginVertical: 20 }} />
            <Button
              theme={theme}
              style={[
                styles.reloadButton,
                {
                  backgroundColor: colors.lightgray,
                },
              ]}
              textColor="white"
              onPress={() => dispatch(logout())}
            >
              {i18n.t('logout')}
            </Button>
            <View style={{ marginVertical: 20 }} />
            <Text
              style={{
                marginVertical: 16,
                color: colors.error,
                marginHorizontal: 14,
                textAlign: 'center',
              }}
            >
              {profileError.message}
              If the error persists, please contact support.
            </Text>
          </View>
        </View>
    );

  if (!dbReady) return <CustomLoadingSpinner />;

  return (
    <DatabaseProvider database={databaseServiceInstance.database}>
      <TrainingBanner active={isTrainingProfile(profile)}>
      <Stack.Navigator>
        {/* //* Home */}
        <Stack.Screen
          options={{
            headerShown: false,
          }}
          name="Main"
          component={HomeRouter}
        />
        {/* /* Along with these would come any other route that wouldn't fit inside
      the bottom tab navigator, meaning any view which doesn't display the tabs
      at the bottom of the screen. */}
      </Stack.Navigator>
      </TrainingBanner>
    </DatabaseProvider>
  );
};

export default PrivateRoutes;

const styles = StyleSheet.create({
  reloadButton: {
    alignSelf: 'center',
    width: width - 60,
    height: 47,
    borderWidth: 1,
    color: '#fff',
    fontSize: 16,
    fontFamily: 'Poppins_500Medium',
    backgroundColor: '#dedede',
  },
});
