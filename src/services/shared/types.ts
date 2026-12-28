import type { PulledTable } from './BaseService';

export type Syncable = {
  tableName: string;
  /** Top level list: records changed on the server since lastPulledAt (all when null). */
  pullChanges?({ tableName, lastPulledAt }: { tableName: string; lastPulledAt: number | null }): Promise<PulledTable>;
  /** Records of a parent (steps, files): all of them, null when they could not be read. */
  fetchChildren?(parentId: string): Promise<any[] | null>;
  /** Create a local record on the server, returns its server id (throws when not done). */
  pushCreate?(raw: any, overrides?: Record<string, any>): Promise<string>;
  /** Send a local change of a server record (throws when not done). */
  pushUpdate?(raw: any): Promise<void>;
  /** Server version of one record (null when unavailable). */
  fetchOne?(id: string): Promise<any | null>;
};

export type OfflinePaginatedListRequestControls = {
  prevPage: number;
  nextPage: number;
  pageSize: number;
};

export type OfflinePagingInitialTrackingInfo<T> = {
  fieldName: string;
  latestValue: T;
};

