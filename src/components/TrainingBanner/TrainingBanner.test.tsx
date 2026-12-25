import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const SafeAreaInsetsContext = React.createContext(null);
  return {
    SafeAreaInsetsContext,
    useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('../../translations/i18n', () => ({ i18n: { t: (key: string) => key } }));

import TrainingBanner, { isTrainingProfile } from './TrainingBanner';

function render(element: React.ReactElement) {
  let tree: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(element);
  });
  return tree!;
}

function InsetProbe() {
  const insets = React.useContext(SafeAreaInsetsContext);
  return <Text testID="probe">{insets ? String(insets.top) : 'none'}</Text>;
}

describe('TrainingBanner', () => {
  it('flags only profiles marked as training', () => {
    expect(isTrainingProfile({ training: true })).toBe(true);
    expect(isTrainingProfile({ training: false })).toBe(false);
    expect(isTrainingProfile({})).toBe(false);
    expect(isTrainingProfile(null)).toBe(false);
  });

  it('shows nothing for a real account', () => {
    const tree = render(<TrainingBanner active={false}><Text>screen</Text></TrainingBanner>);
    expect(tree.root.findAllByProps({ testID: 'training-banner' })).toHaveLength(0);
    expect(tree.root.findByType(Text).props.children).toBe('screen');
  });

  it('shows the banner and gives the screens no top inset', () => {
    const tree = render(<TrainingBanner active><InsetProbe /></TrainingBanner>);
    const banner = tree.root.findAllByProps({ testID: 'training-banner' }).filter((n) => typeof n.type === 'string' || n.type);
    expect(banner.length).toBeGreaterThan(0);
    const texts = tree.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('training_banner_title');
    expect(tree.root.findByProps({ testID: 'probe' }).props.children).toBe('0');
  });
});
