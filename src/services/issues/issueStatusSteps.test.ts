import { acceptedStatusId, pushWithStatusSteps, refusedForStep } from './issueStatusSteps';

const statuses = [
  { id: '1', initial_status: true, open_status: true },
  { id: '2', open_status: true },
  { id: '3', final_status: true },
  { id: '4', rejected_status: true },
];
const refusal = (field: string) => ({ response: { status: 400, data: { [field]: ['Étape non permise'] } } });

it('finds the accepted status and the refusals due to a missing acceptance', () => {
  expect(acceptedStatusId(statuses)).toBe('2');
  expect(acceptedStatusId([])).toBeNull();
  expect(refusedForStep(refusal('status'))).toBe(true);
  expect(refusedForStep(refusal('escalate_flag'))).toBe(true);
  expect(refusedForStep(refusal('reject_reason'))).toBe(false);
  expect(refusedForStep({ message: 'Network Error' })).toBe(false);
});

it('accepted then resolved offline: the acceptance is sent first, then the resolution', async () => {
  const sent: string[] = [];
  let accepted = false;
  const send = jest.fn(async (raw: any) => {
    if (!accepted) throw refusal('status');
    sent.push(`issue ${raw.id} status ${raw.status}`);
  });
  const sendStatusOnly = jest.fn(async (id: string, statusId: string) => {
    accepted = true;
    sent.push(`issue ${id} status ${statusId}`);
  });
  await pushWithStatusSteps({ id: 256, status: '3' }, send, sendStatusOnly, async () => statuses);
  expect(sent).toEqual(['issue 256 status 2', 'issue 256 status 3']);
});

it('other refusals and network errors are passed on, without sending anything else', async () => {
  const sendStatusOnly = jest.fn();
  await expect(
    pushWithStatusSteps({ id: 1, status: '3' }, async () => { throw { message: 'Network Error' }; }, sendStatusOnly, async () => statuses)
  ).rejects.toEqual({ message: 'Network Error' });
  await expect(
    pushWithStatusSteps({ id: 1, status: '3' }, async () => { throw refusal('reject_reason'); }, sendStatusOnly, async () => statuses)
  ).rejects.toEqual(refusal('reject_reason'));
  expect(sendStatusOnly).not.toHaveBeenCalled();
});

it('keeps the first refusal when the acceptance is refused too (issue closed meanwhile)', async () => {
  const first = refusal('status');
  const send = jest.fn(async () => { throw first; });
  await expect(
    pushWithStatusSteps({ id: 1, status: '3' }, send, async () => { throw refusal('status'); }, async () => statuses)
  ).rejects.toBe(first);
  expect(send).toHaveBeenCalledTimes(1);
});
