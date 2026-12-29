// In-memory WatermelonDB with the app's schema and models, for tests of the synchronisation.
import { Database } from '@nozbe/watermelondb';
import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';
import schema from '../migrations/appSchema';
import { IssueStatusLocalModel } from '../models/issues/IssueStatus';
import { IssueLocalModel } from '../models/issues/Issue';
import { IssueTypeLocalModel } from '../models/issues/IssueType';
import { IssueSubTypeLocalModel } from '../models/issues/IssueSubType';
import { IssueCategoryLocalModel } from '../models/issues/IssueCategory';
import { IssueComponentLocalModel } from '../models/issues/IssueComponent';
import { IssueAgeGroupLocalModel } from '../models/issues/IssueAgeGroup';
import { IssueSubComponentLocalModel } from '../models/issues/IssueSubComponent';
import { AdministrativeRegionLocalModel } from '../models/issues/AdministrativeRegions';
import { IssueCommentLocalModel } from '../models/issues/IssueComment';
import { IssueAttachmentLocalModel } from '../models/issues/IssueAttachment';
import { IssueCitizenGroupLocalModel } from '../models/issues/IssueCitizenGroup';

let counter = 0;

export function createMemoryDatabase(): Database {
  counter += 1;
  const adapter = new LokiJSAdapter({
    schema,
    dbName: `test-${counter}`,
    useWebWorker: false,
    useIncrementalIndexedDB: false,
    extraLokiOptions: { autosave: false },
  });
  return new Database({
    adapter,
    modelClasses: [
      AdministrativeRegionLocalModel,
      IssueStatusLocalModel,
      IssueLocalModel,
      IssueTypeLocalModel,
      IssueSubTypeLocalModel,
      IssueCategoryLocalModel,
      IssueComponentLocalModel,
      IssueAgeGroupLocalModel,
      IssueSubComponentLocalModel,
      IssueCommentLocalModel,
      IssueAttachmentLocalModel,
      IssueCitizenGroupLocalModel,
    ],
  });
}
