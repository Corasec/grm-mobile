/**
 * Expo config plugin (applied by `npx expo prebuild`): the screens are designed for a light
 * background. Since Expo SDK 54 the generated Android theme follows the phone's dark mode
 * (DayNight) and no longer forces a black default text colour, so texts without an explicit colour
 * became white on white. The theme is set back to light with black texts, as before SDK 54.
 */
const { withAndroidStyles } = require('@expo/config-plugins');

const setItem = (style, name, value) => {
  style.item = (style.item || []).filter((item) => item.$.name !== name);
  style.item.push({ $: { name }, _: value });
};

module.exports = function withLightTheme(config) {
  return withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults.resources.style || [];
    const appTheme = styles.find((style) => style.$.name === 'AppTheme');
    if (appTheme) {
      appTheme.$.parent = 'Theme.AppCompat.Light.NoActionBar';
      setItem(appTheme, 'android:textColor', '@android:color/black');
      setItem(appTheme, 'android:forceDarkAllowed', 'false');
    }
    return cfg;
  });
};
