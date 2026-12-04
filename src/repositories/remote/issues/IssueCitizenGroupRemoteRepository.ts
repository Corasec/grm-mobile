import request from '../../../utils/request';
import { fetchAllPages } from '../../../utils/pagination';
import { BaseRemoteRepository } from '../../shared/BaseRemoteRepository';
import { IssueCitizenGroup } from '../../../models/issues/IssueCitizenGroup';

class IssueCitizenGroupRemoteRepository extends BaseRemoteRepository<IssueCitizenGroup> {
  create(item: IssueCitizenGroup): Promise<IssueCitizenGroup> {
    throw new Error('Method not implemented.');
  }
  delete(id: string): Promise<void> {
    throw new Error('Method not implemented.');
  }
  update(id: string, item: IssueCitizenGroup): Promise<IssueCitizenGroup> {
    throw new Error('Method not implemented.');
  }

  fetchById(id: string): Promise<IssueCitizenGroup> {
    throw new Error('Method not implemented.');
  }

  async fetchAll(): Promise<IssueCitizenGroup[]> {
    try {
      // Every page: the server sends 20 items per page and ignores a client page size
      return await fetchAllPages<IssueCitizenGroup>(`/issues/citizen-groups/`, request);
    } catch (error) {
      console.error(error.message);
    }
  }
}

export default IssueCitizenGroupRemoteRepository;
