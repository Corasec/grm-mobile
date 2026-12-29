/**
 * "Training account" banner: shown on every screen of a training account (profile.training, see the
 * server's issues/training.py). Its issues stay in the training area, never reach a real committee,
 * and no SMS or e-mail is sent for them.
 *
 * The banner takes the top safe-area inset (status bar) itself, so the screens below it are told
 * there is no top inset left: their headers do not add a second status bar space.
 *
 * The insets are read from the context, not with useSafeAreaInsets(), which throws when no
 * SafeAreaProvider is above: the banner must never take the app down for a real account.
 */
import React, { useContext, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { i18n } from '../../translations/i18n';

const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

export function isTrainingProfile(profile: any): boolean {
  return profile?.training === true;
}

export default function TrainingBanner({ active, children }: { active: boolean; children: React.ReactNode }) {
  const context = useContext(SafeAreaInsetsContext);
  const insets = context ?? NO_INSETS;
  // Same value as long as the insets do not change: the screens are not re-rendered for nothing
  const value = useMemo(
    () => (active ? { ...insets, top: 0 } : context),
    [active, context, insets.top, insets.bottom, insets.left, insets.right]
  );
  // Same tree with or without the banner: the screens below are never mounted again
  return (
    <View style={styles.container}>
      {active && (
        <View style={[styles.banner, { paddingTop: insets.top + 4 }]} testID="training-banner">
          <Text style={styles.title}>{i18n.t('training_banner_title')}</Text>
          <Text style={styles.text}>{i18n.t('training_banner_text')}</Text>
        </View>
      )}
      <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  banner: { backgroundColor: '#f0ad00', paddingBottom: 4, paddingHorizontal: 12, alignItems: 'center' },
  title: { color: '#1f1f1f', fontWeight: '700', fontSize: 13 },
  text: { color: '#1f1f1f', fontSize: 11, textAlign: 'center' },
});
