import request from "../../../utils/request";
import { fetchAllPages } from '../../../utils/pagination';
import { BaseRemoteRepository } from "../../shared/BaseRemoteRepository";
import { IssueCategory } from "../../../models/issues/IssueCategory";


class IssueCategoryRemoteRepository extends BaseRemoteRepository<IssueCategory> {
    
    create(item: IssueCategory): Promise<IssueCategory> {
        throw new Error('Method not implemented.');
    }

    delete(id: string): Promise<void> {
        throw new Error('Method not implemented.');
    }

    async fetchAll(): Promise<IssueCategory[]> {
        try {
            // Every page: the server sends 20 items per page and ignores a client page size
            return await fetchAllPages<IssueCategory>(`/issues/issue-categories/`, request);
        } catch (error) {
            console.error(error.message);
        }
    }

    fetchById(id: string): Promise<IssueCategory> {
        throw new Error('Method not implemented.');
    }

    update(id: string, item: IssueCategory): Promise<IssueCategory> {
        throw new Error('Method not implemented.');
    }
}

export default IssueCategoryRemoteRepository;
