// One filterable list used by the command palette and by every property menu (status, priority,
// assignee). Arrow keys or j/k move, Enter picks, number keys pick directly, Escape closes.
import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { rank } from '../state/fuzzy';

export interface PickerItem {
  id: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  current?: boolean;
  keywords?: string;
}

interface Props {
  title: string;
  placeholder: string;
  items: PickerItem[];
  onPick: (item: PickerItem) => void;
  onClose: () => void;
  numberKeys?: boolean;
}

export function Picker({ title, placeholder, items, onPick, onClose, numberKeys }: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const shown = useMemo(() => rank(query, items, (i) => `${i.label} ${i.keywords ?? ''}`), [query, items]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    setActive(Math.max(0, shown.findIndex((i) => i.current)));
  }, [shown]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function onKeyDown(e: React.KeyboardEvent) {
    const move = (d: number) => {
      e.preventDefault();
      setActive((a) => (shown.length ? (a + d + shown.length) % shown.length : 0));
    };
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) move(1);
    else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) move(-1);
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[active]) onPick(shown[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (numberKeys && !query && /^[1-9]$/.test(e.key)) {
      const item = shown[Number(e.key) - 1];
      if (item) {
        e.preventDefault();
        onPick(item);
      }
    }
  }

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="picker" role="dialog" aria-modal="true" aria-label={title} onKeyDown={onKeyDown}>
        <div className="picker-head">
          <span className="picker-title">{title}</span>
          <label className="picker-search">
            <MagnifyingGlassIcon size={16} aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              aria-label={placeholder}
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
            />
          </label>
        </div>
        <div className="picker-list" role="listbox" id={listId} ref={listRef}>
          {shown.length === 0 && <p className="picker-empty">No matches for "{query}"</p>}
          {shown.map((item, idx) => (
            <div
              key={item.id}
              id={`${listId}-${idx}`}
              data-idx={idx}
              role="option"
              aria-selected={idx === active}
              className={`picker-item${idx === active ? ' is-active' : ''}`}
              onMouseMove={() => setActive(idx)}
              onClick={() => onPick(item)}
            >
              <span className="picker-icon">{item.icon}</span>
              <span className="picker-label">{item.label}</span>
              {item.current && <span className="picker-current">Current</span>}
              {item.hint && <kbd>{item.hint}</kbd>}
              {numberKeys && !query && idx < 9 && !item.hint && <kbd>{idx + 1}</kbd>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
