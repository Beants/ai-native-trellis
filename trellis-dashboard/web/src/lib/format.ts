import { formatDistanceToNow, format } from 'date-fns';
import type { TaskStatus, Priority } from '@/types/api';

export function formatRelativeTime(iso: string): string {
  const d = new Date(iso);
  if (!isValidDate(d)) return '—';
  return formatDistanceToNow(d, { addSuffix: true });
}

function isValidDate(d: Date): boolean {
  return !isNaN(d.getTime()) && d.getTime() > 0;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (d.getTime() === 0) return '—';
  return format(d, 'yyyy-MM-dd');
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  planning: 'Planning',
  in_progress: 'In Progress',
  completed: 'Completed',
};

const STATUS_COLOR: Record<TaskStatus, string> = {
  planning: 'bg-amber-100 text-amber-900',
  in_progress: 'bg-blue-100 text-blue-900',
  completed: 'bg-neutral-200 text-neutral-700',
};

export function statusLabel(s: TaskStatus): string {
  return STATUS_LABEL[s];
}

export function statusColor(s: TaskStatus): string {
  return STATUS_COLOR[s];
}

const PRIORITY_COLOR: Record<Priority, string> = {
  P0: 'bg-red-100 text-red-900',
  P1: 'bg-orange-100 text-orange-900',
  P2: 'bg-neutral-100 text-neutral-700',
  P3: 'bg-neutral-50 text-neutral-500',
};

export function priorityColor(p: Priority): string {
  return PRIORITY_COLOR[p];
}
