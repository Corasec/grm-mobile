import React from 'react';
import { Keyboard, Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import DismissKeyboard from './DismissKeyboard';

describe('tap outside the fields', () => {
  it('hides the keyboard; a button inside still works', () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    const onPress = jest.fn();
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <DismissKeyboard>
          <Text>Étape</Text>
          <TouchableOpacity testID="submit" onPress={onPress}><Text>Soumettre</Text></TouchableOpacity>
        </DismissKeyboard>
      );
    });
    act(() => tree!.root.findByProps({ testID: 'dismiss-keyboard' }).props.onPress());
    expect(dismiss).toHaveBeenCalledTimes(1);
    act(() => tree!.root.findAllByProps({ testID: 'submit' })[0].props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
