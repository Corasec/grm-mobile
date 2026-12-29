/**
 * Status steps done offline. The phone keeps the last state of an issue only: accepted then
 * resolved (or accepted then escalated) offline is sent as one change, from "received" straight to
 * "resolved", which the server refuses (an issue is resolved or escalated once accepted). Then the
 * acceptance is sent first and the change again.
 */
import { refusedField } from '../shared/syncErrors';

type StatusRow = { id: string | number; initial_status?: boolean; open_status?: boolean; final_status?: boolean; rejected_status?: boolean };

const statusIdOf = (raw: any): string | null => {
  const status = raw?.status;
  if (status == null) return null;
  return String(typeof status === 'object' ? status.id : status).replace(/"/g, '');
};

/** The "accepted" status: open, neither initial nor closing. */
export function acceptedStatusId(statuses: StatusRow[]): string | null {
  const accepted = statuses.find((s) => s.open_status && !s.initial_status && !s.final_status && !s.rejected_status);
  return accepted ? String(accepted.id) : null;
}

/** Refused because the issue is not accepted on the server yet (status or escalation). */
export function refusedForStep(error: any): boolean {
  if (error?.response?.status !== 400) return false;
  const field = refusedField(error);
  return field === 'status' || field === 'escalate_flag';
}

/**
 * Sends an issue changed on the phone; when the server refuses it for a missing acceptance, sends
 * the acceptance first, then the change again. Other refusals are passed on (see SyncService).
 */
export async function pushWithStatusSteps(
  raw: any,
  send: (raw: any) => Promise<void>,
  sendStatusOnly: (id: string, statusId: string) => Promise<unknown>,
  loadStatuses: () => Promise<StatusRow[]>
): Promise<void> {
  try {
    await send(raw);
  } catch (error) {
    if (!refusedForStep(error)) throw error;
    const accepted = acceptedStatusId(await loadStatuses().catch(() => []));
    if (!accepted || accepted === statusIdOf(raw)) throw error;
    // The acceptance refused too (issue rejected or closed meanwhile): the first refusal is kept
    try {
      await sendStatusOnly(String(raw.id), accepted);
    } catch {
      throw error;
    }
    await send(raw);
  }
}
