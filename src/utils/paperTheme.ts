import { MD2LightTheme } from 'react-native-paper';

/**
 * Theme of react-native-paper 5 in the style of version 4 (Material Design 2): the screens keep the
 * look they had (buttons, dialogs, fields), the components set their eMGP colors themselves.
 */
export const paperTheme = {
  ...MD2LightTheme,
  colors: {
    ...MD2LightTheme.colors,
  },
};
