import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text } from 'react-native';
import { Button, Dialog, Paragraph, Portal, ProgressBar } from 'react-native-paper';
import { i18n } from '../../translations/i18n';
import { colors } from '../../utils/colors';
import {
  formatSize,
  isUpdateAvailable,
  isUpdateMandatory,
  UPDATE_CHECK_INTERVAL_MS,
} from '../../utils/appUpdate';
import type { MobileRelease } from '../../utils/appUpdate';
import {
  downloadRelease,
  fetchLatestRelease,
  getInstalledVersionCode,
  installRelease,
} from '../../services/appUpdateService';

type Step = 'offer' | 'downloading' | 'failed' | 'ready';

/**
 * Checks the server for a newer APK (at startup, every 6 hours and when the app comes back to the
 * foreground after that delay) and offers to download and install it. Android only.
 * The update installs over the current app: local data, unsent issues and the session are kept.
 */
export default function AppUpdatePrompt() {
  const [release, setRelease] = useState<MobileRelease | null>(null);
  const [mandatory, setMandatory] = useState(false);
  const [step, setStep] = useState<Step>('offer');
  const [progress, setProgress] = useState(0);
  const [fileUri, setFileUri] = useState<string | null>(null);
  const postponedVersion = useRef<number | null>(null);
  const lastCheck = useRef(0);
  const busy = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) return;
    lastCheck.current = Date.now();
    const installed = getInstalledVersionCode();
    const latest = await fetchLatestRelease();
    if (!latest || !isUpdateAvailable(installed, latest)) return;
    const isMandatory = isUpdateMandatory(installed, latest);
    if (!isMandatory && postponedVersion.current === latest.version_code) return; // "Later" chosen
    setRelease(latest);
    setMandatory(isMandatory);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    check();
    const interval = setInterval(check, UPDATE_CHECK_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastCheck.current >= UPDATE_CHECK_INTERVAL_MS) check();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [check]);

  const install = async (uri: string) => {
    try {
      await installRelease(uri);
    } catch (error) {
      console.error('Cannot open the APK installer', error);
    }
  };

  const update = async () => {
    if (!release || busy.current) return;
    busy.current = true;
    setStep('downloading');
    try {
      const uri = await downloadRelease(release, setProgress);
      setFileUri(uri);
      setStep('ready');
      await install(uri);
    } catch (error) {
      console.error('APK download failed', error);
      setStep('failed');
    } finally {
      busy.current = false;
    }
  };

  const later = () => {
    if (release) postponedVersion.current = release.version_code;
    setRelease(null);
    setStep('offer');
  };

  if (!release) return null;

  const size = formatSize(release.size);
  return (
    <Portal>
      <Dialog visible dismissable={false}>
        <Dialog.Title style={styles.title}>{i18n.t('app_update_title')}</Dialog.Title>
        <Dialog.Content>
          <Paragraph>
            {i18n.t('app_update_version', { version: release.version_name })}
            {size ? ` (${size})` : ''}
          </Paragraph>
          {!!release.notes && <Paragraph style={styles.notes}>{release.notes}</Paragraph>}
          {mandatory && <Paragraph style={styles.warning}>{i18n.t('app_update_mandatory')}</Paragraph>}
          {step === 'downloading' && (
            <>
              <ProgressBar progress={progress} color={colors.primary} style={styles.progress} />
              <Text style={styles.percent}>{Math.round(progress * 100)} %</Text>
            </>
          )}
          {step === 'failed' && <Paragraph style={styles.warning}>{i18n.t('app_update_failed')}</Paragraph>}
          {step === 'ready' && <Paragraph>{i18n.t('app_update_ready')}</Paragraph>}
          <Paragraph style={styles.hint}>{i18n.t('app_update_data_kept')}</Paragraph>
        </Dialog.Content>
        <Dialog.Actions>
          {!mandatory && step !== 'downloading' && (
            <Button textColor={colors.secondary} onPress={later}>
              {i18n.t('app_update_later')}
            </Button>
          )}
          {step === 'offer' && (
            <Button textColor={colors.primary} onPress={update}>
              {i18n.t('app_update_now')}
            </Button>
          )}
          {step === 'failed' && (
            <Button textColor={colors.primary} onPress={update}>
              {i18n.t('retry')}
            </Button>
          )}
          {step === 'ready' && fileUri && (
            <Button textColor={colors.primary} onPress={() => install(fileUri)}>
              {i18n.t('app_update_install')}
            </Button>
          )}
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.primary },
  notes: { marginTop: 8, color: '#707070' },
  warning: { marginTop: 8, color: colors.error },
  hint: { marginTop: 12, fontSize: 12, color: '#707070' },
  progress: { marginTop: 16, height: 8, borderRadius: 4 },
  percent: { marginTop: 4, textAlign: 'right', color: '#707070' },
});
