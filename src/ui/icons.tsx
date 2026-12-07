import {
  CellSignalHighIcon,
  CellSignalLowIcon,
  CellSignalMediumIcon,
  CheckCircleIcon,
  CircleDashedIcon,
  CircleHalfIcon,
  CircleIcon,
  CircleNotchIcon,
  MinusIcon,
  WarningDiamondIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import type { Priority, Status } from '../state/types';

export function StatusIcon({ status, size = 15 }: { status: Status; size?: number }) {
  const props = { size, className: `status-icon s-${status}`, 'aria-hidden': true } as const;
  switch (status) {
    case 'backlog':
      return <CircleDashedIcon {...props} weight="bold" />;
    case 'todo':
      return <CircleIcon {...props} weight="bold" />;
    case 'in_progress':
      return <CircleHalfIcon {...props} weight="fill" />;
    case 'in_review':
      return <CircleNotchIcon {...props} weight="bold" />;
    case 'done':
      return <CheckCircleIcon {...props} weight="fill" />;
    case 'canceled':
      return <XCircleIcon {...props} weight="fill" />;
  }
}

export function PriorityIcon({ priority, size = 15 }: { priority: Priority; size?: number }) {
  const props = { size, className: `prio-icon p-${priority}`, 'aria-hidden': true } as const;
  switch (priority) {
    case 0:
      return <MinusIcon {...props} weight="bold" />;
    case 1:
      return <WarningDiamondIcon {...props} weight="fill" />;
    case 2:
      return <CellSignalHighIcon {...props} weight="fill" />;
    case 3:
      return <CellSignalMediumIcon {...props} weight="fill" />;
    case 4:
      return <CellSignalLowIcon {...props} weight="fill" />;
  }
}

export function Avatar({ name, size = 18 }: { name: string | null; size?: number }) {
  if (!name) return <span className="avatar avatar-empty" style={{ width: size, height: size }} aria-hidden />;
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden>
      {name[0]}
    </span>
  );
}
