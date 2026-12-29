jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: jest.fn(async () => ({ status: 'granted' })), requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ status: 'granted' })) }));
jest.mock('../../../../hooks/issues/useIssueComments', () => ({ useIssueComments: () => ({ comments: [], loading: false }) }));
jest.mock('../../../../hooks/useBackHandler', () => ({ useBackHandler: () => undefined }));
jest.mock('../../GRM/components/RecordingCard', () => () => null);
jest.mock('../../CitizenReportStep2/containers/ImagePreviewCard', () => () => null);
jest.mock('react-native-collapsible', () => ({ children }) => children);
jest.mock('../../../../translations/i18n', () => ({ i18n: { t: (key) => key } }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import Content from './Content';

function render(issue) {
  let tree;
  act(() => {
    tree = renderer.create(<Content issue={issue} attachments={[]} refetchAttachment={() => undefined} />);
  });
  return tree;
}

const base = { id: '12', tracking_code: 'A1', administrative_region: { name: 'Village' }, citizen: { type: 0 } };

describe('IssueDetail', () => {
  it('shows the location details typed when the issue was recorded', () => {
    const tree = render({ ...base, location_description: 'Près du marché' });
    const node = tree.root.findAllByProps({ testID: 'issue-location-details' }).filter((n) => typeof n.type === 'string')[0];
    const texts = node.findAll((n) => typeof n.type === 'string').flatMap((n) => [].concat(n.props.children));
    expect(texts).toContain('Près du marché');
  });

  it('shows nothing when there are none', () => {
    const tree = render({ ...base, location_description: '' });
    expect(tree.root.findAllByProps({ testID: 'issue-location-details' })).toHaveLength(0);
  });
});
