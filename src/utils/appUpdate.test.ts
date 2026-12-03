import { apkFileName, formatSize, isUpdateAvailable, isUpdateMandatory, isValidRelease } from './appUpdate';

const release = {
  version_code: 5,
  version_name: '2.0.3',
  min_version_code: 0,
  url: 'https://mgp.coso.gouv.bj/media/apk/eMGP-2.0.3.apk',
  size: 42_100_000,
};

describe('isValidRelease', () => {
  it('needs a version code, a version name and a download link', () => {
    expect(isValidRelease(release)).toBe(true);
    expect(isValidRelease(null)).toBe(false);
    expect(isValidRelease({ ...release, url: '' })).toBe(false);
    expect(isValidRelease({ ...release, version_code: '5' })).toBe(false);
  });
});

describe('isUpdateAvailable', () => {
  it('offers a release with a higher versionCode only', () => {
    expect(isUpdateAvailable(3, release)).toBe(true);
    expect(isUpdateAvailable(5, release)).toBe(false);
    expect(isUpdateAvailable(6, release)).toBe(false);
  });

  it('offers nothing when the installed version or the release is unknown', () => {
    expect(isUpdateAvailable(null, release)).toBe(false);
    expect(isUpdateAvailable(3, null)).toBe(false);
  });
});

describe('isUpdateMandatory', () => {
  it('forces the update when the installed version is older than the last mandatory release', () => {
    expect(isUpdateMandatory(3, { ...release, min_version_code: 4 })).toBe(true);
    expect(isUpdateMandatory(4, { ...release, min_version_code: 4 })).toBe(false);
    expect(isUpdateMandatory(3, release)).toBe(false);
  });

  it('is never mandatory when no update is available', () => {
    expect(isUpdateMandatory(5, { ...release, min_version_code: 9 })).toBe(false);
  });
});

describe('formatSize / apkFileName', () => {
  it('shows the size in MB the French way', () => {
    expect(formatSize(42_100_000)).toBe('40,1 Mo');
    expect(formatSize(undefined)).toBe('');
  });

  it('builds a safe file name', () => {
    expect(apkFileName(release)).toBe('eMGP-2.0.3.apk');
    expect(apkFileName({ ...release, version_name: '2.0/3 beta' })).toBe('eMGP-2.0_3_beta.apk');
  });
});
