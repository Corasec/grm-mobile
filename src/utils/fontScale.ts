import { Text, TextInput } from 'react-native';

/**
 * Largest text enlargement allowed from the phone's font size setting.
 * 1.3 keeps text readable for people who raised it, without pushing buttons
 * off screen. (The separate "screen zoom" setting changes the display density:
 * an app cannot cap it, so screens must scroll anyway.)
 */
export const MAX_FONT_SIZE_MULTIPLIER = 1.3;

type WithDefaults = { defaultProps?: Record<string, unknown> };

export function applyFontScaleLimit(max: number = MAX_FONT_SIZE_MULTIPLIER): void {
  for (const component of [Text, TextInput] as unknown as WithDefaults[]) {
    component.defaultProps = { ...(component.defaultProps ?? {}), maxFontSizeMultiplier: max };
  }
}
