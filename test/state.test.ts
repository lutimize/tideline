import { describe, expect, it } from 'vitest';
import { fuzzyScore, rank } from '../src/state/fuzzy';
import { applyOp, invertOp, makeCreate, makeDelete, makeUpdate } from '../src/state/ops';
import { BACKUP_KEY, KEY, load, save, type KV } from '../src/state/persist';
import { seedDb } from '../src/state/seed';
import { compareIssues, flatOrder, groupByStatus, moveFocus } from '../src/state/selectors';
import { initStore, storeReducer } from '../src/state/store';

const T = Date.UTC(2026, 11, 2, 12);

function memKV(init: Record<string, string> = {}): KV & { data: Record<string, string> } {
  const data = { ...init };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => void (data[k] = v) };
}

describe('ops', () => {
  it('create then invert removes the issue and keeps numbering moving forward', () => {
    const db = seedDb();
    const op = makeCreate(db, { title: '  New thing  ' }, T);
    const after = applyOp(db, op);
    expect(op.kind === 'create' && op.issue.title).toBe('New thing');
    expect(after.nextNumber).toBe(db.nextNumber + 1);
    const back = applyOp(after, invertOp(op));
    expect(Object.keys(back.issues)).toEqual(Object.keys(db.issues));
  });

  it('update skips issues that would not change and returns null for a no-op', () => {
    const db = seedDb();
    const [a, b] = Object.values(db.issues);
    expect(makeUpdate(db, [a.id], { status: a.status }, T)).toBeNull();
    const op = makeUpdate(db, [a.id, b.id], { status: a.status }, T);
    expect(op?.kind === 'update' && op.changes.map((c) => c.id)).toEqual(a.status === b.status ? false : [b.id]);
  });

  it('bulk update inverts to the exact previous values of every issue', () => {
    const db = seedDb();
    const ids = Object.keys(db.issues).slice(0, 5);
    const op = makeUpdate(db, ids, { priority: 1, status: 'done' }, T)!;
    const after = applyOp(db, op);
    ids.forEach((id) => expect(after.issues[id]).toMatchObject({ priority: 1, status: 'done' }));
    const back = applyOp(after, invertOp(op));
    ids.forEach((id) => {
      expect(back.issues[id].priority).toBe(db.issues[id].priority);
      expect(back.issues[id].status).toBe(db.issues[id].status);
    });
  });

  it('delete inverts to restore, and restore inverts to delete', () => {
    const db = seedDb();
    const ids = Object.keys(db.issues).slice(0, 2);
    const del = makeDelete(db, ids)!;
    const gone = applyOp(db, del);
    expect(ids.every((id) => !gone.issues[id])).toBe(true);
    const restore = invertOp(del);
    expect(restore.kind).toBe('restore');
    expect(applyOp(gone, restore).issues).toEqual(db.issues);
    expect(invertOp(restore).kind).toBe('delete');
  });
});

describe('store: optimistic, rollback, undo, redo', () => {
  it('applies immediately and marks the op pending until confirmed', () => {
    const s0 = initStore(seedDb());
    const op = makeCreate(s0.db, { title: 'Optimistic' }, T);
    const s1 = storeReducer(s0, { type: 'do', op });
    expect(Object.values(s1.db.issues).some((i) => i.title === 'Optimistic')).toBe(true);
    expect(s1.pending).toEqual([op.opId]);
    expect(storeReducer(s1, { type: 'confirmed', opId: op.opId }).pending).toEqual([]);
  });

  it('rolls back only the failed op and leaves later successful ops in place', () => {
    const s0 = initStore(seedDb());
    const [a, b] = Object.values(s0.db.issues);
    const first = makeUpdate(s0.db, [a.id], { title: 'first edit' }, T)!;
    const s1 = storeReducer(s0, { type: 'do', op: first });
    const second = makeUpdate(s1.db, [b.id], { title: 'second edit' }, T)!;
    const s2 = storeReducer(s1, { type: 'do', op: second });
    const s3 = storeReducer(s2, { type: 'failed', opId: first.opId });
    expect(s3.db.issues[a.id].title).toBe(a.title);
    expect(s3.db.issues[b.id].title).toBe('second edit');
    expect(s3.undo.map((o) => o.opId)).toEqual([second.opId]);
    expect(s3.pending).toEqual([second.opId]);
  });

  it('undo then redo returns to the same data', () => {
    const s0 = initStore(seedDb());
    const op = makeUpdate(s0.db, Object.keys(s0.db.issues).slice(0, 3), { status: 'canceled' }, T)!;
    const s1 = storeReducer(s0, { type: 'do', op });
    const s2 = storeReducer(s1, { type: 'undo', inverse: invertOp(op) });
    expect(s2.db.issues).toEqual(s0.db.issues);
    expect(s2.redo).toHaveLength(1);
    const s3 = storeReducer(s2, { type: 'redo', op: { ...op, opId: 'again' } });
    expect(s3.db.issues).toEqual(s1.db.issues);
    expect(s3.redo).toHaveLength(0);
  });

  it('a new change clears the redo stack', () => {
    const s0 = initStore(seedDb());
    const op = makeCreate(s0.db, { title: 'x' }, T);
    const s1 = storeReducer(storeReducer(s0, { type: 'do', op }), { type: 'undo', inverse: invertOp(op) });
    const s2 = storeReducer(s1, { type: 'do', op: makeCreate(s1.db, { title: 'y' }, T) });
    expect(s2.redo).toEqual([]);
  });
});

describe('selectors', () => {
  it('sorts urgent first and no-priority last', () => {
    const db = seedDb();
    const sorted = Object.values(db.issues).sort(compareIssues);
    expect(sorted[0].priority).toBe(1);
    expect(sorted[sorted.length - 1].priority).toBe(0);
  });

  it('keyboard order skips collapsed groups and clamps at the ends', () => {
    const db = seedDb();
    const groups = groupByStatus(db, 'all', '');
    const order = flatOrder(groups, new Set(['done']));
    expect(order.some((id) => db.issues[id].status === 'done')).toBe(false);
    expect(moveFocus(order, null, 1)).toBe(order[0]);
    expect(moveFocus(order, order[order.length - 1], 1)).toBe(order[order.length - 1]);
    expect(moveFocus([], null, 1)).toBeNull();
  });

  it('filters by query, including issue numbers', () => {
    const db = seedDb();
    const hits = groupByStatus(db, 'all', 'palette').flatMap((g) => g.issues);
    expect(hits.map((i) => i.number)).toEqual([1]);
    expect(groupByStatus(db, 'all', 'TID-6').flatMap((g) => g.issues).map((i) => i.number)).toEqual([6]);
    expect(groupByStatus(db, 'all', 'nothing matches this').flatMap((g) => g.issues)).toEqual([]);
  });

  it("'mine' shows only my open issues", () => {
    const db = seedDb();
    const mine = groupByStatus(db, 'mine', '').flatMap((g) => g.issues);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((i) => i.assignee === 'u-jiin' && i.status !== 'done' && i.status !== 'canceled')).toBe(true);
  });
});

describe('fuzzy', () => {
  it('matches subsequences and prefers word starts', () => {
    expect(fuzzyScore('cpl', 'command palette')).toBeGreaterThan(0);
    expect(fuzzyScore('xyz', 'command palette')).toBe(0);
    expect(rank('st', ['list', 'Set status'], (s) => s)[0]).toBe('Set status');
  });
});

describe('persistence', () => {
  it('round-trips saved data', () => {
    const kv = memKV();
    const db = applyOp(seedDb(), makeCreate(seedDb(), { title: 'kept' }, T));
    expect(save(kv, db)).toBe(true);
    expect(load(kv)).toEqual({ db, source: 'saved' });
  });

  it('starts from sample data when nothing is saved', () => {
    expect(load(memKV()).source).toBe('seed');
    expect(load(null).source).toBe('seed');
  });

  it('migrates schema v1', () => {
    const v1 = { version: 1, items: [{ key: 'TID-7', title: 'Old', state: 'in_progress', prio: 2, owner: 'u-hana', tags: ['bug'] }, { key: 'TID-9', title: 'Odd state', state: 'weird' }] };
    const r = load(memKV({ [KEY]: JSON.stringify(v1) }));
    expect(r.source).toBe('migrated');
    const issues = Object.values(r.db.issues);
    expect(issues.find((i) => i.number === 7)).toMatchObject({ title: 'Old', status: 'in_progress', priority: 2, assignee: 'u-hana', labels: ['bug'] });
    expect(issues.find((i) => i.number === 9)?.status).toBe('backlog');
    expect(r.db.nextNumber).toBe(10);
  });

  it('keeps unreadable data aside instead of crashing', () => {
    const kv = memKV({ [KEY]: '{not json' });
    const r = load(kv);
    expect(r.source).toBe('recovered');
    expect(kv.data[BACKUP_KEY]).toBe('{not json');
    expect(Object.keys(r.db.issues).length).toBeGreaterThan(0);
  });

  it('survives storage that throws', () => {
    const kv: KV = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(load(kv).source).toBe('seed');
    expect(save(kv, seedDb())).toBe(false);
  });
});
