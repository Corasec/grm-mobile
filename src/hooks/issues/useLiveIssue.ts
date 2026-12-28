/**
 * The issue as stored on the phone, kept up to date: the screens of an issue (actions, details,
 * history) receive a copy when it is opened; this hook follows its record, so an action saved on
 * another tab or a synchronisation (assignment, escalation, status changed elsewhere) shows at once.
 * An issue not stored on the phone keeps the copy it was opened with.
 */
import { useEffect, useState } from 'react';
import { TABLE_NAMES } from '../../migrations/tableName';
import { IssueLocalRepository } from '../../repositories/local/issues/IssueLocalRepository';
import { databaseServiceInstance } from '../../utils/storageManager';

const localRepository = new IssueLocalRepository();

export function useLiveIssue<T extends { id?: any }>(initial: T): T {
  const [issue, setIssue] = useState<T>(initial);
  const id = initial?.id;

  useEffect(() => {
    setIssue(initial);
    const database = databaseServiceInstance.database;
    if (id === undefined || id === null || !database) return undefined;
    let subscription: { unsubscribe: () => void } | null = null;
    try {
      subscription = database
        .get(TABLE_NAMES.issue)
        .findAndObserve(String(id))
        .subscribe({
          next: (record: any) => setIssue((prev) => ({ ...prev, ...localRepository.fromLocalToRemote(record) })),
          error: () => undefined,
        });
    } catch (error) {
      subscription = null;
    }
    return () => subscription?.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return issue;
}
