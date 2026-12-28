import React from 'react';
import { BackHandler } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { useBackHandler } from './useBackHandler';

function Screen({ onBack }: { onBack: () => boolean }) {
  useBackHandler(onBack);
  return null;
}

describe('useBackHandler', () => {
  it('registers the handler and removes it with the subscription when the screen closes', () => {
    const remove = jest.fn();
    const add = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove } as any);
    const onBack = jest.fn(() => true);
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<Screen onBack={onBack} />);
    });
    expect(add).toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    expect((add.mock.calls[0][1] as () => boolean)()).toBe(true);
    expect(onBack).toHaveBeenCalled();
    expect(() => act(() => tree!.unmount())).not.toThrow();
    expect(remove).toHaveBeenCalledTimes(1);
    add.mockRestore();
  });
});
