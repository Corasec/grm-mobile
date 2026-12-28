import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ AntDesign: () => null, Feather: () => null }));
jest.mock('../../../../translations/i18n', () => ({ i18n: { t: (key: string) => key } }));
jest.mock('../../../../components/Tooltip/Tooltip', () => () => null);

import ActionButton from './ActionButton';

function render(isEnabled: boolean, onShowDialog: () => void) {
  let tree: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<ActionButton label="reject_issue" onShowDialog={onShowDialog} isEnabled={isEnabled} />);
  });
  return tree!;
}

describe('ActionButton', () => {
  it('shows the arrow icon that exists in the icon set', () => {
    const glyphs = require('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/AntDesign.json');
    const source = require('fs').readFileSync(require.resolve('./ActionButton.tsx'), 'utf8');
    const name = /name="([^"]+)"/.exec(source)![1];
    expect(glyphs[name]).toBeDefined();
  });

  it('cannot be pressed when the action is not available', () => {
    const tree = render(false, jest.fn());
    const touch = tree.root.findAllByProps({ testID: 'action-button' }).find((n) => n.props.disabled !== undefined);
    expect(touch!.props.disabled).toBe(true);
  });

  it('opens the dialog when available', () => {
    const onShowDialog = jest.fn();
    const tree = render(true, onShowDialog);
    const touch = tree.root.findAllByProps({ testID: 'action-button' }).find((n) => n.props.disabled !== undefined);
    expect(touch!.props.disabled).toBe(false);
    touch!.props.onPress();
    expect(onShowDialog).toHaveBeenCalled();
  });
});
