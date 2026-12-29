import React from 'react';
import renderer, { act } from 'react-test-renderer';

// React 19: the test renderer renders inside act() (otherwise nothing is rendered yet)
function render(element: React.ReactElement) {
  let tree: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(element);
  });
  return tree!;
}
import IssueList from './IssuesList';

jest.mock('../../../services/shared/SyncService', () => ({
  syncServiceInstance: { syncAll: jest.fn().mockResolvedValue(undefined), onSyncFinished: jest.fn(() => () => undefined) },
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: jest.fn(),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

jest.mock('react-redux', () => ({
  useSelector: jest.fn(),
}));

jest.mock('../../../hooks/issues/useIssue', () => ({
  useIssue: jest.fn(),
}));

jest.mock('../../../hooks/issues/useIssueStatus', () => ({
  useIssueStatus: jest.fn(),
}));

jest.mock('./IssueList.style', () => ({
  styles: () => ({ container: { flex: 1, backgroundColor: 'white' } }),
}));

const mockIssue = ({
  id = '1',
  assignee,
  reporter,
  status,
  tracking_code = 'TC-001',
  description = 'Test issue',
  issue_type = { id: '1', name: 'Complaint' },
  citizen = { name: 'John Doe' },
  created_date = '2025-01-01',
}) => ({ id, assignee, reporter, status, tracking_code, description, issue_type, citizen, created_date });

const statusObject = { id: '1', name: 'Open', final_status: false, rejected_status: false };

describe('IssueList', () => {
  const mockUseSelector = jest.fn();
  const mockUseIssue = jest.fn();
  const mockUseIssueStatus = jest.fn();

  const session = { user_id: 'user-1' };
  const profile = { user: { name: 'Current User' } };

  beforeEach(() => {
    jest.clearAllMocks();

    const { useSelector } = require('react-redux');
    const { useIssue } = require('../../../hooks/issues/useIssue');
    const { useIssueStatus } = require('../../../hooks/issues/useIssueStatus');

    useSelector.mockImplementation(mockUseSelector);
    useIssue.mockImplementation(mockUseIssue);
    useIssueStatus.mockImplementation(mockUseIssueStatus);

    mockUseSelector.mockReturnValue({
      session,
      profile,
    });

    mockUseIssue.mockReturnValue({
      fetchMoreReporterIssueList: jest.fn(),
      fetchMoreAssigneeIssueList: jest.fn(),
      fetchMoreResolvedIssueList: jest.fn(),
      loading: false,
    });

    mockUseIssueStatus.mockReturnValue({
      issueStatusList: [statusObject],
      getStatusById: jest.fn().mockReturnValue(statusObject),
    });
  });

  it('renders without crashing when no lists provided', () => {
    const { useIssue } = require('../../../hooks/issues/useIssue');
    useIssue.mockImplementation(() => ({
      fetchMoreReporterIssueList: jest.fn(),
      fetchMoreAssigneeIssueList: jest.fn(),
      fetchMoreResolvedIssueList: jest.fn(),
      loading: false,
    }));

    // No snapshot: the pull-to-refresh control of the list cannot be serialised by the test renderer
    const tree = render(<IssueList />);
    expect(tree.root.findAllByType(require('./containers').default)).toHaveLength(1);
  });

  it('renders with empty arrays', () => {
    const tree = render(<IssueList assigneeIssueList={[]} reporterIssueList={[]} />);
    const view = tree.root.findByType(require('./containers').default);
    expect(view.props.assigneeIssueList).toEqual([]);
    expect(view.props.reporterIssueList).toEqual([]);
  });

  it('uses the controls of the screen that shows the lists (pages land in the lists shown)', () => {
    const { useIssue } = require('../../../hooks/issues/useIssue');
    const fetchMoreReporterIssueList = jest.fn();
    const controls = { fetchMoreReporterIssueList, fetchMoreAssigneeIssueList: jest.fn(), fetchMoreResolvedIssueList: jest.fn(), loading: false };
    const tree = render(<IssueList assigneeIssueList={[]} reporterIssueList={[]} issueControls={controls} />);
    expect(tree.root.findByType(require('./containers').default).props.fetchMoreReporterIssueList).toBe(fetchMoreReporterIssueList);
    expect(useIssue).toHaveBeenLastCalledWith(false);
  });

  it('resolves string assignee matching session user_id to object', () => {
    const assigneeIssueList = [
      mockIssue({ id: '1', assignee: 'user-1', reporter: { id: 'other' }, status: statusObject }),
    ];

    render(
      <IssueList assigneeIssueList={assigneeIssueList} reporterIssueList={[]} />
    );

    expect(assigneeIssueList[0].assignee).toEqual({ id: 'user-1', name: 'Current User' });
  });

  it('resolves string reporter matching session user_id to object', () => {
    const reporterIssueList = [
      mockIssue({ id: '1', assignee: { id: 'other' }, reporter: 'user-1', status: statusObject }),
    ];

    render(
      <IssueList assigneeIssueList={[]} reporterIssueList={reporterIssueList} />
    );

    expect(reporterIssueList[0].reporter).toEqual({ id: 'user-1', name: 'Current User' });
  });

  it('resolves string status via getStatusById', () => {
    const assigneeIssueList = [
      mockIssue({ id: '1', assignee: { id: 'other' }, reporter: { id: 'other' }, status: 'status-1' }),
    ];

    render(
      <IssueList assigneeIssueList={assigneeIssueList} reporterIssueList={[]} />
    );

    expect(assigneeIssueList[0].status).toEqual(statusObject);
  });

  it('passes loading state to IssueListView', () => {
    const { useIssue } = require('../../../hooks/issues/useIssue');
    useIssue.mockImplementation(() => ({
      fetchMoreReporterIssueList: jest.fn(),
      fetchMoreAssigneeIssueList: jest.fn(),
      fetchMoreResolvedIssueList: jest.fn(),
      loading: true,
    }));

    const tree = render(<IssueList assigneeIssueList={[]} reporterIssueList={[]} />);
    const root = tree.root;

    const issueListView = root.findByProps({ issueListLoading: true });
    expect(issueListView).toBeDefined();
  });
});
