jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { android: { versionCode: 13 } } } }));

import { appVersion, displayVersion } from './appVersion';

describe('app version', () => {
  it('keeps the format sent to the server', () => {
    expect(appVersion).toMatch(/^v\d+\.\d+\.\d+ - \d+$/);
  });

  it('shows the build number on the profile', () => {
    expect(displayVersion()).toMatch(/^v\d+\.\d+\.\d+ \(13\) · base \d+$/);
    expect(displayVersion(0)).toMatch(/^v\d+\.\d+\.\d+ · base \d+$/);
  });
});
