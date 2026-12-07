// Domain model. Everything the UI shows is derived from `Db`; nothing visual lives here.

export const STATUSES = ['backlog', 'todo', 'in_progress', 'in_review', 'done', 'canceled'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  backlog: 'Backlog',
  todo: 'Todo',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
  canceled: 'Canceled',
};

/** 0 = no priority, 1 = urgent ... 4 = low (the order people sort by). */
export const PRIORITIES = [0, 1, 2, 3, 4] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = {
  0: 'No priority',
  1: 'Urgent',
  2: 'High',
  3: 'Medium',
  4: 'Low',
};

export interface Member {
  id: string;
  name: string;
}

export interface Issue {
  id: string;
  number: number;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assignee: string | null;
  labels: string[];
  createdAt: number;
  updatedAt: number;
}

export type IssuePatch = Partial<Pick<Issue, 'title' | 'description' | 'status' | 'priority' | 'assignee' | 'labels'>>;

export interface Db {
  version: 2;
  issues: Record<string, Issue>;
  nextNumber: number;
}

export const VIEWS = ['active', 'backlog', 'all', 'mine'] as const;
export type View = (typeof VIEWS)[number];
export const VIEW_LABEL: Record<View, string> = {
  active: 'Active',
  backlog: 'Backlog',
  all: 'All issues',
  mine: 'My issues',
};

export const ME = 'u-jiin';
export const MEMBERS: Member[] = [
  { id: 'u-jiin', name: 'Jiin' },
  { id: 'u-hana', name: 'Hana' },
  { id: 'u-dohyun', name: 'Dohyun' },
];
export const LABELS = ['bug', 'feature', 'design', 'infra'] as const;
export const TEAM_KEY = 'TID';
