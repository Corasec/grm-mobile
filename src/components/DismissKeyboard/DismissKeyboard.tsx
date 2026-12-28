/**
 * A tap outside the text fields hides the keyboard (as on the login and issue entry screens);
 * buttons, attachments and fields inside keep working.
 */
import React from 'react';
import { Keyboard, TouchableWithoutFeedback, View } from 'react-native';

export default function DismissKeyboard({ children }: { children: React.ReactNode }) {
  return (
    <TouchableWithoutFeedback testID="dismiss-keyboard" onPress={Keyboard.dismiss} accessible={false}>
      <View>{children}</View>
    </TouchableWithoutFeedback>
  );
}
