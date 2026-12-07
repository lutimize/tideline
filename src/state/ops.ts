// Every change is an Op: a value that can be applied, inverted (undo / rollback) and sent to the server.
// Keeping changes as data is what makes optimistic UI, undo and failure rollback one code path.
import type { Db, Issue, IssuePatch } from './types';

export interface Change {
  id: string;
  from: IssuePatch;
  to: IssuePatch;
  /** updatedAt before and after, so undo restores the timestamp too. */
  fromAt: number;
  toAt: number;
}

export type Op =
  | { opId: string; kind: 'create'; issue: Issue }
  | { opId: string; kind: 'delete'; issues: Issue[] }
  | { opId: string; kind: 'restore'; issues: Issue[] }
  | { opId: string; kind: 'update'; changes: Change[] };

let seq = 0;
export const newOpId = () => `op-${Date.now().toString(36)}-${(seq++).toString(36)}`;

const PATCH_KEYS = ['title', 'description', 'status', 'priority', 'assignee', 'labels'] as const;

function pick(issue: Issue, patch: IssuePatch): IssuePatch {
  const out: Record<string, unknown> = {};
  for (const k of PATCH_KEYS) if (k in patch) out[k] = issue[k];
  return out as IssuePatch;
}

function samePatch(a: IssuePatch, b: IssuePatch): boolean {
  return PATCH_KEYS.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}

/** Builds an update op, skipping issues where nothing would change. Returns null when the op is a no-op. */
export function makeUpdate(db: Db, ids: string[], patch: IssuePatch, now: number): Op | null {
  const changes: Change[] = [];
  for (const id of ids) {
    const issue = db.issues[id];
    if (!issue) continue;
    const from = pick(issue, patch);
    if (samePatch(from, patch)) continue;
    changes.push({ id, from, to: { ...patch }, fromAt: issue.updatedAt, toAt: now });
  }
  return changes.length ? { opId: newOpId(), kind: 'update', changes } : null;
}

export function makeCreate(db: Db, fields: IssuePatch & { title: string }, now: number): Op {
  const number = db.nextNumber;
  const issue: Issue = {
    id: `i-${number}-${now.toString(36)}`,
    number,
    title: fields.title.trim(),
    description: fields.description ?? '',
    status: fields.status ?? 'todo',
    priority: fields.priority ?? 0,
    assignee: fields.assignee ?? null,
    labels: fields.labels ?? [],
    createdAt: now,
    updatedAt: now,
  };
  return { opId: newOpId(), kind: 'create', issue };
}

export function makeDelete(db: Db, ids: string[]): Op | null {
  const issues = ids.map((id) => db.issues[id]).filter(Boolean);
  return issues.length ? { opId: newOpId(), kind: 'delete', issues } : null;
}

export function applyOp(db: Db, op: Op): Db {
  const issues = { ...db.issues };
  let nextNumber = db.nextNumber;
  if (op.kind === 'create') {
    issues[op.issue.id] = op.issue;
    nextNumber = Math.max(nextNumber, op.issue.number + 1);
  } else if (op.kind === 'delete') {
    for (const i of op.issues) delete issues[i.id];
  } else if (op.kind === 'restore') {
    for (const i of op.issues) issues[i.id] = i;
  } else {
    for (const c of op.changes) {
      const cur = issues[c.id];
      if (cur) issues[c.id] = { ...cur, ...c.to, updatedAt: c.toAt };
    }
  }
  return { ...db, issues, nextNumber };
}

/** The op that exactly reverses `op`: used for undo and for rolling back a failed save. */
export function invertOp(op: Op): Op {
  const opId = newOpId();
  if (op.kind === 'create') return { opId, kind: 'delete', issues: [op.issue] };
  if (op.kind === 'delete') return { opId, kind: 'restore', issues: op.issues };
  if (op.kind === 'restore') return { opId, kind: 'delete', issues: op.issues };
  return { opId, kind: 'update', changes: op.changes.map((c) => ({ id: c.id, from: c.to, to: c.from, fromAt: c.toAt, toAt: c.fromAt })) };
}

export function describeOp(op: Op): string {
  if (op.kind === 'create') return `Created ${op.issue.title}`;
  if (op.kind === 'delete' || op.kind === 'restore') {
    const verb = op.kind === 'delete' ? 'Deleted' : 'Restored';
    return op.issues.length === 1 ? `${verb} ${op.issues[0].title}` : `${verb} ${op.issues.length} issues`;
  }
  const n = op.changes.length;
  const keys = Object.keys(op.changes[0]?.to ?? {});
  const what = keys.length === 1 ? keys[0] : 'issue';
  return n === 1 ? `Updated ${what}` : `Updated ${what} on ${n} issues`;
}
