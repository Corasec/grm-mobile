import NetInfo, { NetInfoSubscription } from '@react-native-community/netinfo';
import { logActivity } from './activityLog';
import { issueCategorySyncable } from '../services/issues/IssueCategoryService';
import { syncServiceInstance } from "../services/shared/SyncService";
import { issueStatusSyncable } from "../services/issues/IssueStatusService";
import { assigneeIssueListSyncable, reporterIssueListSyncable } from "../services/issues/IssueService";
import { issueTypeSyncable } from '../services/issues/IssueTypeService';
import { issueAgeGroupListSyncable } from '../services/issues/IssueAgeGroupService';
import { issueSubComponentSyncable } from '../services/issues/IssueSubComponentService';
import { issueComponentSyncable } from '../services/issues/IssueComponentService';
import { issueSubTypeSyncable } from '../services/issues/IssueSubTypeService';
import { issueCitizenGroupListSyncable } from '../services/issues/IssueCitizenGroupService';
import { issueAttachmentSyncable } from '../services/issues/IssueAttachmentService';
import { databaseServiceInstance } from './storageManager';
import { issueCommentSyncable } from '../services/issues/IssueCommentService';

let stableConnectionTimer: NodeJS.Timeout | null = null;
let initialSyncListener: NetInfoSubscription | null = null;
let watcherListener: NetInfoSubscription | null = null;
/** The connection must hold this long before sending (avoids flickering networks). */
const stableConnectionDelayMs = 3 * 1000;
const RECONNECT_MIN_SYNC_AGE_MS = 60 * 1000;

export function registerServices(): void {
  syncServiceInstance.removeAll();
  syncServiceInstance.register(issueStatusSyncable);
  syncServiceInstance.register(issueCategorySyncable);
  syncServiceInstance.register(issueTypeSyncable);
  syncServiceInstance.register(assigneeIssueListSyncable);
  syncServiceInstance.register(reporterIssueListSyncable);
  syncServiceInstance.register(issueAgeGroupListSyncable);
  syncServiceInstance.register(issueSubComponentSyncable);
  syncServiceInstance.register(issueComponentSyncable);
  syncServiceInstance.register(issueSubTypeSyncable);
  syncServiceInstance.register(issueCitizenGroupListSyncable);
  syncServiceInstance.registerChildSyncables(issueAttachmentSyncable);
  syncServiceInstance.registerChildSyncables(issueCommentSyncable);
}

/**
 * Connection back (after being offline): a few seconds later, if it held, what waits on the
 * phone is sent and the lists are refreshed. The state of the phone can be wrong (see
 * BaseService): this only speeds things up, the sending is retried on its own anyway.
 */
async function setupConnectionWatcher(): Promise<void> {
  if (watcherListener) return;
  let wasOffline = false;
  watcherListener = NetInfo.addEventListener((state) => {
    if (state.isConnected === false) {
      wasOffline = true;
      if (stableConnectionTimer !== null) {
        clearTimeout(stableConnectionTimer);
        stableConnectionTimer = null;
      }
      return;
    }
    if (!state.isConnected || !wasOffline || stableConnectionTimer !== null) return;
    stableConnectionTimer = setTimeout(() => {
      stableConnectionTimer = null;
      wasOffline = false;
      logActivity('net', 'connection back: sending and refreshing');
      syncServiceInstance.requestSend(0);
      syncServiceInstance.syncIfOlderThan(RECONNECT_MIN_SYNC_AGE_MS).catch(() => undefined);
    }, stableConnectionDelayMs);
  });
}

let syncInitialized = false;

/** Whether initialSync() already ran (the database itself may be opened earlier by the login screen). */
export function isSyncInitialized(): boolean {
  return syncInitialized;
}

export async function initialSync(): Promise<void> {
  if (syncInitialized) return;
  syncInitialized = true;
  registerServices();
  await databaseServiceInstance.initDB();
  initialSyncListener = NetInfo.addEventListener(async (state) => {
    if (state.isConnected) {
      await setupConnectionWatcher();
    }
  });
}
