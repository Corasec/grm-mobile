import { schemaMigrations, addColumns, unsafeExecuteSql } from '@nozbe/watermelondb/Schema/migrations'
import { TABLE_NAMES } from './tableName';

export default schemaMigrations({
  migrations: [
    {
      toVersion: 2,
      steps: [
        addColumns({
          table: TABLE_NAMES.issue,
          columns: [{
            name: 'reject_reason',
            type: 'string',
            isOptional: true,
            isIndexed: false,
          }],
        }),
      ],
    },
    {
      // What an attachment documents (step, rejection, resolution, escalation)
      toVersion: 3,
      steps: [
        addColumns({
          table: TABLE_NAMES.issueAttachment,
          columns: [{ name: 'description', type: 'string', isOptional: true }],
        }),
      ],
    },
    {
      // Subtype of each category, to filter "De quoi s'agit-il ?" by the chosen subtype.
      // Existing rows get it at the next sync (reference lists are pulled in full).
      toVersion: 4,
      steps: [
        addColumns({
          table: TABLE_NAMES.issueCategory,
          columns: [{ name: 'parent_id', type: 'string', isOptional: true }],
        }),
      ],
    },
    {
      // Files linked to their step: identifier of each step (given by the app, even offline),
      // carried by its files; step id sent back by the server. Existing rows stay unlinked.
      // Deadline of each issue, for the "deadline approaching" notifications.
      toVersion: 5,
      steps: [
        addColumns({
          table: TABLE_NAMES.issue,
          columns: [{ name: 'deadline', type: 'string', isOptional: true }],
        }),
        addColumns({
          table: TABLE_NAMES.issueComment,
          columns: [{ name: 'client_id', type: 'string', isOptional: true }],
        }),
        addColumns({
          table: TABLE_NAMES.issueAttachment,
          columns: [
            { name: 'step_client_id', type: 'string', isOptional: true },
            { name: 'step_id', type: 'string', isOptional: true },
          ],
        }),
      ],
    },
  ],
});