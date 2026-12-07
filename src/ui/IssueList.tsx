import { CaretDownIcon, PlusIcon } from '@phosphor-icons/react';
import { memo, useEffect, useRef } from 'react';
import type { Group } from '../state/selectors';
import { MEMBERS, STATUS_LABEL, TEAM_KEY, type Issue, type Status } from '../state/types';
import { Avatar, PriorityIcon, StatusIcon } from './icons';

const dateFmt = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
const memberName = (id: string | null) => MEMBERS.find((m) => m.id === id)?.name ?? null;

interface ListProps {
  groups: Group[];
  collapsed: ReadonlySet<Status>;
  focusId: string | null;
  openId: string | null;
  selected: ReadonlySet<string>;
  pendingIds: ReadonlySet<string>;
  onToggleGroup: (s: Status) => void;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
  onToggleSelect: (id: string, range: boolean) => void;
  onCreateIn: (s: Status) => void;
}

export function IssueList(p: ListProps) {
  return (
    <div className="list" role="listbox" aria-label="Issues" aria-multiselectable="true">
      {p.groups.map((g) => {
        const isCollapsed = p.collapsed.has(g.status);
        return (
          <section key={g.status} className="group" aria-label={STATUS_LABEL[g.status]}>
            <header className="group-head">
              <button
                className="group-toggle"
                onClick={() => p.onToggleGroup(g.status)}
                aria-expanded={!isCollapsed}
              >
                <CaretDownIcon size={12} weight="bold" className={isCollapsed ? 'caret is-collapsed' : 'caret'} aria-hidden />
                <StatusIcon status={g.status} />
                <span className="group-name">{STATUS_LABEL[g.status]}</span>
                <span className="group-count">{g.issues.length}</span>
              </button>
              <button className="icon-btn group-add" onClick={() => p.onCreateIn(g.status)} aria-label={`New issue in ${STATUS_LABEL[g.status]}`}>
                <PlusIcon size={14} weight="bold" />
              </button>
            </header>
            {!isCollapsed &&
              g.issues.map((issue) => (
                <Row
                  key={issue.id}
                  issue={issue}
                  focused={issue.id === p.focusId}
                  open={issue.id === p.openId}
                  selected={p.selected.has(issue.id)}
                  pending={p.pendingIds.has(issue.id)}
                  onFocus={p.onFocus}
                  onOpen={p.onOpen}
                  onToggleSelect={p.onToggleSelect}
                />
              ))}
          </section>
        );
      })}
    </div>
  );
}

interface RowProps {
  issue: Issue;
  focused: boolean;
  open: boolean;
  selected: boolean;
  pending: boolean;
  onFocus: (id: string) => void;
  onOpen: (id: string) => void;
  onToggleSelect: (id: string, range: boolean) => void;
}

const Row = memo(function Row({ issue, focused, open, selected, pending, onFocus, onOpen, onToggleSelect }: RowProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [focused]);
  const name = memberName(issue.assignee);
  return (
    <div
      ref={ref}
      role="option"
      id={`row-${issue.id}`}
      aria-selected={selected}
      data-issue={issue.number}
      className={`row${focused ? ' is-focused' : ''}${open ? ' is-open' : ''}${selected ? ' is-selected' : ''}${pending ? ' is-pending' : ''}`}
      onMouseMove={() => !focused && onFocus(issue.id)}
      onClick={(e) => {
        if (e.shiftKey || e.metaKey || e.ctrlKey) onToggleSelect(issue.id, e.shiftKey);
        else onOpen(issue.id);
      }}
    >
      <label className="row-check" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={selected} onChange={() => onToggleSelect(issue.id, false)} aria-label={`Select ${TEAM_KEY}-${issue.number}`} />
      </label>
      <span className="row-prio" title={`Priority`}>
        <PriorityIcon priority={issue.priority} />
      </span>
      <span className="row-id">
        {TEAM_KEY}-{issue.number}
      </span>
      <StatusIcon status={issue.status} />
      <span className="row-title">{issue.title}</span>
      <span className="row-meta">
        {issue.labels.map((l) => (
          <span key={l} className={`chip chip-${l}`}>
            {l}
          </span>
        ))}
        <time className="row-date" dateTime={new Date(issue.createdAt).toISOString()}>
          {dateFmt.format(issue.createdAt)}
        </time>
      </span>
      <span className="row-assignee" title={name ?? 'Unassigned'}>
        <Avatar name={name} />
      </span>
    </div>
  );
});
