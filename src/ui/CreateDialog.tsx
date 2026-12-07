import { useEffect, useRef, useState } from 'react';
import { MEMBERS, PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, TEAM_KEY, type Priority, type Status } from '../state/types';

interface Props {
  nextNumber: number;
  initialStatus: Status;
  onCreate: (fields: { title: string; description: string; status: Status; priority: Priority; assignee: string | null }, keepOpen: boolean) => void;
  onClose: () => void;
}

export function CreateDialog({ nextNumber, initialStatus, onCreate, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<Status>(initialStatus);
  const [priority, setPriority] = useState<Priority>(0);
  const [assignee, setAssignee] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [keepOpen, setKeepOpen] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => titleRef.current?.focus(), []);

  function submit() {
    if (!title.trim()) {
      setError('Give the issue a title before creating it.');
      titleRef.current?.focus();
      return;
    }
    onCreate({ title, description, status, priority, assignee }, keepOpen);
    if (keepOpen) {
      setTitle('');
      setDescription('');
      setError('');
      titleRef.current?.focus();
    }
  }

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="create"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
      >
        <h2 id="create-title" className="create-heading">
          New issue <span className="create-num">{TEAM_KEY}-{nextNumber}</span>
        </h2>
        <label className="field">
          <span className="field-label">Title</span>
          <input
            ref={titleRef}
            name="title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            aria-invalid={!!error}
            aria-describedby={error ? 'create-error' : undefined}
            autoComplete="off"
          />
          {error && (
            <span id="create-error" className="field-error" role="alert">
              {error}
            </span>
          )}
        </label>
        <label className="field">
          <span className="field-label">Description</span>
          <textarea name="description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="create-props">
          <label className="field">
            <span className="field-label">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Priority</span>
            <select value={priority} onChange={(e) => setPriority(Number(e.target.value) as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Assignee</span>
            <select value={assignee ?? ''} onChange={(e) => setAssignee(e.target.value || null)}>
              <option value="">Unassigned</option>
              {MEMBERS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <footer className="create-foot">
          <label className="keep">
            <input type="checkbox" checked={keepOpen} onChange={(e) => setKeepOpen(e.target.checked)} /> Create more
          </label>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Create issue <kbd>Ctrl Enter</kbd>
          </button>
        </footer>
      </form>
    </div>
  );
}
