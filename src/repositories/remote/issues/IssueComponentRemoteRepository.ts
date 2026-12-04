import request from '../../../utils/request';
import { fetchAllPages } from '../../../utils/pagination';
import { BaseRemoteRepository } from '../../shared/BaseRemoteRepository';
import { IssueComponent } from '../../../models/issues/IssueComponent';

class IssueComponentRemoteRepository extends BaseRemoteRepository<IssueComponent> {
  
  create(item: IssueComponent): Promise<IssueComponent> {
    throw new Error('Method not implemented.');
  }

  delete(id: string): Promise<void> {
    throw new Error('Method not implemented.');
  }

  async fetchAll(): Promise<IssueComponent[]> {
    try {
      // Every page: the server sends 20 items per page and ignores a client page size
      return await fetchAllPages<IssueComponent>(`/issues/components/`, request);
    } catch (error) {
      console.error(error.message);
    }
  }

  fetchById(id: string): Promise<IssueComponent> {
    throw new Error('Method not implemented.');
  }

  update(id: string, item: IssueComponent): Promise<IssueComponent> {
    throw new Error('Method not implemented.');
  }
}

export default IssueComponentRemoteRepository;
