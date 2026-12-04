import request from '../../../utils/request';
import { fetchAllPages } from '../../../utils/pagination';
import { BaseRemoteRepository } from '../../shared/BaseRemoteRepository';
import { IssueSubType } from '../../../models/issues/IssueSubType';

class IssueSubTypeRemoteRepository extends BaseRemoteRepository<IssueSubType> {
  
  create(item: IssueSubType): Promise<IssueSubType> {
    throw new Error('Method not implemented.');
  }

  delete(id: string): Promise<void> {
    throw new Error('Method not implemented.');
  }

  async fetchAll(): Promise<IssueSubType[]> {
    try {
      // Every page: the server sends 20 items per page and ignores a client page size
      return await fetchAllPages<IssueSubType>(`/issues/issue-subtypes/`, request);
    } catch (error) {
      console.error(error.message);
    }
  }

  fetchById(id: string): Promise<IssueSubType> {
    throw new Error('Method not implemented.');
  }

  update(id: string, item: IssueSubType): Promise<IssueSubType> {
    throw new Error('Method not implemented.');
  }
}

export default IssueSubTypeRemoteRepository;
