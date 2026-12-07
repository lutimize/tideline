import type { Db, Issue, Priority, Status } from './types';

// Sample data so the first load is not an empty screen. Clearly fictional work items.
const ROWS: [string, Status, Priority, string | null, string[]][] = [
  ['Command palette loses focus after closing a nested menu', 'in_progress', 1, 'u-jiin', ['bug']],
  ['Persist collapsed groups per view', 'todo', 3, 'u-jiin', ['feature']],
  ['Empty state for a view with no matching issues', 'in_review', 2, 'u-hana', ['design']],
  ['Keyboard shortcut sheet opens with ?', 'done', 3, 'u-jiin', ['feature']],
  ['Status menu should accept number keys 1 to 6', 'todo', 2, 'u-dohyun', ['feature']],
  ['Detail pane title edit drops the last character on blur', 'todo', 1, 'u-hana', ['bug']],
  ['Mobile: sidebar becomes a drawer below 768px', 'in_progress', 2, 'u-jiin', ['design']],
  ['Retry failed saves from the toast', 'backlog', 3, null, ['feature']],
  ['Dark theme contrast audit for secondary text', 'backlog', 4, 'u-hana', ['design']],
  ['Migrate saved data from schema v1', 'done', 2, 'u-dohyun', ['infra']],
  ['Search matches issue numbers', 'backlog', 0, null, ['feature']],
  ['Undo a bulk status change in one step', 'in_review', 2, 'u-jiin', ['feature']],
];

export function seedDb(now = Date.UTC(2026, 11, 2, 9, 0)): Db {
  const issues: Record<string, Issue> = {};
  ROWS.forEach(([title, status, priority, assignee, labels], idx) => {
    const number = idx + 1;
    const t = now - (ROWS.length - idx) * 3_600_000;
    const id = `i-${number}-seed`;
    issues[id] = { id, number, title, description: '', status, priority, assignee, labels, createdAt: t, updatedAt: t };
  });
  return { version: 2, issues, nextNumber: ROWS.length + 1 };
}
