// The history reducer: current data plus undo/redo stacks and the set of ops not yet confirmed.
// Pure, so the whole optimistic / rollback / undo contract is unit tested without a browser.
import { applyOp, invertOp, type Op } from './ops';
import type { Db } from './types';

export interface StoreState {
  db: Db;
  undo: Op[];
  redo: Op[];
  pending: string[];
}

export type StoreAction =
  | { type: 'do'; op: Op }
  | { type: 'confirmed'; opId: string }
  | { type: 'failed'; opId: string }
  | { type: 'undo'; inverse: Op }
  | { type: 'redo'; op: Op };

const LIMIT = 100;

export function initStore(db: Db): StoreState {
  return { db, undo: [], redo: [], pending: [] };
}

export function storeReducer(s: StoreState, a: StoreAction): StoreState {
  switch (a.type) {
    case 'do':
      return {
        db: applyOp(s.db, a.op),
        undo: [...s.undo, a.op].slice(-LIMIT),
        redo: [],
        pending: [...s.pending, a.op.opId],
      };
    case 'confirmed':
      return { ...s, pending: s.pending.filter((id) => id !== a.opId) };
    case 'failed': {
      const pending = s.pending.filter((id) => id !== a.opId);
      const op = s.undo.find((o) => o.opId === a.opId);
      // Already undone by the user: the server rejected a change that is no longer on screen.
      if (!op) return { ...s, pending };
      return { db: applyOp(s.db, invertOp(op)), undo: s.undo.filter((o) => o !== op), redo: s.redo, pending };
    }
    case 'undo': {
      const op = s.undo[s.undo.length - 1];
      if (!op) return s;
      return { db: applyOp(s.db, a.inverse), undo: s.undo.slice(0, -1), redo: [...s.redo, op], pending: [...s.pending, a.inverse.opId] };
    }
    case 'redo': {
      if (!s.redo.length) return s;
      return { db: applyOp(s.db, a.op), undo: [...s.undo, a.op], redo: s.redo.slice(0, -1), pending: [...s.pending, a.op.opId] };
    }
  }
}
