import { useEffect, useState } from 'react';
import { AttentionState, getAttentionState, subscribeAttention } from '../services/attentionService';
import { attentionCount } from '../utils/attention';

/** "To handle" list of the account, kept up to date after each synchronisation. */
export function useAttention(): AttentionState & { count: number } {
  const [state, setState] = useState<AttentionState>(getAttentionState());
  useEffect(() => subscribeAttention(setState), []);
  return { ...state, count: attentionCount(state.attention, state.unreadReminders) };
}
