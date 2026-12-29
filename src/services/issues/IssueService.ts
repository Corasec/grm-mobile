import { BaseService } from '../shared/BaseService';
import { OfflinePagingInitialTrackingInfo } from '../shared/types';
import { IssueRemoteRepository } from '../../repositories/remote/issues/IssueRemoteRepository';
import { IssueLocalRepository } from '../../repositories/local/issues/IssueLocalRepository';
import { Issue } from '../../models/issues/Issue';
import { TABLE_NAMES } from '../../migrations/tableName';
import { Syncable } from '../shared/types';
import { OfflinePaginatedListRequestControls } from '../shared/types';
import { LocalGetAllEventInfo } from '../../repositories/shared/BaseLocalRepository';
import { Q } from '@nozbe/watermelondb';
import { databaseServiceInstance } from '../../utils/storageManager';
import { pushWithStatusSteps } from './issueStatusSteps';

const localRepository = new IssueLocalRepository();
const remoteRepository = new IssueRemoteRepository();

const issueService = new BaseService<Issue>(localRepository, remoteRepository, { synced: true });

export async function fetchIssueList(endpointType: string, fetchAll: boolean = false, extraQueries: any[] | null = null, searchTerm: string | null = null): Promise<Issue[] | null> {
  try {
    const issueList = await issueService.getAll(
      null,
      endpointType,
      null,
      null,
      fetchAll,
      'intake_date',
      'desc',
      extraQueries,
      searchTerm,
    );
    return issueList;
  } catch (error) {
    console.error('Error syncing issues:', error);
  }
}

/** Issues recorded on the phone and not sent to the server yet (WatermelonDB status "created"). */
export async function fetchUnsentLocalIssues(): Promise<Issue[]> {
  try {
    const database = databaseServiceInstance.database;
    if (!database) return [];
    const rows = await database.get(TABLE_NAMES.issue).query(Q.where('_status', 'created')).fetch();
    return rows.map((row: any) => localRepository.fromLocalToRemote(row));
  } catch (error) {
    console.error('Error reading unsent issues:', error);
    return [];
  }
}

export async function fetchMoreIssueList(
  endpointType: string,
  offlinePaginatedListControlsRequest: OfflinePaginatedListRequestControls,
  offlinePagingInitialTrackingInfo?: OfflinePagingInitialTrackingInfo<Issue>,
  extraQueries: any[] | null = null
): Promise<{
  event: LocalGetAllEventInfo | undefined;
  results: Issue[];
} | null> {
  try {
    const issueList = await issueService.getMore(
      endpointType,
      offlinePaginatedListControlsRequest,
      offlinePagingInitialTrackingInfo,
      false,
      extraQueries,
    );
    return issueList;
  } catch (error) {
    console.error('Error fetching more issues. Reason: ', error);
  }
}

export async function createIssue(issue: Issue): Promise<Issue | null> {
  try {
    const newIssue: any = await issueService.upsert(issue);
    return newIssue;
  } catch (error) {
    console.error('Error creating Issue:', error);
  }
}

export async function updateIssue(issue: Issue): Promise<Issue | null> {
  try {
    const updatedIssue: any = await issueService.upsert(issue);
    return updatedIssue;
  } catch (error) {
    console.error('Error Updating Issue:', error);
  }
}

export const reporterIssueListSyncable: Syncable = {
  pullChanges: ({ tableName, lastPulledAt }) =>
    issueService.pullChanges({
      tableName,
      lastPulledAt,
      endPointType: 'reporter',
      forceFetchAllPages: true,
    }),
  pushCreate: (raw, overrides) => issueService.pushCreate(raw, overrides),
  pushUpdate: (raw) =>
    pushWithStatusSteps(
      raw,
      (changed) => issueService.pushUpdate(changed),
      (id, statusId) => remoteRepository.update(id, { status: { id: statusId } } as any),
      localStatuses
    ),
  fetchOne: (id) => issueService.fetchOne(id),
  toLocal: (item) => issueService.toLocal(item),
  tableName: TABLE_NAMES.issue,
};

/** Statuses kept on the phone (configuration list). */
async function localStatuses() {
  const database = databaseServiceInstance.database;
  if (!database) return [];
  const rows = await database.get(TABLE_NAMES.issueStatus).query().fetch();
  return rows.map((row: any) => ({ ...row._raw, id: row.id }));
}

export const assigneeIssueListSyncable: Syncable = {
  pullChanges: ({ tableName, lastPulledAt }) =>
    issueService.pullChanges({
      tableName,
      lastPulledAt,
      endPointType: 'assignee',
      forceFetchAllPages: true,
    }),
  tableName: TABLE_NAMES.issue,
};
