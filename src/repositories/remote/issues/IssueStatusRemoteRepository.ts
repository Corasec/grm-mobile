import request from '../../../utils/request';
import { fetchAllPages } from '../../../utils/pagination';
import config from '../../../../config';
import { IssueStatus } from '../../../models/issues/IssueStatus';
import { BaseRemoteRepository } from '../../shared/BaseRemoteRepository';

class IssueStatusRemoteRepository extends BaseRemoteRepository<IssueStatus> {
  private baseUrl = `${config.API_AUTH_BASE_URL}/issues/issue-statuses/`;

  create(item: IssueStatus): Promise<IssueStatus> {
    throw new Error('Method not implemented.');
  }

  delete(id: string): Promise<void> {
    throw new Error('Method not implemented.');
  }

  async fetchAll(): Promise<IssueStatus[]> {
    try {
      // Every page: the server sends 20 items per page and ignores a client page size
      return await fetchAllPages<IssueStatus>(`${this.baseUrl}`, request);
    } catch (error) {
      return Promise.reject({ message: error.message });
    }
  }

  fetchById(id: string): Promise<IssueStatus> {
    throw new Error('Method not implemented.');
  }

  update(id: string, item: IssueStatus): Promise<IssueStatus> {
    throw new Error('Method not implemented.');
  }
}

export default IssueStatusRemoteRepository;
