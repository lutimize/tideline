import {
  ArrowCounterClockwiseIcon,
  CloudSlashIcon,
  CommandIcon,
  KeyboardIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  StackIcon,
  TrayIcon,
  UserIcon,
  XIcon,
  LightningIcon,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createSyncServer } from './state/api';
import { describeOp, invertOp, makeCreate, makeDelete, makeUpdate, newOpId, type Op } from './state/ops';
import { browserStorage, load, save } from './state/persist';
import { countByView, flatOrder, groupByStatus, moveFocus } from './state/selectors';
import { initStore, storeReducer } from './state/store';
import {
  ME,
  MEMBERS,
  PRIORITIES,
  PRIORITY_LABEL,
  STATUSES,
  STATUS_LABEL,
  TEAM_KEY,
  VIEWS,
  VIEW_LABEL,
  type IssuePatch,
  type Priority,
  type Status,
  type View,
} from './state/types';
import { CreateDialog } from './ui/CreateDialog';
import { DetailPane } from './ui/DetailPane';
import { Avatar, PriorityIcon, StatusIcon } from './ui/icons';
import { IssueList } from './ui/IssueList';
import { Picker, type PickerItem } from './ui/Picker';
import { Shortcuts } from './ui/Shortcuts';
import { Toasts, type Toast } from './ui/Toasts';

type Field = 'status' | 'priority' | 'assignee';
type Overlay =
  | null
  | { kind: 'palette' }
  | { kind: 'create'; status: Status }
  | { kind: 'field'; field: Field; ids: string[] }
  | { kind: 'help' };

const VIEW_ICON: Record<View, typeof TrayIcon> = { active: LightningIcon, backlog: StackIcon, all: TrayIcon, mine: UserIcon };
const storage = browserStorage();
const boot = load(storage);
const params = new URLSearchParams(location.search);
const server = createSyncServer(Number(params.get('latency') ?? 350));
if (params.get('fail') === '1') server.setFailing(true);

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

export default function App() {
  const [store, dispatch] = useReducer(storeReducer, boot.db, initStore);
  const [view, setView] = useState<View>('active');
  const [query, setQuery] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<Status>>(new Set(['canceled']));
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [drawer, setDrawer] = useState(false);
  const [failing, setFailing] = useState(server.isFailing());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const toastSeq = useRef(0);
  const storeRef = useRef(store);
  storeRef.current = store;

  const { db } = store;
  const groups = useMemo(() => groupByStatus(db, view, query), [db, view, query]);
  const order = useMemo(() => flatOrder(groups, collapsed), [groups, collapsed]);
  const counts = useMemo(() => countByView(db), [db]);
  const openIssue = openId ? db.issues[openId] : undefined;

  // Ids touched by unconfirmed ops, so rows can show they are still syncing.
  const pendingIds = useMemo(() => {
    const ids = new Set<string>();
    const pend = new Set(store.pending);
    for (const op of [...store.undo, ...store.redo]) {
      if (!pend.has(op.opId)) continue;
      if (op.kind === 'create') ids.add(op.issue.id);
      else if (op.kind === 'update') op.changes.forEach((c) => ids.add(c.id));
    }
    return ids;
  }, [store.pending, store.undo, store.redo]);

  useEffect(() => {
    save(storage, db);
  }, [db]);

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++toastSeq.current;
    setToasts((ts) => [...ts.slice(-2), { ...t, id }]);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);

  const bootShown = useRef(false);
  useEffect(() => {
    if (bootShown.current) return; // StrictMode runs effects twice in development
    bootShown.current = true;
    if (boot.source === 'recovered') toast({ tone: 'error', text: 'Saved data could not be read. A copy was kept and sample data loaded.' });
    if (boot.source === 'migrated') toast({ tone: 'info', text: 'Saved data upgraded to the current format.' });
  }, [toast]);

  // Keep focus on something visible after filters, views or deletes change the list.
  useEffect(() => {
    if (focusId && order.includes(focusId)) return;
    setFocusId(order[0] ?? null);
  }, [order, focusId]);
  useEffect(() => {
    if (openId && !db.issues[openId]) setOpenId(null);
    setSelected((s) => {
      const kept = [...s].filter((id) => db.issues[id]);
      return kept.length === s.size ? s : new Set(kept);
    });
  }, [db, openId]);

  const sync = useCallback(
    (op: Op, retry: () => void) => {
      server.send(op).then(
        () => dispatch({ type: 'confirmed', opId: op.opId }),
        () => {
          dispatch({ type: 'failed', opId: op.opId });
          toast({ tone: 'error', text: `Sync failed, so this was reverted: ${describeOp(op)}.`, action: { label: 'Retry', run: retry } });
        },
      );
    },
    [toast],
  );

  const commit = useCallback(
    (op: Op | null, announce = false) => {
      if (!op) return;
      dispatch({ type: 'do', op });
      sync(op, () => commit({ ...op, opId: newOpId() }));
      if (announce) toast({ tone: 'info', text: describeOp(op), action: { label: 'Undo', run: () => undo() } });
    },
    [sync, toast],
  );

  const undo = useCallback(() => {
    const op = storeRef.current.undo.at(-1);
    if (!op) return toast({ tone: 'info', text: 'Nothing to undo.' });
    const inverse = invertOp(op);
    dispatch({ type: 'undo', inverse });
    sync(inverse, () => undefined);
  }, [sync, toast]);

  const redo = useCallback(() => {
    const op = storeRef.current.redo.at(-1);
    if (!op) return toast({ tone: 'info', text: 'Nothing to redo.' });
    const again = { ...op, opId: newOpId() };
    dispatch({ type: 'redo', op: again });
    sync(again, () => undefined);
  }, [sync, toast]);

  /** Selection wins over focus, so every action works on one issue or many the same way. */
  const targets = useCallback((): string[] => {
    if (selected.size) return [...selected];
    if (openId) return [openId];
    return focusId ? [focusId] : [];
  }, [selected, openId, focusId]);

  const patch = useCallback(
    (ids: string[], p: IssuePatch) => commit(makeUpdate(storeRef.current.db, ids, p, Date.now()), ids.length > 1),
    [commit],
  );

  const remove = useCallback(
    (ids: string[]) => {
      commit(makeDelete(storeRef.current.db, ids), true);
      setSelected(new Set());
    },
    [commit],
  );

  const toggleSelect = useCallback(
    (id: string, range: boolean) => {
      setSelected((s) => {
        const next = new Set(s);
        if (range && anchorId && order.includes(anchorId) && order.includes(id)) {
          const [a, b] = [order.indexOf(anchorId), order.indexOf(id)].sort((x, y) => x - y);
          order.slice(a, b + 1).forEach((x) => next.add(x));
        } else if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      setAnchorId(id);
      setFocusId(id);
    },
    [anchorId, order],
  );

  const openField = useCallback(
    (field: Field) => {
      const ids = targets();
      if (ids.length) setOverlay({ kind: 'field', field, ids });
    },
    [targets],
  );

  const toggleFailing = useCallback(() => {
    const on = !server.isFailing();
    server.setFailing(on);
    setFailing(on);
    toast({ tone: 'info', text: on ? 'Sync now rejects every save. Edits will roll back.' : 'Sync is back online.' });
  }, [toast]);

  const switchView = useCallback((v: View) => {
    setView(v);
    setSelected(new Set());
    setDrawer(false);
  }, []);

  // Global keyboard map. Typing in a field only reaches the shortcuts that must work everywhere.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOverlay((o) => (o?.kind === 'palette' ? null : { kind: 'palette' }));
        return;
      }
      if (overlay || isTyping(e.target)) return;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod || e.altKey) return;
      const key = e.key;
      const run = (fn: () => void) => {
        e.preventDefault();
        fn();
      };
      if (key === 'j' || key === 'ArrowDown') run(() => setFocusId((f) => moveFocus(order, f, 1)));
      else if (key === 'k' || key === 'ArrowUp') run(() => setFocusId((f) => moveFocus(order, f, -1)));
      else if (key === 'Enter' || key === 'o') run(() => focusId && setOpenId(focusId));
      else if (key === 'x' || key === 'X') run(() => focusId && toggleSelect(focusId, e.shiftKey));
      else if (key === 'c') run(() => setOverlay({ kind: 'create', status: view === 'backlog' ? 'backlog' : 'todo' }));
      else if (key === 's') run(() => openField('status'));
      else if (key === 'p') run(() => openField('priority'));
      else if (key === 'a') run(() => openField('assignee'));
      else if (key === 'i') run(() => patch(targets(), { assignee: ME }));
      else if (key === 'Delete') run(() => remove(targets()));
      else if (key === '/') run(() => searchRef.current?.focus());
      else if (key === '?') run(() => setOverlay({ kind: 'help' }));
      else if (key === 'Escape') {
        if (openId) setOpenId(null);
        else if (selected.size) setSelected(new Set());
        else if (query) setQuery('');
        else if (drawer) setDrawer(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlay, order, focusId, openId, selected, query, drawer, view, undo, redo, toggleSelect, openField, patch, remove, targets]);

  function fieldItems(field: Field, ids: string[]): PickerItem[] {
    const one = ids.length === 1 ? db.issues[ids[0]] : undefined;
    if (field === 'status')
      return STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s], icon: <StatusIcon status={s} />, current: one?.status === s }));
    if (field === 'priority')
      return PRIORITIES.map((p) => ({ id: String(p), label: PRIORITY_LABEL[p], icon: <PriorityIcon priority={p} />, current: one?.priority === p }));
    return [
      { id: '', label: 'Unassigned', icon: <Avatar name={null} />, current: one ? one.assignee === null : false },
      ...MEMBERS.map((m) => ({ id: m.id, label: m.id === ME ? `${m.name} (you)` : m.name, icon: <Avatar name={m.name} />, current: one?.assignee === m.id })),
    ];
  }

  function paletteItems(): PickerItem[] {
    const has = targets().length > 0;
    const cmds: (PickerItem & { run: () => void })[] = [
      { id: 'create', label: 'Create new issue', hint: 'C', icon: <PlusIcon size={16} />, run: () => setOverlay({ kind: 'create', status: 'todo' }) },
      ...(has
        ? [
            { id: 'status', label: 'Change status', hint: 'S', icon: <StatusIcon status="in_progress" />, run: () => openField('status') },
            { id: 'priority', label: 'Change priority', hint: 'P', icon: <PriorityIcon priority={2} />, run: () => openField('priority') },
            { id: 'assign', label: 'Assign to...', hint: 'A', icon: <UserIcon size={16} />, run: () => openField('assignee') },
            { id: 'me', label: 'Assign to me', hint: 'I', icon: <UserIcon size={16} />, run: () => patch(targets(), { assignee: ME }) },
          ]
        : []),
      ...VIEWS.map((v) => {
        const Icon = VIEW_ICON[v];
        return { id: `view-${v}`, label: `Go to ${VIEW_LABEL[v]}`, keywords: 'view navigate', icon: <Icon size={16} />, run: () => switchView(v) };
      }),
      { id: 'undo', label: 'Undo', hint: 'Ctrl Z', icon: <ArrowCounterClockwiseIcon size={16} />, run: undo },
      { id: 'fail', label: failing ? 'Bring sync back online' : 'Simulate failing sync', keywords: 'offline error test', icon: <CloudSlashIcon size={16} />, run: toggleFailing },
      { id: 'help', label: 'Keyboard shortcuts', hint: '?', icon: <KeyboardIcon size={16} />, run: () => setOverlay({ kind: 'help' }) },
    ];
    const issues = Object.values(db.issues)
      .sort((a, b) => b.number - a.number)
      .map((i) => ({
        id: `open-${i.id}`,
        label: `${TEAM_KEY}-${i.number} ${i.title}`,
        icon: <StatusIcon status={i.status} />,
        run: () => {
          const v = view !== 'all' && !groupByStatus(db, view, '').some((g) => g.issues.some((x) => x.id === i.id)) ? 'all' : view;
          setView(v);
          setQuery('');
          setFocusId(i.id);
          setOpenId(i.id);
        },
      }));
    return [...cmds, ...issues];
  }

  const paletteList = overlay?.kind === 'palette' ? paletteItems() : [];
  const totalShown = groups.reduce((n, g) => n + g.issues.length, 0);

  return (
    <div className={`app${openIssue ? ' has-detail' : ''}`}>
      <aside className={`sidebar${drawer ? ' is-open' : ''}`} aria-label="Workspace">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            T
          </span>
          <span className="brand-name">Tideline</span>
          <button className="icon-btn drawer-close" onClick={() => setDrawer(false)} aria-label="Close menu">
            <XIcon size={16} />
          </button>
        </div>
        <button className="new-issue" onClick={() => setOverlay({ kind: 'create', status: 'todo' })}>
          <PlusIcon size={15} weight="bold" /> New issue <kbd>C</kbd>
        </button>
        <button className="nav-cmd" onClick={() => setOverlay({ kind: 'palette' })}>
          <CommandIcon size={15} /> Command menu <kbd>Ctrl K</kbd>
        </button>
        <nav className="views" aria-label="Views">
          {VIEWS.map((v) => {
            const Icon = VIEW_ICON[v];
            return (
              <button key={v} className={`view-link${v === view ? ' is-current' : ''}`} aria-current={v === view ? 'page' : undefined} onClick={() => switchView(v)}>
                <Icon size={16} />
                <span>{VIEW_LABEL[v]}</span>
                <span className="view-count">{counts[v]}</span>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <button className={`sync-toggle${failing ? ' is-failing' : ''}`} onClick={toggleFailing} aria-pressed={failing}>
            <CloudSlashIcon size={15} />
            {failing ? 'Sync failing (test mode)' : 'Simulate failing sync'}
          </button>
          <button className="nav-cmd" onClick={() => setOverlay({ kind: 'help' })}>
            <KeyboardIcon size={15} /> Shortcuts <kbd>?</kbd>
          </button>
        </div>
      </aside>
      {drawer && <div className="drawer-scrim" onClick={() => setDrawer(false)} aria-hidden />}

      <main className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Open menu">
            <ListIcon size={18} />
          </button>
          <h1 className="view-title">{VIEW_LABEL[view]}</h1>
          <span className="view-total">{totalShown}</span>
          <label className="filter">
            <MagnifyingGlassIcon size={15} aria-hidden />
            <input
              ref={searchRef}
              value={query}
              placeholder="Filter issues"
              aria-label="Filter issues"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' || e.key === 'Enter') {
                  e.preventDefault();
                  if (e.key === 'Escape') setQuery('');
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            <kbd>/</kbd>
          </label>
        </header>

        {selected.size > 0 && (
          <div className="bulkbar" role="toolbar" aria-label="Selected issues">
            <span>{selected.size} selected</span>
            <button className="btn" onClick={() => openField('status')}>
              Status <kbd>S</kbd>
            </button>
            <button className="btn" onClick={() => openField('priority')}>
              Priority <kbd>P</kbd>
            </button>
            <button className="btn" onClick={() => openField('assignee')}>
              Assign <kbd>A</kbd>
            </button>
            <button className="btn" onClick={() => remove([...selected])}>
              Delete
            </button>
            <button className="btn btn-quiet" onClick={() => setSelected(new Set())}>
              Clear <kbd>Esc</kbd>
            </button>
          </div>
        )}

        {totalShown === 0 ? (
          <div className="empty">
            {query ? (
              <>
                <h2>No issues match "{query}"</h2>
                <p>Try fewer words, an issue number such as {TEAM_KEY}-3, or another view.</p>
                <button className="btn" onClick={() => setQuery('')}>
                  Clear filter
                </button>
              </>
            ) : (
              <>
                <h2>{view === 'mine' ? 'Nothing assigned to you' : `No issues in ${VIEW_LABEL[view]}`}</h2>
                <p>Issues you create land here. Press C to add one without leaving the keyboard.</p>
                <button className="btn btn-primary" onClick={() => setOverlay({ kind: 'create', status: view === 'backlog' ? 'backlog' : 'todo' })}>
                  New issue
                </button>
              </>
            )}
          </div>
        ) : (
          <IssueList
            groups={groups}
            collapsed={collapsed}
            focusId={focusId}
            openId={openId}
            selected={selected}
            pendingIds={pendingIds}
            onToggleGroup={(s) =>
              setCollapsed((c) => {
                const n = new Set(c);
                if (n.has(s)) n.delete(s);
                else n.add(s);
                return n;
              })
            }
            onFocus={setFocusId}
            onOpen={(id) => {
              setFocusId(id);
              setOpenId(id);
            }}
            onToggleSelect={toggleSelect}
            onCreateIn={(s) => setOverlay({ kind: 'create', status: s })}
          />
        )}
      </main>

      {openIssue && (
        <DetailPane
          key={openIssue.id}
          issue={openIssue}
          saving={pendingIds.has(openIssue.id)}
          onPatch={(p) => patch([openIssue.id], p)}
          onPickField={(field) => setOverlay({ kind: 'field', field, ids: [openIssue.id] })}
          onDelete={() => remove([openIssue.id])}
          onClose={() => setOpenId(null)}
        />
      )}

      {overlay?.kind === 'palette' && (
        <Picker
          title="Command menu"
          placeholder="Type a command or search issues"
          items={paletteList}
          onClose={() => setOverlay(null)}
          onPick={(item) => {
            setOverlay(null);
            (item as PickerItem & { run: () => void }).run();
          }}
        />
      )}
      {overlay?.kind === 'field' && (
        <Picker
          title={`${overlay.field === 'assignee' ? 'Assign' : `Set ${overlay.field}`}${overlay.ids.length > 1 ? ` for ${overlay.ids.length} issues` : ''}`}
          placeholder={`Change ${overlay.field}`}
          items={fieldItems(overlay.field, overlay.ids)}
          numberKeys
          onClose={() => setOverlay(null)}
          onPick={(item) => {
            const p: IssuePatch =
              overlay.field === 'status'
                ? { status: item.id as Status }
                : overlay.field === 'priority'
                  ? { priority: Number(item.id) as Priority }
                  : { assignee: item.id || null };
            setOverlay(null);
            patch(overlay.ids, p);
          }}
        />
      )}
      {overlay?.kind === 'create' && (
        <CreateDialog
          nextNumber={db.nextNumber}
          initialStatus={overlay.status}
          onClose={() => setOverlay(null)}
          onCreate={(f, keepOpen) => {
            const op = makeCreate(storeRef.current.db, f, Date.now());
            commit(op);
            if (op.kind === 'create') {
              toast({ tone: 'info', text: `Created ${TEAM_KEY}-${op.issue.number}`, action: { label: 'Open', run: () => setOpenId(op.issue.id) } });
              setFocusId(op.issue.id);
            }
            if (!keepOpen) setOverlay(null);
          }}
        />
      )}
      {overlay?.kind === 'help' && <Shortcuts onClose={() => setOverlay(null)} />}
      <Toasts toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
