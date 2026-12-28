jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: null,
  cacheDirectory: 'file:///cache/',
  writeAsStringAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { activityLog: true } } }));
jest.mock('react-redux', () => ({ useSelector: (fn: any) => fn({ get: () => ({ toObject: () => ({ session: { user_id: 7 } }) }) }) }));
jest.mock('../../../translations/i18n', () => ({ i18n: { t: (key: string) => key } }));
jest.mock('../../../utils/appVersion', () => ({ appVersion: 'v2.1.0 - 5' }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import * as Sharing from 'expo-sharing';
import { writeAsStringAsync } from 'expo-file-system/legacy';
import ActivityLog from './ActivityLog';
import { getActivityEntries, logActivity, resetActivityLogForTests } from '../../../utils/activityLog';

beforeEach(() => resetActivityLogForTests());

describe('ActivityLog screen', () => {
  it('exports the log as a text file shared with the Android share menu', async () => {
    logActivity('http', 'GET /issues/assignee/ 200');
    let tree: any;
    act(() => { tree = renderer.create(<ActivityLog />); });
    await act(async () => { tree.root.findByProps({ testID: 'share-txt' }).props.onPress(); });

    const [uri, text] = (writeAsStringAsync as jest.Mock).mock.calls[0];
    expect(uri).toMatch(/^file:\/\/\/cache\/emgp-journal-.*\.txt$/);
    expect(text).toContain('# app: v2.1.0 - 5');
    expect(text).toContain('[http] GET /issues/assignee/ 200');
    expect(Sharing.shareAsync).toHaveBeenCalledWith(uri, expect.objectContaining({ mimeType: 'text/plain' }));
  });

  it('clears the log', async () => {
    logActivity('app', 'started');
    let tree: any;
    act(() => { tree = renderer.create(<ActivityLog />); });
    await act(async () => { await tree.root.findByProps({ testID: 'clear-log' }).props.onPress(); });
    expect(getActivityEntries()).toHaveLength(0);
  });
});
