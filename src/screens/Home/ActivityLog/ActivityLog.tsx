/**
 * "Journal de l'appli" (test versions): the latest lines of the activity log, newest first, and
 * their export as a file shared with the Android share menu (WhatsApp, e-mail, Drive...).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, SafeAreaView, Text, View } from 'react-native';
import { Button } from 'react-native-paper';
import * as Sharing from 'expo-sharing';
import { cacheDirectory, writeAsStringAsync } from 'expo-file-system/legacy';
import { useSelector } from 'react-redux';
import { i18n } from '../../../translations/i18n';
import { colors } from '../../../utils/colors';
import { appVersion } from '../../../utils/appVersion';
import Constants from 'expo-constants';
import {
  activityLogAsJson,
  activityLogAsText,
  clearActivityLog,
  formatEntry,
  phoneTimeZone,
  getActivityEntries,
  onActivity,
} from '../../../utils/activityLog';

const SHOWN = 500;

export function exportHeader(session: any) {
  return {
    app: appVersion,
    // versionCode: tells the test builds apart (the version stays the same)
    build: Constants.expoConfig?.android?.versionCode ?? '',
    exported_at: new Date().toISOString(),
    // The lines are at the time of the phone
    time_zone: phoneTimeZone(),
    platform: `${Platform.OS} ${Platform.Version}`,
    user_id: session?.user_id ?? '',
  };
}

function ActivityLog() {
  const [entries, setEntries] = useState(getActivityEntries());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { session } = useSelector((state: any) => state.get('authentication').toObject());

  useEffect(() => onActivity(() => setEntries(getActivityEntries())), []);
  const shown = useMemo(() => entries.slice(-SHOWN).reverse(), [entries]);

  const share = async (format: 'txt' | 'json') => {
    setBusy(true);
    setMessage('');
    try {
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const uri = `${cacheDirectory}emgp-journal-${stamp}.${format}`;
      const header = exportHeader(session);
      await writeAsStringAsync(uri, format === 'txt' ? activityLogAsText(header) : activityLogAsJson(header));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: format === 'txt' ? 'text/plain' : 'application/json',
          dialogTitle: i18n.t('activity_log_share'),
        });
      } else {
        setMessage(i18n.t('activity_log_share_unavailable'));
      }
    } catch (error) {
      setMessage(String(error?.message ?? error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'white' }}>
      <View style={{ padding: 12 }}>
        <Text style={{ color: colors.secondary, marginBottom: 8 }}>
          {i18n.t('activity_log_help', { count: entries.length })}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Button testID="share-txt" mode="contained" buttonColor={colors.primary} disabled={busy} onPress={() => share('txt')} style={{ marginRight: 8, marginBottom: 8 }}>
            {i18n.t('activity_log_export_txt')}
          </Button>
          <Button testID="share-json" mode="outlined" textColor={colors.primary} disabled={busy} onPress={() => share('json')} style={{ marginRight: 8, marginBottom: 8 }}>
            JSON
          </Button>
          <Button testID="clear-log" mode="text" textColor={colors.primary} disabled={busy} onPress={() => clearActivityLog()}>
            {i18n.t('activity_log_clear')}
          </Button>
        </View>
        {message ? <Text style={{ color: '#b00020' }}>{message}</Text> : null}
      </View>
      <FlatList
        data={shown}
        keyExtractor={(item, index) => `${item.t}-${index}`}
        renderItem={({ item }) => (
          <Text
            style={{
              fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier',
              fontSize: 11,
              paddingHorizontal: 12,
              paddingVertical: 2,
              color: item.c === 'error' || / (TIMEOUT|NO ANSWER|[45]\d\d)\b/.test(item.m) ? '#b00020' : '#333',
            }}
          >
            {formatEntry(item)}
          </Text>
        )}
        ListEmptyComponent={<Text style={{ padding: 12 }}>{i18n.t('activity_log_empty')}</Text>}
      />
    </SafeAreaView>
  );
}

export default ActivityLog;
