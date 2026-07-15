import { create } from 'zustand';
import type { TaskStatus, Priority } from '@/types/api';

export type StatusFilter = TaskStatus | 'all';
export type PriorityFilter = Priority | 'all';

interface FiltersState {
  status: StatusFilter;
  priority: PriorityFilter;
  assignee: string;
  projectId: string | 'all';
  search: string;
  setStatus: (s: StatusFilter) => void;
  setPriority: (p: PriorityFilter) => void;
  setAssignee: (a: string) => void;
  setProject: (p: string | 'all') => void;
  setSearch: (s: string) => void;
  reset: () => void;
}

export const useFiltersStore = create<FiltersState>((set) => ({
  status: 'all',
  priority: 'all',
  assignee: 'all',
  projectId: 'all',
  search: '',
  setStatus: (status) => set({ status }),
  setPriority: (priority) => set({ priority }),
  setAssignee: (assignee) => set({ assignee }),
  setProject: (projectId) => set({ projectId }),
  setSearch: (search) => set({ search }),
  reset: () =>
    set({ status: 'all', priority: 'all', assignee: 'all', projectId: 'all', search: '' }),
}));

interface UiState {
  autoRefresh: boolean;
  intervalSeconds: number;
  setRefresh: (autoRefresh: boolean, intervalSeconds: number) => void;
  toggleAutoRefresh: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  autoRefresh: true,
  intervalSeconds: 30,
  setRefresh: (autoRefresh, intervalSeconds) => set({ autoRefresh, intervalSeconds }),
  toggleAutoRefresh: () => set((s) => ({ autoRefresh: !s.autoRefresh })),
}));

export type TimeRange = '7d' | '30d' | '90d' | '365d' | 'all' | 'custom';
export type TimeGranularity = 'week' | 'month' | 'quarter' | 'year';

interface TimelineState {
  timeRange: TimeRange;
  viewMode: 'list' | 'gantt';
  granularity: TimeGranularity;
  customStart: string;
  customEnd: string;
  setTimeRange: (r: TimeRange) => void;
  setViewMode: (m: 'list' | 'gantt') => void;
  setGranularity: (g: TimeGranularity) => void;
  setCustomRange: (start: string, end: string) => void;
}

export const useTimelineStore = create<TimelineState>((set) => ({
  timeRange: 'all',
  viewMode: 'list',
  granularity: 'month',
  customStart: '',
  customEnd: '',
  setTimeRange: (timeRange) => set({ timeRange }),
  setViewMode: (viewMode) => set({ viewMode }),
  setGranularity: (granularity) => set({ granularity }),
  setCustomRange: (customStart, customEnd) => set({ customStart, customEnd }),
}));
