import React from 'react';
import renderer, { act } from 'react-test-renderer';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('react-redux', () => ({ useSelector: (select: any) => select({ get: () => ({ toObject: () => ({ session: { user_id: 7 } }) }) }) }));
jest.mock('../../../translations/i18n', () => ({ i18n: { t: (key: string) => key } }));
jest.mock('../../../hooks/issues/useIssueTypes', () => ({ useIssueTypes: () => ({ issueTypesList: [{ id: 1, name: 'Plainte' }] }) }));
jest.mock('../../../hooks/issues/useIssueCategories', () => ({ useIssueCategories: () => ({ issueCategoriesList: [{ id: 10, name: 'Foncier' }] }) }));
jest.mock('../../../hooks/issues/useIssueAges', () => ({ useIssueAges: () => ({ issueAgesList: [{ id: 3, name: '30 - 44 ans' }] }) }));
jest.mock('../../../hooks/issues/useIssueStatus', () => ({
  useIssueStatus: () => ({ issueStatusList: [{ id: 2, name: 'Acceptée' }, { id: 3, name: 'Résolue', final_status: true }] }),
}));
const mockIssues = [
  { id: 'a', status: { id: 2 }, assignee: { id: 7 }, issue_type: { id: 1 }, category: { id: 10 }, deadline: '2020-01-01', intake_date: new Date().toISOString(), citizen: { age_group: 3, gender: 'female' } },
  { id: 'b', status: { id: 3 }, assignee: { id: 7 }, issue_type: { id: 1 }, category: null, intake_date: new Date().toISOString(), citizen: null },
];
jest.mock('../../../hooks/issues/useIssue', () => ({ useIssue: () => ({ assigneeIssueList: mockIssues, reporterIssueList: [mockIssues[0]] }) }));

import Statistics from './Statistics';

const find = (tree: any, id: string) => tree.root.findAll((n: any) => n.props.testID === id && typeof n.type !== 'string')[0];
const texts = (tree: any) => tree.root.findAll((n: any) => n.type === 'Text').map((n: any) => [].concat(n.props.children).join(''));

it('shows the workload, the distribution, and the profile on demand', async () => {
  let tree: any;
  await act(async () => {
    tree = renderer.create(<Statistics />);
  });
  const shown = texts(tree);
  // followed 2 (the same issue in both lists counted once), to handle 1, late 1, closed 1
  expect(shown.filter((t: string) => ['2', '1'].includes(t)).length).toBeGreaterThanOrEqual(4);
  expect(find(tree, 'stats-row-late')).toBeTruthy();
  expect(find(tree, 'stats-row-__unknown__')).toBeTruthy(); // category not given
  expect(shown.some((t: string) => t.includes('Foncier'))).toBe(true);
  expect(shown.some((t: string) => t.includes('30 - 44 ans'))).toBe(false); // profile folded

  await act(async () => find(tree, 'stats-profile-toggle').props.onPress());
  expect(texts(tree).some((t: string) => t.includes('30 - 44 ans'))).toBe(true);

  await act(async () => find(tree, 'stats-to-handle').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('Attention');
});
