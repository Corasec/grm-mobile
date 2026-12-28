import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  Text,
  StatusBar,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { syncServiceInstance } from '../../../../services/shared/SyncService';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ToggleButton } from 'react-native-paper';
import { colors } from '../../../../utils/colors';
import { i18n } from '../../../../translations/i18n';
import ListHeader from '../components/ListHeader';
import moment from 'moment';
import { getSessionData } from '../../../../store/ducks/authentication.duck';
import { Issue } from '../../../../models/issues/Issue';
import { IssueStatus } from '../../../../models/issues/IssueStatus';
import { hasAssignee } from '../../../../utils/reportedIssues';
import { pendingUploadText } from '../../../../utils/syncRefusals';
import {
  closedStatusIds,
  DEFAULT_ISSUE_ORDER,
  IssueOrderMode,
  latestChildTimes,
  loadIssueOrder,
  orderIssues,
  saveIssueOrder,
} from '../../../../utils/issueOrder';
import { databaseServiceInstance } from '../../../../utils/storageManager';
import { TABLE_NAMES } from '../../../../migrations/tableName';

const ORDER_MODES: IssueOrderMode[] = ['activity', 'intake'];

function IssueListView({
  fetchMoreAssigneeIssueList,
  fetchMoreReporterIssueList,
  fetchMoreResolvedIssueList,
  assigneeIssueList,
  reporterIssueList,
  statuses,
  issueListLoading,
  availableTabs = ['reported', 'assigned', 'resolved'],
}: {
  fetchMoreReporterIssueList: (completeList?: Issue[]) => Promise<void>;
  fetchMoreAssigneeIssueList: (completeList?: Issue[]) => Promise<void>;
  fetchMoreResolvedIssueList: (completeList?: Issue[]) => Promise<void>;
  assigneeIssueList: Issue[];
  reporterIssueList: Issue[];
  statuses: IssueStatus[];
  issueListLoading: boolean;
  // Facilitators only see the "reported" tab (see utils/account.ts)
  availableTabs?: Array<'reported' | 'assigned' | 'resolved'>;
}) {
  const navigation = useNavigation();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await syncServiceInstance.syncAll();
    } catch (error) {
      // offline: the lists stay as they are
    } finally {
      setRefreshing(false);
    }
  };
  const [selectedId, setSelectedId] = useState(null);
  const [status, setStatus] = useState<'reported' | 'assigned' | 'resolved'>('reported');
  const [displayedIssues, setDisplayedIssues] = useState<Issue[]>([]);
  const [userId, setUserId] = useState(null);
  const [currentDate, setCurrentDate] = useState(moment());
  const [isListReady, setIsListReady] = useState(false);
  const issuesListRef = useRef(null);
  const [issueListHeight, setIssueListHeight] = useState(0);

  // Order of the lists (utils/issueOrder): to handle first, resolved/rejected at the bottom
  const [order, setOrder] = useState<IssueOrderMode>(DEFAULT_ISSUE_ORDER);
  const [childTimes, setChildTimes] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    loadIssueOrder().then(setOrder);
  }, []);
  const chooseOrder = (mode: IssueOrderMode) => {
    setOrder(mode);
    saveIssueOrder(mode);
    issuesListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
  };
  const refreshChildTimes = useCallback(() => {
    latestChildTimes(databaseServiceInstance.database, [TABLE_NAMES.issueComment, TABLE_NAMES.issueAttachment])
      .then(setChildTimes)
      .catch(() => undefined);
  }, []);
  // Back on the lists (after a step, a comment...) and when the lists change
  useFocusEffect(refreshChildTimes);
  useEffect(refreshChildTimes, [assigneeIssueList, reporterIssueList]);

  useEffect(() => {
    if (issuesListRef.current) setIsListReady(true);
  }, [issuesListRef.current]);

  useEffect(() => {
    getSessionData().then((sessionData) => {
      setUserId(sessionData?.user_id ?? null);
    });
  }, []);

  useEffect(() => {
    let filteredIssues: Issue[] = [];
    switch (status) {
      case 'assigned':
        filteredIssues = assigneeIssueList ?? [];
        break;
      case 'reported':
        filteredIssues = reporterIssueList ?? [];
        break;
      case 'resolved':
        const resolvedStatus = statuses.find((el) => el.final_status === true);
        const rejectedStatus = statuses.find((el) => el.rejected_status === true);
        filteredIssues = assigneeIssueList ? [
          ...assigneeIssueList.filter(
            (issue) =>
              issue.assignee &&
              (issue.assignee.id === userId ||
                issue.assignee === userId ||
                String(issue.assignee.id) === String(userId) ||
                String(issue.assignee) === String(userId)
              ) &&
              (issue.status.id === resolvedStatus.id ||
                issue.status.id === rejectedStatus.id ||
                String(issue.status.id) === String(rejectedStatus.id)
              )
          ),
        ] : []
        break;
      default:
        filteredIssues = displayedIssues.map((issue) => issue);
    }
    setDisplayedIssues(filteredIssues);
  }, [userId, status, assigneeIssueList, reporterIssueList]);



  async function loadNextPageReported(info?: { distanceFromEnd: number }) {
    await fetchMoreReporterIssueList(reporterIssueList);
  }

  async function loadNextPageAssignee(info?: { distanceFromEnd: number }) {
    await fetchMoreAssigneeIssueList(assigneeIssueList);
  }

  async function loadNextPageResolved(info?: { distanceFromEnd: number }) {
    await fetchMoreResolvedIssueList(assigneeIssueList);
  }

  function Item({ item, onPress }) {
    return (
      <TouchableOpacity onPress={onPress} style={[styles.item]}>
        <View style={styles.itemContainer}>
          <View style={styles.content}>
            <Text style={[styles.title]}>
              {item.issue_type?.name} - {i18n.t('label_reference')} {item.tracking_code}
            </Text>
            <Text style={[styles.subTitle]} numberOfLines={1}>
              {item.description}
            </Text>
            <Text style={[styles.subTitle]}>
              {item.citizen?.name}
              {item.citizen && item.created_date && ','}{' '}
              {item.created_date && moment(item.created_date).format('DD-MMM-YYYY')}
              {item.created_date && ','}{' '}
              {item.created_date && currentDate.diff(item.created_date, 'days')}{' '}
              {i18n.t('days_ago')}
            </Text>
            <Text style={styles.subTitle}>
              {i18n.t('status_label')}:{' '}
              <Text
                style={{
                  color:
                    String(item.status?.id) === String(1) || String(item.status?.id) === String(2)
                      ? colors.inProgress
                      : colors.primary,
                }}
              >
                {item.status?.name}
              </Text>
            </Text>
            {item.pending_upload ? (
              <Text style={[styles.subTitle, { color: colors.inProgress }]} testID="issue-pending-upload">
                {pendingUploadText(item)}
              </Text>
            ) : !hasAssignee(item) ? (
              <Text style={[styles.subTitle, { color: colors.inProgress }]} testID="issue-not-assigned">
                {i18n.t('issue_not_assigned')}
              </Text>
            ) : null}
          </View>
          <View style={styles.proceedIconContainer}>
            <MaterialCommunityIcons name="chevron-right-circle" size={24} color={colors.primary} />
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Must return the element: without "return" the list showed a blank screen when empty
  const renderEmpty = () => {
    return issueListLoading ?
                <ActivityIndicator
                  style={{ paddingVertical: 20 }}
                  color={colors.primary}
                  size="small"
                />
              :
               <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>{i18n.t('no_results')}</Text>
              </View>
  }

  const renderItem = ({ item }) => {
    const backgroundColor = item.id === selectedId ? '#6e3b6e' : '#f9c2ff';
    const color = item.id === selectedId ? 'white' : 'black';

    const updateIssue = (updatedIssue) => {
      setDisplayedIssues((prevIssues) => {
        const newIssues = prevIssues.map((issue) =>
          issue.id === updatedIssue.id ? updatedIssue : issue
        );
        return newIssues;
      });
    };

    return (
      <Item
        item={item}
        onPress={() => {
          navigation.navigate('IssueDetailTabs', {
            item,
            updateIssue,
            merge: true,
          });
        }}
        backgroundColor={{ backgroundColor }}
        textColor={{ color }}
      />
    );
  };

  const orderedIssues = useMemo(
    () => orderIssues(displayedIssues, { mode: order, closed: closedStatusIds(statuses), childTimes }),
    [displayedIssues, order, statuses, childTimes]
  );

  const renderHeader = () => (
    <View>
      <ListHeader status={status} />
      <View style={styles.orderRow} testID="issue-order">
        <Text style={styles.orderLabel}>{i18n.t('order_label')}</Text>
        {ORDER_MODES.map((mode) => (
          <TouchableOpacity
            key={mode}
            testID={`issue-order-${mode}`}
            onPress={() => chooseOrder(mode)}
            style={[styles.orderChip, order === mode && styles.orderChipSelected]}
          >
            <Text style={[styles.orderChipText, order === mode && styles.orderChipTextSelected]}>
              {i18n.t(`order_${mode}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

      return (
        <View style={{ flex: 1 }}>
          <ToggleButton.Row
            style={{ justifyContent: 'space-between', padding: 10 }}
            onValueChange={(value) => {
              if (value) {
                setStatus(value);
              }
            }}
            value={status}
          >
            {availableTabs.map((tab) => (
              <ToggleButton
                key={tab}
                style={{
                  flex: 1,
                  backgroundColor: status === tab ? colors.disabled : colors.white,
                  borderBottomColor: status === tab ? colors.primary : colors.white,
                  borderBottomWidth: 3,
                }}
                icon={() => (
                  <View>
                    <Text
                      style={{
                        color: status === tab ? colors.primary : colors.secondary,
                        fontWeight: status === tab ? 'bold' : 'normal',
                      }}
                    >
                      {i18n.t(tab)}
                    </Text>
                  </View>
                )}
                value={tab}
              />
            ))}
          </ToggleButton.Row>
          <FlatList
            ref={issuesListRef}
            style={{ flex: 1 }}
            data={orderedIssues}
            ListEmptyComponent={renderEmpty}
            renderItem={renderItem}
            ListHeaderComponent={renderHeader}
            ListFooterComponent={() =>
              issueListLoading && (
                <ActivityIndicator
                  style={{ paddingVertical: 20 }}
                  color={colors.primary}
                  size="small"
                />
              )
            }
            keyExtractor={(item, index) => String(item?.id ?? index)}
            // Pull down: synchronise now (sends what waits, receives assignments); the lists
            // reload after the synchronisation (useIssue)
            refreshing={refreshing}
            onRefresh={onRefresh}
            bounces={true}
            extraData={[selectedId, order]}
            onEndReached={(info) => {
              if (displayedIssues.length > 0 && issueListHeight > 0 && issueListLoading == false) {
                if (status == 'assigned') {
                  loadNextPageAssignee(info);
                } else if (status == 'reported') {
                  loadNextPageReported(info);
                } else {
                  loadNextPageResolved(info);
                }
              }
            }}
            onLayout={(e) => setIssueListHeight(e.nativeEvent.layout.height)}
          />
        </View>
      );
  }


const styles = StyleSheet.create({
  container: {
    flex: 1,
    marginTop: StatusBar.currentHeight || 0,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: { flex: 10, paddingRight: 10, justifyContent: 'center' },
  proceedIconContainer: { flexShrink: 0, justifyContent: 'center', alignItems: 'flex-end' },
  item: {
    flex: 1,
    padding: 20,
    paddingBottom: 5,
    marginVertical: 8,
    marginHorizontal: 5,
    borderBottomWidth: 1,
    borderColor: colors.lightgray,
  },
  title: {
    fontFamily: 'Poppins_400Regular',
    fontWeight: 'bold',
    fontStyle: 'normal',
    letterSpacing: 0,
    color: '#707070',
  },
  subTitle: {
    fontFamily: 'Poppins_400Regular',
    fontSize: 12,
    fontWeight: 'normal',
    fontStyle: 'normal',
    letterSpacing: 0,
  },
  statisticsText: {
    fontFamily: 'Poppins_700Bold',
    fontSize: 11,
    fontWeight: 'bold',
    fontStyle: 'normal',
    letterSpacing: 0,
    textAlign: 'left',
    color: '#707070',
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    paddingHorizontal: 15,
    paddingTop: 8,
  },
  orderLabel: { fontSize: 12, color: colors.secondary, marginRight: 8 },
  orderChip: {
    borderWidth: 1,
    borderColor: colors.lightgray,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 6,
    marginVertical: 2,
  },
  orderChipSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  orderChipText: { fontSize: 12, color: colors.secondary },
  orderChipTextSelected: { color: colors.white, fontWeight: 'bold' },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 50,
  },
  emptyText: {
    fontSize: 18,
    color: 'gray',
  },
});

export default IssueListView;
