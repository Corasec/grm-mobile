// An action confirmed once is saved once: never again when the issue changes afterwards (its own
// saving, the synchronisation) nor on a second tap while it is being saved.
const mockCaptured: Record<string, any> = {};
jest.mock('../components/AcceptDialog', () => (props: any) => { mockCaptured.accept = props; return null; });
jest.mock('../components/RecordStepsDialog', () => (props: any) => { mockCaptured.steps = props; return null; });
jest.mock('../components/ActionButton', () => (props: any) => { mockCaptured[`button:${props.label}`] = props; return null; });
jest.mock('../components/AppealDialog', () => () => null);
jest.mock('../components/EscalateDialog', () => () => null);
jest.mock('../components/RatingDialog', () => () => null);
jest.mock('../components/RecordResolutionDialog', () => () => null);
jest.mock('../components/RejectDialog', () => () => null);
jest.mock('../../../../translations/i18n', () => ({ i18n: { t: (key: string) => key, translate: (key: string) => key } }));
jest.mock('../../../../utils/utils', () => ({
  showToast: jest.fn(),
  compareIdsEquivalence: (a: any, b: any) => String(a) === String(b),
}));
jest.mock('../../../../hooks/issues/useIssueAttachments', () => ({ useIssueAttachments: () => ({ createAttachment: jest.fn() }) }));
const mockCreateIssueComment = jest.fn(async () => undefined);
jest.mock('../../../../hooks/issues/useIssueComments', () => ({ useIssueComments: () => ({ createIssueComment: mockCreateIssueComment }) }));
jest.mock('react-redux', () => ({ useDispatch: () => jest.fn() }));
jest.mock('../../../../utils/account', () => ({ canProcessIssues: () => true }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import Content from './Content';

const statuses = [
  { id: 1, name: 'Enregistrée', initial_status: true },
  { id: 2, name: 'Acceptée', open_status: true },
  { id: 3, name: 'Rejetée', rejected_status: true },
  { id: 4, name: 'Résolue', final_status: true },
];
const getStatus = (flag: string) => statuses.find((s: any) => s[flag]);
const session = { user_id: 7 };
const profile = { user: { name: 'Agent' } };
const base = { id: '12', tracking_code: 'A1', status: statuses[0], assignee: { id: 7 }, reporter: { id: 3 }, citizen: null };

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

function render(updateIssue: jest.Mock, issue: any = base) {
  let tree: any;
  act(() => {
    tree = renderer.create(
      <Content session={session} profile={profile} currentIssue={issue} navigation={{ navigate: jest.fn() }}
        loading={false} statuses={statuses} updateIssue={updateIssue} getStatus={getStatus} />
    );
  });
  return tree;
}

describe('IssueActions: one confirmation, one saving', () => {
  beforeEach(() => mockCreateIssueComment.mockClear());

  it('accepting saves the status and the step once, even when the issue changes afterwards', async () => {
    const updateIssue = jest.fn(async () => undefined);
    const tree = render(updateIssue);
    act(() => mockCaptured['button:accept_issue'].onShowDialog());
    await act(async () => { mockCaptured.accept.onSubmit(); mockCaptured.accept.onSubmit(); });
    await flush();
    expect(updateIssue).toHaveBeenCalledTimes(1);
    expect(mockCreateIssueComment).toHaveBeenCalledTimes(1);

    // The saved issue comes back (live record, synchronisation) while the dialog is still open
    act(() => {
      tree.update(
        <Content session={session} profile={profile} currentIssue={{ ...base, status: statuses[1], updated_date: 'x' }}
          navigation={{ navigate: jest.fn() }} loading={false} statuses={statuses} updateIssue={updateIssue} getStatus={getStatus} />
      );
    });
    await flush();
    expect(updateIssue).toHaveBeenCalledTimes(1);
    expect(mockCreateIssueComment).toHaveBeenCalledTimes(1);
  });

  it('a step: only the step is saved (not the issue), a tap while it is being saved is ignored', async () => {
    let release: () => void = () => undefined;
    mockCreateIssueComment.mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)));
    const updateIssue = jest.fn(async () => undefined);
    render(updateIssue, { ...base, status: statuses[1] });
    act(() => mockCaptured['button:record_steps_taken'].onShowDialog());
    act(() => mockCaptured.steps.onChangeComment('Visite'));
    await act(async () => { mockCaptured.steps.onSubmit(); });
    await flush();
    await act(async () => { mockCaptured.steps.onSubmit(); });
    await flush();
    release();
    await flush();
    expect(updateIssue).not.toHaveBeenCalled();
    expect(mockCreateIssueComment).toHaveBeenCalledTimes(1);

    // Once saved, a new step can be recorded
    act(() => mockCaptured.steps.onChangeComment('Deuxième visite'));
    await act(async () => { mockCaptured.steps.onSubmit(); });
    await flush();
    expect(mockCreateIssueComment).toHaveBeenCalledTimes(2);
  });
});
