/**
 * Discreet mark of what is saved on the phone but not on the server yet (sent in the background),
 * next to a date: a small clock; red when the server refused it (a tap gives the reason).
 * Never over the text of a step or an issue.
 */
import React from 'react';
import { TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { i18n } from '../../translations/i18n';
import { showToast } from '../../utils/utils';

export const PENDING_COLOR = '#b26a00';
export const REFUSED_COLOR = '#b00020';

type Props = {
  pending?: boolean;
  /** Explanation of the server when it refused (see utils/syncRefusals) */
  refusalText?: string | null;
  size?: number;
};

export default function SendStateIcon({ pending, refusalText, size = 14 }: Props) {
  if (!pending && !refusalText) return null;
  const refused = !!refusalText;
  const label = refused ? (refusalText as string) : i18n.t('pending_upload_short');
  return (
    <TouchableOpacity
      testID={refused ? 'send-state-refused' : 'send-state-pending'}
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      onPress={() => showToast(label)}
      style={{ marginLeft: 6 }}
    >
      <MaterialCommunityIcons
        name={refused ? 'alert-circle-outline' : 'clock-outline'}
        size={size}
        color={refused ? REFUSED_COLOR : PENDING_COLOR}
      />
    </TouchableOpacity>
  );
}
