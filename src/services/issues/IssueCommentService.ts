import { BaseService } from '../shared/BaseService';
import { TABLE_NAMES } from "../../migrations/tableName";
import { IssueComment } from "../../models/issues/IssueComment";
import { IssueCommentLocalRepository } from "../../repositories/local/issues/IssueCommentLocalRepository";
import IssueCommentRemoteRepository from "../../repositories/remote/issues/IssueCommentRemoteRepository";
import type {
  OfflinePagingInitialTrackingInfo,
  OfflinePaginatedListRequestControls,
  Syncable
} from '../shared/types';
import { LocalGetAllEventInfo } from '../../repositories/shared/BaseLocalRepository';
import { Q } from '@nozbe/watermelondb';
import { databaseServiceInstance } from '../../utils/storageManager';

const localRepository = new IssueCommentLocalRepository();
const remoteRepository = new IssueCommentRemoteRepository();

const issueCommentService = new BaseService<IssueComment>(localRepository, remoteRepository, { synced: true });

export async function fetchIssueCommentList(
  parentId: string,
  page: number | null = null,
  limit: number | null = null
): Promise<IssueComment[] | null> {
  try {
    const list = await issueCommentService.getAll(
      parentId,
      null,
      null,
      page,
      null,
      null,
      null
    );
    // First page: the steps saved on the phone and not sent yet are shown too (the server list
    // only has them once sent)
    if (page || !Array.isArray(list)) return list;
    return mergeUnsentSteps(list, await fetchUnsentSteps(parentId));
  } catch (error) {
    console.error('Error syncing issues comment:', error);
  }
}

/** Steps of an issue saved on the phone and not sent yet (WatermelonDB status "created"). */
export async function fetchUnsentSteps(parentId: string): Promise<IssueComment[]> {
  try {
    const database = databaseServiceInstance.database;
    if (!database || !parentId) return [];
    const rows = await database
      .get(TABLE_NAMES.issueComment)
      .query(Q.where('parent_id', String(parentId)), Q.where('_status', 'created'))
      .fetch();
    return rows.map((row: any) => localRepository.fromLocalToRemote(row._raw ?? row));
  } catch (error) {
    return [];
  }
}

/** Server list + unsent steps not in it (same id or same client id), marked pending upload. */
export function mergeUnsentSteps(list: any[], unsent: any[]): any[] {
  if (!unsent || unsent.length === 0) return list;
  const unsentIds = new Set(unsent.map((c) => String(c?.id)));
  // Read on the phone: the steps not sent yet are already in the list (same id), they get the
  // mark; a server step with the same client id is already sent
  const marked = list.map((c) => (unsentIds.has(String(c?.id)) ? { ...c, pending_upload: true } : c));
  const ids = new Set(list.map((c) => String(c?.id)));
  const clientIds = new Set(list.map((c) => c?.client_id).filter(Boolean));
  const extra = unsent
    .filter((c) => !ids.has(String(c?.id)) && !(c?.client_id && clientIds.has(c.client_id)))
    .map((c) => ({ ...c, pending_upload: true }));
  if (extra.length === 0) return marked;
  return [...extra, ...marked].sort(
    (a, b) => new Date(b?.created_date ?? 0).getTime() - new Date(a?.created_date ?? 0).getTime()
  );
}

// export async function fetchMoreIssueCommentList(
//   endpointType: string,
//   offlinePaginatedListControlsRequest: OfflinePaginatedListRequestControls,
//   offlinePagingInitialTrackingInfo?: OfflinePagingInitialTrackingInfo<IssueComment>
// ): Promise<{
//   event: LocalGetAllEventInfo | undefined;
//   results: IssueComment[];
// } | null> {
//   try {
//     const issueCommentsList = await issueCommentService.getMore(
//       endpointType,
//       offlinePaginatedListControlsRequest,
//       offlinePagingInitialTrackingInfo
//     );
//     return issueCommentsList;
//   } catch (error) {
//     console.error('Error fetching more issues. Reason: ', error);
//   }
// }

export async function createIssueComment(issueComment: IssueComment): Promise<IssueComment | null> {
  try {
    const createdComment: any = await issueCommentService.upsert(issueComment as any);
    return createdComment
  } catch (error) {
    console.error('Error creating issue comment:', error);
  }
}

export const issueCommentSyncable: Syncable = {
  // Steps and files of an issue (read for each issue changed on the server)
  fetchChildren: (parentId) => issueCommentService.fetchChildren(parentId),
  toLocal: (item, parentId) => issueCommentService.toLocal(item, parentId),
  syncKey: 'comments',
  pushCreate: (raw, overrides) => issueCommentService.pushCreate(raw, overrides),
  tableName: TABLE_NAMES.issueComment,
};
