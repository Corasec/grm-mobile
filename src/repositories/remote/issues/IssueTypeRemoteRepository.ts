import request from '../../../utils/request';
import { fetchAllPages } from '../../../utils/pagination';
import { BaseRemoteRepository } from '../../shared/BaseRemoteRepository';
import { IssueType } from '../../../models/issues/IssueType';

class IssueTypeRemoteRepository extends BaseRemoteRepository<IssueType> {
  
  create(item: IssueType): Promise<IssueType> {
    throw new Error('Method not implemented.');
  }

  delete(id: string): Promise<void> {
    throw new Error('Method not implemented.');
  }

  async fetchAll(): Promise<IssueType[]> {
    try {
      // Every page: the server sends 20 items per page and ignores a client page size
      return await fetchAllPages<IssueType>(`/issues/issue-types/`, request);
    } catch (error) {
      console.error(error.message);
    }
  }

  fetchById(id: string): Promise<IssueType> {
    throw new Error('Method not implemented.');
  }

  update(id: string, item: IssueType): Promise<IssueType> {
    throw new Error('Method not implemented.');
  }
}

export default IssueTypeRemoteRepository;
