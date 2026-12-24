/**
 * Files linked to their step: what the app sends to the server and how it reads the links back.
 */
import request from '../utils/request';
import IssueCommentRemoteRepository from './remote/issues/IssueCommentRemoteRepository';
import IssueAttachmentRemoteRepository from './remote/issues/IssueAttachmentRemoteRepository';
import { IssueAttachmentLocalRepository } from './local/issues/IssueAttachmentLocalRepository';
import { IssueCommentLocalRepository } from './local/issues/IssueCommentLocalRepository';

jest.mock('../utils/request', () => ({ __esModule: true, default: jest.fn(), client: {} }));
jest.mock('../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));

const mockedRequest = request as unknown as jest.Mock;

beforeEach(() => {
  mockedRequest.mockReset();
  mockedRequest.mockResolvedValue({ data: { data: { id: 7 } } });
});

describe('sending a step', () => {
  it('sends its identifier and the moment it was entered', async () => {
    await new IssueCommentRemoteRepository().create({
      id: 'local-1',
      parent_id: '12',
      comment: 'Réunion',
      client_id: 'step-1',
      created_date: '2026-12-24T08:00:00.000Z',
      user: { id: '1', name: 'A' },
    } as any);

    const call = mockedRequest.mock.calls[0][0];
    expect(call.url).toContain('/12/add-comment');
    expect(call.data).toEqual({ comment: 'Réunion', client_id: 'step-1', created_date: '2026-12-24T08:00:00.000Z' });
  });

  it('still sends a step entered by an older version (no identifier)', async () => {
    await new IssueCommentRemoteRepository().create({ parent_id: '12', comment: 'x', created_date: '' } as any);
    expect(mockedRequest.mock.calls[0][0].data).toEqual({ comment: 'x' });
  });
});

describe('sending a file', () => {
  it('sends the identifier of its step and when it was added', async () => {
    const appended: Record<string, any> = {};
    const RealFormData = global.FormData;
    (global as any).FormData = class {
      append(key: string, value: any) {
        appended[key] = value;
      }
    };
    try {
      await new IssueAttachmentRemoteRepository().create({
        parent_id: '12',
        local_url: 'file:///p.jpg',
        name: 'p.jpg',
        description: 'Étape : visite',
        step_client_id: 'step-1',
        created_date: 0,
      } as any);
    } finally {
      (global as any).FormData = RealFormData;
    }

    expect(appended.step_client_id).toBe('step-1');
    expect(appended.created_date).toBe('1970-01-01T00:00:00.000Z');
    expect(appended.description).toBe('Étape : visite');
  });
});

describe('reading the links back', () => {
  it('keeps the step of a file sent by the server', () => {
    const local = new IssueAttachmentLocalRepository().fromRemoteToLocal(
      { id: 3, file: 'https://x/media/attachments/p.jpg', comment: 42, step_client_id: 'step-1' },
      '12'
    );
    expect(local.step_id).toBe('42');
    expect(local.step_client_id).toBe('step-1');
  });

  it('leaves files without step unlinked', () => {
    const local = new IssueAttachmentLocalRepository().fromRemoteToLocal({ id: 3, file: 'p.jpg', comment: null, step_client_id: '' }, '12');
    expect(local.step_id).toBeNull();
    expect(local.step_client_id).toBeNull();
  });

  it('keeps the identifier of a step', () => {
    const repo = new IssueCommentLocalRepository();
    expect(repo.fromRemoteToLocal({ id: 7, issue: 12, comment: 'x', client_id: 'step-1' }).client_id).toBe('step-1');
    expect(repo.fromLocalToRemote({ id: 'l', parent_id: '12', comment: 'x', user: '{}', client_id: 'step-1' } as any).client_id).toBe('step-1');
  });
});
