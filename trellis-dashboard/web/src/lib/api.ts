import type {
  Config,
  OverviewData,
  ProjectData,
  TaskDetail,
  Task,
  AttentionResponse,
  EvidenceRuntime,
  PlanReadiness,
  JournalEntry,
  DeveloperInfo,
  JournalSearchResult,
  MemSession,
  ActivityItem,
  ChannelInfo,
  WorkflowVersionStatus,
  SearchResult,
} from '@/types/api';

export interface SpecContent {
  projectId: string;
  package: string;
  fileName: string;
  content: string;
  filePath: string;
}

const BASE = '/api';

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: { message: res.statusText } }));
    throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview: () => fetchJson<OverviewData>('/projects'),
  getProject: (id: string) => fetchJson<ProjectData>(`/projects/${id}`),
  getTask: (projectId: string, taskId: string) =>
    fetchJson<TaskDetail>(`/tasks/${projectId}/${taskId}`),
  getConfig: () => fetchJson<Config>('/config'),
  updateConfig: (cfg: Config) =>
    fetchJson<Config>('/config', { method: 'PUT', body: JSON.stringify(cfg) }),
  scanWorktrees: () => fetchJson<{ scanned: number }>('/scan-worktrees', { method: 'POST' }),
  refresh: () => fetchJson<{ scanned: number }>('/refresh', { method: 'POST' }),
  getSpec: (pid: string, pkg: string, fileName: string) =>
    fetchJson<SpecContent>(`/projects/${pid}/spec/${pkg}/${fileName}`),
  patchTask: (pid: string, tid: string, updates: { status?: string; priority?: string }) =>
    fetchJson<{ ok: boolean; task: Task }>(`/tasks/${pid}/${tid}`, { method: 'PATCH', body: JSON.stringify(updates) }),
  createTask: (pid: string, data: { title: string; status?: string; priority?: string }) =>
    fetchJson<{ ok: boolean; task: Task; taskDir: string }>(`/tasks/${pid}`, { method: 'POST', body: JSON.stringify(data) }),
  search: (q: string, source: 'all' | 'task' | 'spec' | 'journal' = 'all') =>
    fetchJson<{ results: SearchResult[] }>(`/search?q=${encodeURIComponent(q)}&source=${source}`),
  getJournal: (params?: { developer?: string; q?: string; full?: boolean }) =>
    fetchJson<{ entries: JournalEntry[] }>(`/journal${params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v) as string[][]).toString() : ''}`),
  getJournalDevelopers: () =>
    fetchJson<{ developers: DeveloperInfo[] }>('/journal/developers'),
  searchJournal: (q: string) =>
    fetchJson<{ results: JournalSearchResult[] }>(`/journal/search?q=${encodeURIComponent(q)}`),
  getMemSessions: (cwd?: string) =>
    fetchJson<{ sessions: MemSession[]; error?: string }>(`/journal/mem${cwd ? `?cwd=${encodeURIComponent(cwd)}` : ''}`),
  getActivity: (params?: { project?: string; limit?: number }) =>
    fetchJson<{ items: ActivityItem[]; total: number }>(`/journal/activity${params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v) as string[][]).toString() : ''}`),
  getChannels: () =>
    fetchJson<{ channels: ChannelInfo[] }>('/journal/channels'),
  getAttention: () =>
    fetchJson<AttentionResponse>('/overview/attention'),
  getProjectAttention: (projectId: string) =>
    fetchJson<AttentionResponse>(`/projects/${projectId}/attention`),
  getTaskEvidence: (projectId: string, taskId: string) =>
    fetchJson<{ taskId: string } & EvidenceRuntime>(`/projects/${projectId}/tasks/${taskId}/evidence`),
  getTaskBaseline: (projectId: string, taskId: string) =>
    fetchJson<{ taskId: string; baselineDiff: EvidenceRuntime['baselineDiff'] }>(`/projects/${projectId}/tasks/${taskId}/baseline`),
  getTaskReadiness: (projectId: string, taskId: string) =>
    fetchJson<{ taskId: string; readiness: PlanReadiness }>(`/projects/${projectId}/tasks/${taskId}/plan-readiness`),
  getWorkflowVersion: (projectId: string, force = false) =>
    fetchJson<{ status: WorkflowVersionStatus }>(`/projects/${projectId}/workflow-version${force ? '?force=1' : ''}`),
};
