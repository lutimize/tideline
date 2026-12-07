// Local persistence with a versioned schema. Reads never throw: unreadable data is kept aside
// under a backup key and the app starts from sample data, so a bad save cannot brick the page.
import { seedDb } from './seed';
import { PRIORITIES, STATUSES, type Db, type Issue } from './types';

export const KEY = 'tideline:db';
export const BACKUP_KEY = 'tideline:db:unreadable';

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export type LoadResult = { db: Db; source: 'saved' | 'migrated' | 'seed' | 'recovered' };

interface V1Issue {
  key: string;
  title: string;
  state: string;
  prio?: number;
  owner?: string | null;
  tags?: string[];
  created?: number;
}

/** Schema v1 kept issues in an array with different field names. */
function migrateV1(raw: { version: 1; items: V1Issue[] }): Db {
  const issues: Record<string, Issue> = {};
  let max = 0;
  for (const it of raw.items) {
    const number = Number(it.key.split('-')[1]) || max + 1;
    max = Math.max(max, number);
    const status = (STATUSES as readonly string[]).includes(it.state) ? (it.state as Issue['status']) : 'backlog';
    const priority = (PRIORITIES as readonly number[]).includes(it.prio ?? 0) ? ((it.prio ?? 0) as Issue['priority']) : 0;
    const id = `i-${number}-v1`;
    const t = it.created ?? 0;
    issues[id] = { id, number, title: it.title, description: '', status, priority, assignee: it.owner ?? null, labels: it.tags ?? [], createdAt: t, updatedAt: t };
  }
  return { version: 2, issues, nextNumber: max + 1 };
}

function isDb(v: unknown): v is Db {
  if (!v || typeof v !== 'object') return false;
  const d = v as Db;
  return d.version === 2 && typeof d.nextNumber === 'number' && !!d.issues && typeof d.issues === 'object' &&
    Object.values(d.issues).every((i) => typeof i?.id === 'string' && typeof i.title === 'string' && (STATUSES as readonly string[]).includes(i.status));
}

export function load(kv: KV | null): LoadResult {
  let text: string | null = null;
  try {
    text = kv?.getItem(KEY) ?? null;
  } catch {
    return { db: seedDb(), source: 'seed' };
  }
  if (text == null) return { db: seedDb(), source: 'seed' };
  try {
    const parsed = JSON.parse(text);
    if (isDb(parsed)) return { db: parsed, source: 'saved' };
    if (parsed?.version === 1 && Array.isArray(parsed.items)) return { db: migrateV1(parsed), source: 'migrated' };
  } catch {
    /* fall through to recovery */
  }
  try {
    kv?.setItem(BACKUP_KEY, text);
  } catch {
    /* storage full or blocked: nothing more we can keep */
  }
  return { db: seedDb(), source: 'recovered' };
}

export function save(kv: KV | null, db: Db): boolean {
  try {
    kv?.setItem(KEY, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
}

export function browserStorage(): KV | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
