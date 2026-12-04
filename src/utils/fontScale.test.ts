import { Text, TextInput } from 'react-native';
import { applyFontScaleLimit, MAX_FONT_SIZE_MULTIPLIER } from './fontScale';

describe('applyFontScaleLimit', () => {
  it('caps the font scaling of every Text and TextInput, keeping other defaults', () => {
    (Text as any).defaultProps = { selectable: false };
    applyFontScaleLimit();
    expect((Text as any).defaultProps).toEqual({ selectable: false, maxFontSizeMultiplier: MAX_FONT_SIZE_MULTIPLIER });
    expect((TextInput as any).defaultProps.maxFontSizeMultiplier).toBe(MAX_FONT_SIZE_MULTIPLIER);
  });
});
