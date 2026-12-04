import request from '../../../utils/request';
import { fetchAllPages } from '../../../utils/pagination';
import { BaseRemoteRepository } from '../../shared/BaseRemoteRepository';
import { IssueAgeGroup } from '../../../models/issues/IssueAgeGroup';

class IssueAgeGroupRemoteRepository extends BaseRemoteRepository<IssueAgeGroup> {
  create(item: IssueAgeGroup): Promise<IssueAgeGroup> {
    throw new Error('Method not implemented.');
  }
  delete(id: string): Promise<void> {
    throw new Error('Method not implemented.');
  }
  update(id: string, item: IssueAgeGroup): Promise<IssueAgeGroup> {
    throw new Error('Method not implemented.');
  }

  fetchById(id: string): Promise<IssueAgeGroup> {
    throw new Error('Method not implemented.');
  }

  async fetchAll(): Promise<IssueAgeGroup[]> {
    try {
      // Every page: the server sends 20 items per page and ignores a client page size
      return await fetchAllPages<IssueAgeGroup>(`/issues/citizen-age-groups/`, request);
    } catch (error) {
      console.error(error.message);
    }
  }
}

export default IssueAgeGroupRemoteRepository;
