import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../translations/i18n', () => ({ i18n: { t: (key: string) => key } }));

import { Image } from 'react-native';
import ImageViewer from './ImageViewer';

beforeEach(() => jest.spyOn(Image, 'getSize').mockImplementation(() => undefined as any));
import ImagePreviewCard from '../../screens/Home/CitizenReportStep2/containers/ImagePreviewCard';

const byTestId = (tree: any, id: string) => tree.root.findAll((n: any) => n.props.testID === id && typeof n.type !== 'string')[0];

it('opens a photo full screen when it is tapped, and closes it', async () => {
  let tree: any;
  await act(async () => {
    tree = renderer.create(<ImagePreviewCard uri="file:///photo.jpg" id="1" showRemove={false} onRemove={() => {}} onRetry={() => {}} />);
  });
  const viewer = () => tree.root.findByType(ImageViewer);
  expect(viewer().props.visible).toBe(false);
  await act(async () => byTestId(tree, 'image-preview-open').props.onPress());
  expect(viewer().props.visible).toBe(true);
  await act(async () => byTestId(tree, 'image-viewer-close').props.onPress());
  expect(viewer().props.visible).toBe(false);
});

it('shows nothing without a photo', () => {
  const tree = renderer.create(<ImageViewer uri={null} visible onClose={() => {}} />);
  expect(tree.toJSON()).toBeNull();
});
