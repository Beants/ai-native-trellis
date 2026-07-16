export type TaskStatus = 'planning' | 'in_progress' | 'completed';
export type Priority = 'P0' | 'P1' | 'P2' | 'P3';
export type WorktreeType = 'main' | 'orca' | 'multica';

export interface ProjectRef {
  id: string;
  name: string;
  path: string;
  hidden: boolean;
  starred?: boolean;
  sortOrder?: number;
}

export interface Config {
  version: 1;
  projects: ProjectRef[];
  multica: { workspacesRoot: string };
  refresh: { autoRefresh: boolean; intervalSeconds: number };
  hiddenWorktrees: string[];
  marketplace: MarketplaceConfig;
}

export interface Task {
  id: string;
  name: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  creator: string;
  assignee: string;
  createdAt: string;
  completedAt: string | null;
  branch: string | null;
  base_branch: string | null;
  worktree_path: string | null;
  pr_url: string | null;
  subtasks: string[];
  children: string[];
  parent: string | null;
}

export interface RichTask extends Task {
  projectId: string;
  hasPrd: boolean;
  hasDesign: boolean;
  hasImplement: boolean;
  lastActivityAt: string;
  isArchived: boolean;
}

export interface Worktree {
  type: WorktreeType;
  path: string;
  branch: string | null;
  projectName: string;
  dirty?: boolean;
  ahead?: number;
  behind?: number;
  lastCommitMessage?: string | null;
  lastCommitDate?: string | null;
}

export interface SpecIndexEntry {
  title: string;
  path: string;
  description: string;
}

export interface SpecIndex {
  package: string;
  title: string;
  entries: SpecIndexEntry[];
}

export interface ProjectData {
  id: string;
  name: string;
  path: string;
  configSummary: { packages: string[]; defaultPackage: string | null };
  specIndexes: SpecIndex[];
  tasks: RichTask[];
  worktrees: Worktree[];
  developers: string[];
  lastActivityAt: string;
  scanError?: string;
}

export type HealthLevel = 'green' | 'yellow' | 'red';

export interface ProjectHealth {
  level: HealthLevel;
  stuckCount: number;
  label: string;
}

export interface OverviewProject {
  id: string;
  name: string;
  taskCounts: { planning: number; in_progress: number; completed: number };
  worktreeCount: number;
  lastActivityAt: string;
  scanError?: string;
  health: ProjectHealth;
}

export interface OverviewData {
  projects: OverviewProject[];
  scannedAt: string;
}

export interface TaskDetail {
  task: RichTask;
  taskDir: string;
  prd: string | null;
  design: string | null;
  implement: string | null;
}

export type AttentionSeverity = 'critical' | 'warning' | 'info';
export type AttentionKind =
  | 'stale-task' | 'gate-failure' | 'soft-scar'
  | 'baseline-regression' | 'dirty-worktree' | 'missing-plan';

export interface AttentionItem {
  severity: AttentionSeverity;
  kind: AttentionKind;
  projectId: string;
  taskId?: string;
  title: string;
  evidence?: string[];
}

export interface AttentionResponse {
  items: AttentionItem[];
  count: number;
}

export interface GateResultEvent {
  schema: number;
  ts: string;
  task: string;
  phase: string;
  gate: string;
  command: string;
  status: 'pass' | 'fail' | 'warn' | 'skipped';
  duration_ms: number;
  hard: boolean;
  summary: string;
  evidence: string[];
  new_failures: number;
}

export interface EvidenceSummary {
  total: number;
  pass: number;
  fail: number;
  warn: number;
  skipped: number;
  hardFailures: number;
  softScars: number;
  latestAt: string | null;
  recentEvents: GateResultEvent[];
}

export interface BaselineDiffSummary {
  blocking: boolean;
  newFailures: string[];
  knownFailures: string[];
  resolvedFailures: string[];
  beforeAt: string | null;
  afterAt: string | null;
}

export interface EvidenceRuntime {
  evidenceSummary: EvidenceSummary | null;
  baselineDiff: BaselineDiffSummary | null;
}

export interface PlanReadiness {
  status: string | null;
  sourceIndexReady: boolean;
  prdReady: boolean;
  designReady: boolean;
  implementReady: boolean;
  selfCheckPassed: boolean;
  specFreezeConfirmed: boolean;
}

export interface ParsedSession {
  sessionNumber: number;
  title: string;
  date: string;
  task: string;
  branch: string;
  summary: string;
  commitHashes: string[];
  rawMarkdown: string;
}

export interface JournalEntry {
  projectId: string;
  projectName: string;
  developer: string;
  fileName: string;
  fileDate: string;
  content: string;
  lineCount: number;
  sessions: ParsedSession[];
}

export interface DeveloperInfo {
  developer: string;
  projectId: string;
  projectName: string;
  sessionCount: number;
  lastActive: string;
}

export interface JournalSearchResult {
  projectId: string;
  projectName: string;
  developer: string;
  sessionNumber: number;
  title: string;
  date: string;
  snippet: string;
  commitHashes: string[];
}

export interface MemSession {
  platform: string;
  sessionId: string;
  cwd: string;
  startedAt: string;
  messageCount: number;
}

export interface ActivityItem {
  ts: string;
  kind: 'journal-session' | 'gate-result' | 'task-status' | 'mem-session' | 'channel-event';
  projectId: string;
  projectName: string;
  title: string;
  detail?: string;
  developer?: string;
  taskId?: string;
}

export interface ChannelInfo {
  project: string;
  channelName: string;
  eventCount: number;
  lastEvent: string;
}

// ============ Workflow version detection ============

export interface MarketplaceConfig {
  source: string;
  localPath?: string;
  /** HTTP proxy for github raw + npm (e.g. http://localhost:7890). GitLab uses glab. */
  proxy?: string;
}

export type FileDriftStatus =
  | 'unmodified' | 'modified' | 'untracked' | 'deleted' | 'drifted' | 'upstream-only';

export interface FileDrift {
  path: string;
  baselineHash: string | null;
  currentHash: string | null;
  upstreamHash: string | null;
  status: FileDriftStatus;
}

export interface CoreRuntimeStatus {
  localVersion: string | null;
  latestVersion: string | null;
  versionStatus: 'latest' | 'behind' | 'ahead' | 'unknown';
  driftFiles: FileDrift[];
  modifiedCount: number;
}

export interface CustomWorkflowStatus {
  id: string;
  source: 'native' | 'marketplace';
  identifiedBy: 'hash-present' | 'bundle-dir' | 'content-match' | 'unknown';
  upstreamReachable: boolean;
  driftFiles: FileDrift[];
  driftCount: number;
  sourceProvider?: 'github' | 'gitlab';
  sourceHost?: string;
}

export type WorkflowOverallStatus =
  | 'up-to-date' | 'core-modified' | 'workflow-drifted' | 'behind' | 'unknown';

export interface WorkflowVersionStatus {
  projectId: string;
  core: CoreRuntimeStatus;
  workflow: CustomWorkflowStatus;
  lastSyncAt: string | null;
  checkedAt: string;
  overall: WorkflowOverallStatus;
  error?: string;
}

export interface SearchResult {
  projectId: string;
  taskId?: string;
  title: string;
  status?: string;
  source: 'task' | 'spec' | 'journal';
  matchedIn: string;
  snippet: string;
  path?: string;
}
