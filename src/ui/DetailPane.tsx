import { TrashIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { LABELS, MEMBERS, PRIORITY_LABEL, STATUS_LABEL, TEAM_KEY, type Issue, type IssuePatch } from '../state/types';
import { Avatar, PriorityIcon, StatusIcon } from './icons';

const full = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

interface Props {
  issue: Issue;
  saving: boolean;
  onPatch: (patch: IssuePatch) => void;
  onPickField: (field: 'status' | 'priority' | 'assignee') => void;
  onDelete: () => void;
  onClose: () => void;
}

/** Text fields keep a local draft and commit once, on blur or Enter, so one edit is one undo step. */
function useDraft(value: string, commit: (v: string) => void) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setDraft(value);
  }
  return { draft, setDraft, flush: () => draft !== value && commit(draft) };
}

export function DetailPane({ issue, saving, onPatch, onPickField, onDelete, onClose }: Props) {
  const title = useDraft(issue.title, (v) => (v.trim() ? onPatch({ title: v.trim() }) : title.setDraft(issue.title)));
  const desc = useDraft(issue.description, (v) => onPatch({ description: v }));
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const assignee = MEMBERS.find((m) => m.id === issue.assignee)?.name ?? null;

  useEffect(() => {
    const el = titleRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [title.draft]);

  return (
    <aside className="detail" aria-label={`${TEAM_KEY}-${issue.number} details`}>
      <header className="detail-head">
        <span className="detail-id">
          {TEAM_KEY}-{issue.number}
        </span>
        <span className="detail-sync" aria-live="polite">
          {saving ? 'Saving' : 'Saved'}
        </span>
        <button className="icon-btn" onClick={onDelete} aria-label="Delete issue" title="Delete (Delete)">
          <TrashIcon size={16} />
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Close details" title="Close (Esc)">
          <XIcon size={16} />
        </button>
      </header>

      <textarea
        ref={titleRef}
        className="detail-title"
        rows={1}
        value={title.draft}
        aria-label="Title"
        onChange={(e) => title.setDraft(e.target.value.replace(/\n/g, ''))}
        onBlur={title.flush}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.target as HTMLTextAreaElement).blur();
          }
          if (e.key === 'Escape') {
            title.setDraft(issue.title);
            (e.target as HTMLTextAreaElement).blur();
          }
        }}
      />
      <textarea
        className="detail-desc"
        value={desc.draft}
        placeholder="Add a description"
        aria-label="Description"
        onChange={(e) => desc.setDraft(e.target.value)}
        onBlur={desc.flush}
        onKeyDown={(e) => {
          if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
        }}
      />

      <dl className="props">
        <dt>Status</dt>
        <dd>
          <button className="prop-btn" onClick={() => onPickField('status')}>
            <StatusIcon status={issue.status} /> {STATUS_LABEL[issue.status]} <kbd>S</kbd>
          </button>
        </dd>
        <dt>Priority</dt>
        <dd>
          <button className="prop-btn" onClick={() => onPickField('priority')}>
            <PriorityIcon priority={issue.priority} /> {PRIORITY_LABEL[issue.priority]} <kbd>P</kbd>
          </button>
        </dd>
        <dt>Assignee</dt>
        <dd>
          <button className="prop-btn" onClick={() => onPickField('assignee')}>
            <Avatar name={assignee} /> {assignee ?? 'Unassigned'} <kbd>A</kbd>
          </button>
        </dd>
        <dt>Labels</dt>
        <dd className="label-set">
          {LABELS.map((l) => {
            const on = issue.labels.includes(l);
            return (
              <button
                key={l}
                className={`chip chip-${l} chip-toggle${on ? ' is-on' : ''}`}
                aria-pressed={on}
                onClick={() => onPatch({ labels: on ? issue.labels.filter((x) => x !== l) : [...issue.labels, l] })}
              >
                {l}
              </button>
            );
          })}
        </dd>
        <dt>Created</dt>
        <dd className="prop-text">{full.format(issue.createdAt)}</dd>
        <dt>Updated</dt>
        <dd className="prop-text">{full.format(issue.updatedAt)}</dd>
      </dl>
    </aside>
  );
}
