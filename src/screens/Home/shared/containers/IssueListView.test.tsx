import React from 'react';
import renderer, { act } from 'react-test-renderer';
import IssueListView from './IssueListView';

jest.mock('../../../../services/shared/SyncService', () => ({
  syncServiceInstance: {
    syncAll: jest.fn().mockResolvedValue(undefined),
    onSyncFinished: jest.fn(() => () => undefined),
    getIssueRefusalByTrackingCode: jest.fn((code) => (code === 'R' ? { message: 'Lieu interdit' } : null)),
  },
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: jest.fn(),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));

jest.mock('../../../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));

jest.mock('../../../../translations/i18n', () => ({
  i18n: {
    t: (key, params) => {
      const map = {
        label_reference: 'Ref',
        days_ago: 'days ago',
        status_label: 'Status',
        reported: 'Reported',
        assigned: 'Assigned',
        resolved: 'Resolved',
        no_results: 'No results found',
      };
      if (key === 'issue_refused_by_server') return `Refused: ${params.message}`;
      return map[key] || key;
    },
  },
}));

jest.mock('../../../../store/ducks/authentication.duck', () => ({
  getSessionData: jest.fn().mockResolvedValue({ user_id: 'user-1' }),
}));

jest.mock('../../../../utils/colors', () => ({
  colors: {
    inProgress: '#FFA500',
    primary: '#007AFF',
    secondary: '#8E8E93',
    disabled: '#E5E5E5',
    white: '#FFFFFF',
    lightgray: '#D1D1D6',
  },
}));

jest.mock('moment', () => {
  const mockMoment = (date) => ({
    format: (fmt) => {
      if (date === '2025-01-01') return '01-Jan-2025';
      return '01-Jan-2025';
    },
    diff: () => 10,
  });
  mockMoment.fn = jest.fn().mockReturnValue(mockMoment());
  return mockMoment;
});

const makeIssue = (overrides = {}) => ({
  id: '1',
  tracking_code: 'TC-001',
  description: 'Test description',
  issue_type: { id: '1', name: 'Complaint' },
  citizen: { name: 'John Doe' },
  created_date: '2025-01-01',
  updated_date: '2025-01-15',
  assignee: { id: 'user-1', name: 'Assignee' },
  reporter: { id: 'user-2', name: 'Reporter' },
  status: { id: '1', name: 'Open', final_status: false, rejected_status: false },
  ...overrides,
});

const statuses = [
  { id: '1', name: 'Open', final_status: false, rejected_status: false },
  { id: '2', name: 'Closed', final_status: true, rejected_status: false },
  { id: '3', name: 'Rejected', final_status: false, rejected_status: true },
];


function render(props) {
  let tree;
  act(() => {
    tree = renderer.create(<IssueListView {...props} />);
  });
  return tree;
}

const defaultProps = {
  fetchMoreReporterIssueList: jest.fn().mockResolvedValue(undefined),
  fetchMoreAssigneeIssueList: jest.fn().mockResolvedValue(undefined),
  fetchMoreResolvedIssueList: jest.fn().mockResolvedValue(undefined),
  assigneeIssueList: [],
  reporterIssueList: [],
  statuses,
  issueListLoading: false,
};

describe('IssueListView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    // No snapshot: the pull-to-refresh control of the list cannot be serialised by the test renderer
    const tree = render(defaultProps);
    expect(tree.root.findByProps({ bounces: true }).props.onRefresh).toEqual(expect.any(Function));
  });

  it('synchronises when the list is pulled down', async () => {
    const { syncServiceInstance } = require('../../../../services/shared/SyncService');
    const tree = render(defaultProps);
    await act(async () => {
      await tree.root.findByProps({ bounces: true }).props.onRefresh();
    });
    expect(syncServiceInstance.syncAll).toHaveBeenCalledTimes(1);
  });

  it('shows empty state when no issues', () => {
    const tree = render(defaultProps);
    const instance = tree.root;
    const emptyText = instance.findByProps({ children: 'No results found' });
    expect(emptyText).toBeDefined();
  });

  it('shows a loading indicator instead of the empty state while loading', () => {
    const tree = render({ ...defaultProps, issueListLoading: true });

    expect(tree.root.findAllByProps({ children: 'No results found' })).toHaveLength(0);
    expect(tree.root.findAllByType(require('react-native').ActivityIndicator).length).toBeGreaterThanOrEqual(1);
  });

  it('renders reported issues when status is reported', () => {
    const reporterIssueList = [makeIssue({ id: '1' }), makeIssue({ id: '2' })];
    const props = { ...defaultProps, reporterIssueList };

    const tree = render(props);

    const reportButtons = tree.root.findAllByProps({ value: 'reported' });
    expect(reportButtons.length).toBeGreaterThanOrEqual(1);
  });

  it('renders assigned toggle button', () => {
    const tree = render(defaultProps);

    const assignedButton = tree.root.findByProps({ value: 'assigned' });
    expect(assignedButton).toBeDefined();
  });

  it('renders resolved toggle button', () => {
    const tree = render(defaultProps);

    const resolvedButton = tree.root.findByProps({ value: 'resolved' });
    expect(resolvedButton).toBeDefined();
  });

  it('shows activity indicator when loading', () => {
    const props = { ...defaultProps, issueListLoading: true, reporterIssueList: [makeIssue()] };

    const tree = render(props);

    const activityIndicator = tree.root.findAllByProps({ size: 'small' });
    expect(activityIndicator.length).toBeGreaterThanOrEqual(1);
  });

  it('passes issue list data to FlatList', () => {
    const issues = [makeIssue({ id: '1' }), makeIssue({ id: '2' })];
    const props = { ...defaultProps, reporterIssueList: issues };

    const tree = render(props);

    const flatList = tree.root.findByProps({ bounces: true });
    expect(flatList.props.data).toHaveLength(2);
  });

  it('navigates to IssueDetailTabs on item press', () => {
    const navigateMock = jest.fn();
    const { useNavigation } = require('@react-navigation/native');
    useNavigation.mockReturnValue({ navigate: navigateMock });

    const issues = [makeIssue({ id: '1' })];
    const props = { ...defaultProps, reporterIssueList: issues };

    const tree = render(props);

    const touchables = tree.root.findAllByProps({ onPress: expect.any(Function) });
    const itemTouchable = touchables.find(
      (el) => el.props.onPress && !el.props.value
    );

    if (itemTouchable) {
      itemTouchable.props.onPress();
      expect(navigateMock).toHaveBeenCalledWith('IssueDetailTabs', {
        item: expect.objectContaining({ id: '1' }),
        updateIssue: expect.any(Function),
        merge: true,
      });
    }
  });

  it('marks an issue not assigned yet, and one not sent yet', () => {
    const reporterIssueList = [
      makeIssue({ id: '1', tracking_code: 'A', assignee: null }),
      makeIssue({ id: '2', tracking_code: 'B', assignee: null, pending_upload: true }),
      makeIssue({ id: '3', tracking_code: 'C' }),
    ];
    const tree = render({ ...defaultProps, reporterIssueList });
    expect(tree.root.findAllByProps({ testID: 'issue-not-assigned' }).filter((n) => typeof n.type === 'string')).toHaveLength(1);
    expect(tree.root.findAllByProps({ testID: 'issue-pending-upload' }).filter((n) => typeof n.type === 'string')).toHaveLength(1);
  });

  it('shows why the server refused an issue not sent yet', () => {
    const reporterIssueList = [makeIssue({ id: '4', tracking_code: 'R', assignee: null, pending_upload: true })];
    const tree = render({ ...defaultProps, reporterIssueList });
    const marker = tree.root.findAllByProps({ testID: 'issue-pending-upload' }).filter((n) => typeof n.type === 'string')[0];
    expect(marker.props.children).toBe('Refused: Lieu interdit');
  });

  it('lists the issues to handle first, the closed ones at the bottom, by last activity then by intake date', async () => {
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    await AsyncStorage.clear();
    const reporterIssueList = [
      makeIssue({ id: 'closed', status: statuses[1], intake_date: '2025-03-01', updated_date: '2025-03-02' }),
      makeIssue({ id: 'old-worked', intake_date: '2025-01-01', updated_date: '2025-03-10' }),
      makeIssue({ id: 'new', intake_date: '2025-02-01', updated_date: '2025-02-01' }),
      makeIssue({ id: 'rejected', status: statuses[2], intake_date: '2025-01-05', updated_date: '2025-01-05' }),
    ];
    let tree;
    await act(async () => {
      tree = renderer.create(<IssueListView {...defaultProps} reporterIssueList={reporterIssueList} />);
    });
    const ids = () => tree.root.findByProps({ bounces: true }).props.data.map((i) => i.id);
    expect(ids()).toEqual(['old-worked', 'new', 'closed', 'rejected']);

    await act(async () => {
      tree.root.findAllByProps({ testID: 'issue-order-intake' })[0].props.onPress();
    });
    expect(ids()).toEqual(['new', 'old-worked', 'closed', 'rejected']);
    expect(await AsyncStorage.getItem('issue-list-order')).toBe('intake');
  });
});
