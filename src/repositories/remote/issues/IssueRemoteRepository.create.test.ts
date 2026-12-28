// What is sent to create an issue: never a missing field (the server refused such issues for good).
jest.mock('../../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));
jest.mock('../../../utils/request', () => ({ __esModule: true, default: jest.fn(async () => ({ data: { data: { id: 1 } } })), client: {} }));

import request from '../../../utils/request';
import { databaseServiceInstance } from '../../../utils/storageManager';
import { createMemoryDatabase } from '../../../testing/memoryDatabase';
import { IssueLocalRepository } from '../../local/issues/IssueLocalRepository';
import { IssueRemoteRepository } from './IssueRemoteRepository';

function sentBody() {
  const calls = (request as jest.Mock).mock.calls;
  return JSON.parse(calls[calls.length - 1][0].data);
}

describe('creation of an issue on the server', () => {
  it('an issue recorded offline without date nor contact is sent complete', async () => {
    const db = createMemoryDatabase();
    (databaseServiceInstance as any).database = db;
    const local = new IssueLocalRepository();
    // As the report screens give it when the date and the contact were skipped
    await local.upsert({
      tracking_code: 'plaine990-3',
      title: 'Commentaires test',
      reporter: { id: 991, name: 'Flo' },
      citizen: { name: '', type: 'anonymous', age_group: 2 },
      contact_medium: 'anonymous',
      administrative_region: { id: 4242, name: 'Village' },
      category: { id: 7 },
      issue_type: { id: 3 },
      issue_sub_type: { id: 9 },
      location_description: 'Près du marché',
      created_date: '2026-12-28T05:00:00.000Z',
      intake_date: undefined,
      contact_method: undefined,
      contact_information: undefined,
    });
    const raw = (await db.get('issue').query().fetch())[0]._raw;

    await new IssueRemoteRepository().create(local.fromLocalToRemote(raw as any) as any);

    const body = sentBody();
    expect(body).toEqual(
      expect.objectContaining({
        intake_date: '2026-12-28T05:00:00.000Z',
        contact_information: '',
        contact_method: null,
        location_description: 'Près du marché',
        administrative_region: 4242,
        category: 7,
        reporter: 991,
        return_existing: true,
      })
    );
    ['intake_date', 'contact_medium', 'contact_method', 'contact_information', 'location_description'].forEach((key) =>
      expect(Object.prototype.hasOwnProperty.call(body, key)).toBe(true)
    );
  });
});
