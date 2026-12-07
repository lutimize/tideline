import { ME, STATUSES, TEAM_KEY, type Db, type Issue, type Status, type View } from './types';

const VIEW_STATUSES: Record<View, readonly Status[]> = {
  active: ['todo', 'in_progress', 'in_review'],
  backlog: ['backlog'],
  all: STATUSES,
  mine: ['backlog', 'todo', 'in_progress', 'in_review'],
};

export interface Group {
  status: Status;
  issues: Issue[];
}

/** Priority first (urgent on top, "no priority" last), then newest. */
export function compareIssues(a: Issue, b: Issue): number {
  const pa = a.priority === 0 ? 9 : a.priority;
  const pb = b.priority === 0 ? 9 : b.priority;
  return pa - pb || b.number - a.number;
}

/** List filter: every word must appear in the title or labels; "12" or "TID-12" finds issue 12. */
export function matchesQuery(query: string, issue: Issue): boolean {
  const q = query.trim().toLowerCase();
  const num = q.replace(new RegExp(`^${TEAM_KEY.toLowerCase()}-`), '');
  if (/^\d+$/.test(num)) return issue.number === Number(num);
  const hay = `${issue.title} ${issue.labels.join(' ')}`.toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

export function issuesInView(db: Db, view: View, query: string): Issue[] {
  const allowed = new Set(VIEW_STATUSES[view]);
  const q = query.trim();
  return Object.values(db.issues).filter(
    (i) =>
      allowed.has(i.status) &&
      (view !== 'mine' || i.assignee === ME) &&
      (!q || matchesQuery(q, i)),
  );
}

/** Groups in workflow order; empty groups are kept so the board shape does not jump. */
export function groupByStatus(db: Db, view: View, query: string): Group[] {
  const issues = issuesInView(db, view, query);
  return VIEW_STATUSES[view].map((status) => ({
    status,
    issues: issues.filter((i) => i.status === status).sort(compareIssues),
  }));
}

/** The flat keyboard order: exactly what j/k walk through, skipping collapsed groups. */
export function flatOrder(groups: Group[], collapsed: ReadonlySet<Status>): string[] {
  return groups.flatMap((g) => (collapsed.has(g.status) ? [] : g.issues.map((i) => i.id)));
}

export function moveFocus(order: string[], current: string | null, delta: number): string | null {
  if (!order.length) return null;
  const at = current ? order.indexOf(current) : -1;
  if (at === -1) return delta > 0 ? order[0] : order[order.length - 1];
  return order[Math.min(order.length - 1, Math.max(0, at + delta))];
}

export function countByView(db: Db): Record<View, number> {
  return {
    active: issuesInView(db, 'active', '').length,
    backlog: issuesInView(db, 'backlog', '').length,
    all: issuesInView(db, 'all', '').length,
    mine: issuesInView(db, 'mine', '').length,
  };
}
