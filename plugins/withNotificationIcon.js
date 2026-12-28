/**
 * Expo config plugin (applied by `npx expo prebuild`, so it survives `prebuild --clean`):
 * copies the status bar icon of the eMGP notifications (monochrome vector, see
 * services/attentionService) into the Android resources as drawable/ic_stat_emgp, and makes it the
 * icon and color of every local notification of expo-notifications (manifest meta-data).
 */
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidColors, withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const ICON = 'ic_stat_emgp';
const COLOR_NAME = 'emgp_notification_color';
const COLOR = '#24c38b';

module.exports = function withNotificationIcon(config) {
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const source = path.join(cfg.modRequest.projectRoot, 'assets', 'android', `${ICON}.xml`);
      const target = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'drawable');
      fs.mkdirSync(target, { recursive: true });
      fs.copyFileSync(source, path.join(target, `${ICON}.xml`));
      return cfg;
    },
  ]);
  config = withAndroidColors(config, (cfg) => {
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, { name: COLOR_NAME, value: COLOR });
    return cfg;
  });
  config = withAndroidManifest(config, (cfg) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      application, 'expo.modules.notifications.default_notification_icon', `@drawable/${ICON}`, 'resource'
    );
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      application, 'expo.modules.notifications.default_notification_color', `@color/${COLOR_NAME}`, 'resource'
    );
    return cfg;
  });
  return config;
};
