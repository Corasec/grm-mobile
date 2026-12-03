/**
 * Expo config plugin (applied by `npx expo prebuild`, so it survives `prebuild --clean`):
 *
 * 1. Release APKs are signed with the eMGP private key, read from Gradle properties kept OUTSIDE the
 *    repository (~/.gradle/gradle.properties):
 *      EMGP_RELEASE_STORE_FILE=/absolute/path/emgp-release.keystore
 *      EMGP_RELEASE_STORE_PASSWORD=...
 *      EMGP_RELEASE_KEY_ALIAS=emgp
 *      EMGP_RELEASE_KEY_PASSWORD=...
 *    A release build without them fails (an APK signed with another key cannot update the installed
 *    app). Debug builds keep the debug key.
 * 2. Only the arm64-v8a native libraries are built (field phones: Samsung Galaxy A05, 64-bit ARM):
 *    the APK is about half the size of the universal one. To build a universal APK (all processors),
 *    run the prebuild with EMGP_ALL_ABIS=1 (see README, "Building the App").
 */
const { withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

/** EMGP_ALL_ABIS=1 at prebuild time: universal APK (all processors) instead of arm64-v8a only. */
const allAbis = () => process.env.EMGP_ALL_ABIS === '1';

const SIGNING_CONFIG = `
        release {
            if (project.hasProperty('EMGP_RELEASE_STORE_FILE')) {
                storeFile file(EMGP_RELEASE_STORE_FILE)
                storePassword EMGP_RELEASE_STORE_PASSWORD
                keyAlias EMGP_RELEASE_KEY_ALIAS
                keyPassword EMGP_RELEASE_KEY_PASSWORD
            }
        }`;

const RELEASE_GUARD = `
// eMGP: never build a release APK with the debug key (see plugins/withReleaseSigning.js)
gradle.taskGraph.whenReady { graph ->
    def releaseTask = graph.allTasks.any { it.name.toLowerCase().contains('release') && it.project == project }
    if (releaseTask && !project.hasProperty('EMGP_RELEASE_STORE_FILE')) {
        throw new GradleException("EMGP_RELEASE_* signing properties are missing from ~/.gradle/gradle.properties (see grm-mobile/README.md)")
    }
}
`;

function withReleaseSigningGradle(config) {
  return withAppBuildGradle(config, (cfg) => {
    let gradle = cfg.modResults.contents;
    if (!gradle.includes('EMGP_RELEASE_STORE_FILE')) {
      // add the release signing config next to the debug one
      gradle = gradle.replace(/signingConfigs\s*\{/, (match) => `${match}${SIGNING_CONFIG}`);
      // use it for the release build type (the template signs release with the debug key)
      gradle = gradle.replace(
        /(release\s*\{[^{}]*?)signingConfig signingConfigs\.debug/,
        '$1signingConfig signingConfigs.release'
      );
      gradle += RELEASE_GUARD;
    }
    if (!allAbis() && !gradle.includes('abiFilters')) {
      // reactNativeArchitectures only covers the libraries built by React Native: also drop the
      // prebuilt ones of the other ABIs shipped in dependencies (x86, armeabi-v7a...)
      gradle = gradle.replace(/defaultConfig\s*\{/, (match) => `${match}\n        ndk { abiFilters "arm64-v8a" }`);
    }
    if (!gradle.includes('signingConfig signingConfigs.release') || (!allAbis() && !gradle.includes('abiFilters'))) {
      throw new Error('withReleaseSigning: could not set the release signing config / ABI filter in app/build.gradle');
    }
    cfg.modResults.contents = gradle;
    return cfg;
  });
}

function withArm64Only(config) {
  return withGradleProperties(config, (cfg) => {
    const props = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === 'reactNativeArchitectures'));
    props.push({ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' });
    cfg.modResults = props;
    return cfg;
  });
}

module.exports = function withReleaseSigning(config) {
  const signed = withReleaseSigningGradle(config);
  return allAbis() ? signed : withArm64Only(signed);
};
