import { XIcon } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';

export const SHORTCUTS: [string, string][] = [
  ['Ctrl K', 'Command menu'],
  ['C', 'New issue'],
  ['J / K', 'Move down / up'],
  ['Enter', 'Open issue'],
  ['X', 'Select issue'],
  ['Shift X', 'Select range'],
  ['S', 'Set status'],
  ['P', 'Set priority'],
  ['A', 'Assign'],
  ['I', 'Assign to me'],
  ['Delete', 'Delete issue'],
  ['/', 'Filter list'],
  ['Ctrl Z', 'Undo'],
  ['Ctrl Shift Z', 'Redo'],
  ['Esc', 'Close or clear selection'],
  ['?', 'This sheet'],
];

export function Shortcuts({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape' || e.key === '?') {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <header className="sheet-head">
          <h2 id="sheet-title">Keyboard shortcuts</h2>
          <button ref={ref} className="icon-btn" onClick={onClose} aria-label="Close shortcuts">
            <XIcon size={16} />
          </button>
        </header>
        <dl className="sheet-list">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="sheet-row">
              <dt>{v}</dt>
              <dd>
                {k.split(' ').map((part) => (
                  <kbd key={part}>{part}</kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
