/**
 * Expo config plugin (applied by `npx expo prebuild`, so it survives `prebuild --clean`):
 * copies the status bar icon of the eMGP notifications (monochrome vector, see
 * services/attentionService) into the Android resources as drawable/ic_stat_emgp.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

module.exports = function withNotificationIcon(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const source = path.join(cfg.modRequest.projectRoot, 'assets', 'android', 'ic_stat_emgp.xml');
      const target = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'drawable');
      fs.mkdirSync(target, { recursive: true });
      fs.copyFileSync(source, path.join(target, 'ic_stat_emgp.xml'));
      return cfg;
    },
  ]);
};
