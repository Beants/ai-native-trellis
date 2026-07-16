import { z } from 'zod';

// ============ Configuration ============

export const ProjectRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  hidden: z.boolean().default(false),
  starred: z.boolean().default(false),
  sortOrder: z.number().default(0),
});

export const MulticaConfigSchema = z.object({
  workspacesRoot: z.string(),
});

export const RefreshConfigSchema = z.object({
  autoRefresh: z.boolean().default(true),
  intervalSeconds: z.number().int().positive().default(30),
});

/** Marketplace upstream source for custom-workflow drift detection. */
export const MarketplaceConfigSchema = z.object({
  source: z.string().default('gh:mindfold-ai/marketplace'),
  localPath: z.string().optional(),
  /** HTTP proxy for github raw + npm registry fetch (e.g. http://localhost:7890). GitLab uses glab, ignores this. */
  proxy: z.string().optional(),
});

export const ConfigSchema = z.object({
  version: z.literal(1),
  projects: z.array(ProjectRefSchema).default([]),
  multica: MulticaConfigSchema,
  refresh: RefreshConfigSchema.default({}),
  hiddenWorktrees: z.array(z.string()).default([]),
  marketplace: MarketplaceConfigSchema.default({ source: 'gh:mindfold-ai/marketplace' }),
});

export type Config = z.infer<typeof ConfigSchema>;
export type ProjectRef = z.infer<typeof ProjectRefSchema>;
export type MarketplaceConfig = z.infer<typeof MarketplaceConfigSchema>;

// ============ Task (from task.json) ============

export const TaskStatusSchema = z.enum(['planning', 'in_progress', 'completed']);
export const PrioritySchema = z.enum(['P0', 'P1', 'P2', 'P3']);

export const TaskSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  description: z.string().default(''),
  status: TaskStatusSchema,
  priority: PrioritySchema.default('P2'),
  creator: z.string(),
  assignee: z.string(),
  createdAt: z.string(),
  completedAt: z.string().nullable().default(null),
  branch: z.string().nullable().default(null),
  base_branch: z.string().nullable().default(null),
  worktree_path: z.string().nullable().default(null),
  pr_url: z.string().nullable().default(null),
  subtasks: z.array(z.string()).default([]),
  children: z.array(z.string()).default([]),
  parent: z.string().nullable().default(null),
  // v1 不展示但保留（forward compat for v2）
  relatedFiles: z.array(z.string()).default([]),
  notes: z.string().default(''),
  meta: z.record(z.unknown()).default({}),
}).passthrough(); // 容忍 task.json 未来新加字段

export type Task = z.infer<typeof TaskSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;
export type Priority = z.infer<typeof PrioritySchema>;

// ============ Rich task (扫描后丰富化) ============

export interface RichTask extends Task {
  projectId: string;
  hasPrd: boolean;
  hasDesign: boolean;
  hasImplement: boolean;
  lastActivityAt: Date;
  isArchived: boolean;
}

// ============ Worktree ============

export const WorktreeTypeSchema = z.enum(['main', 'orca', 'multica']);

export interface Worktree {
  type: z.infer<typeof WorktreeTypeSchema>;
  path: string;
  branch: string | null;
  projectName: string;
  dirty?: boolean;
  ahead?: number;
  behind?: number;
  lastCommitMessage?: string | null;
  lastCommitDate?: string | null;
}

// ============ Spec index ============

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

export type HealthLevel = 'green' | 'yellow' | 'red';

export interface ProjectHealth {
  level: HealthLevel;
  stuckCount: number;
  label: string;
}

export interface ConfigSummary {
  packages: string[];
  defaultPackage: string | null;
}

export interface ProjectData {
  id: string;
  name: string;
  path: string;
  configSummary: ConfigSummary;
  specIndexes: SpecIndex[];
  tasks: RichTask[];
  worktrees: Worktree[];
  developers: string[];
  lastActivityAt: Date;
  scanError?: string;
}

export interface OverviewProject {
  id: string;
  name: string;
  taskCounts: { planning: number; in_progress: number; completed: number };
  worktreeCount: number;
  lastActivityAt: Date;
  scanError?: string;
  health: ProjectHealth;
}

export interface OverviewData {
  projects: OverviewProject[];
  scannedAt: Date;
}

// ============ API Error ============

export const ApiErrorCodeSchema = z.enum([
  'NOT_FOUND',
  'INVALID_CONFIG',
  'INVALID_SPEC_PATH',
  'SCAN_FAILED',
  'PORT_CONFLICT',
  'INTERNAL',
]);

export interface ApiError {
  error: {
    code: z.infer<typeof ApiErrorCodeSchema>;
    message: string;
    details?: unknown;
  };
}

// ============ Evidence Runtime v0 (C4) ============

export interface GateResultEvent {
  schema: number;
  ts: string;
  task: string;
  phase: 'plan' | 'implement' | 'check' | 'finish';
  gate: string;
  command: string;
  status: 'pass' | 'fail' | 'warn' | 'skipped';
  duration_ms: number;
  hard: boolean;
  summary: string;
  evidence: string[];
  new_failures: number;
  // Forward-compat: tolerate unknown fields
  [key: string]: unknown;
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

export interface PlanReadiness {
  status: string | null;
  sourceIndexReady: boolean;
  prdReady: boolean;
  designReady: boolean;
  implementReady: boolean;
  selfCheckPassed: boolean;
  specFreezeConfirmed: boolean;
}

export type AttentionSeverity = 'critical' | 'warning' | 'info';

export type AttentionKind =
  | 'stale-task'
  | 'gate-failure'
  | 'soft-scar'
  | 'baseline-regression'
  | 'dirty-worktree'
  | 'missing-plan';

export interface AttentionItem {
  severity: AttentionSeverity;
  kind: AttentionKind;
  projectId: string;
  taskId?: string;
  title: string;
  evidence?: string[];
}

export interface EvidenceRuntime {
  evidenceSummary: EvidenceSummary | null;
  baselineDiff: BaselineDiffSummary | null;
}

// Extend RichTask with optional evidence fields (null when files missing)
export interface RichTaskV2 extends RichTask {
  evidenceRuntime?: EvidenceRuntime;
  planReadiness?: PlanReadiness;
}

// ============ Workflow version detection (A1 core runtime + A2 custom workflow) ============

export type FileDriftStatus =
  | 'unmodified'
  | 'modified'
  | 'untracked'
  | 'deleted'
  | 'drifted'
  | 'upstream-only';

/** A single file's drift between baseline / current / upstream. */
export interface FileDrift {
  path: string;
  /** A1: install-time baseline hash from `.template-hashes.json`. */
  baselineHash: string | null;
  /** Current on-disk content hash. */
  currentHash: string | null;
  /** A2: marketplace upstream content hash. */
  upstreamHash: string | null;
  status: FileDriftStatus;
}

export type CoreVersionStatus = 'latest' | 'behind' | 'ahead' | 'unknown';

/** A1: core Trellis runtime (scripts/agents/workflow.md/platform config). */
export interface CoreRuntimeStatus {
  localVersion: string | null;
  /** npm registry latest; null when offline / fetch failed. */
  latestVersion: string | null;
  versionStatus: CoreVersionStatus;
  driftFiles: FileDrift[];
  modifiedCount: number;
}

export type WorkflowIdentifiedBy =
  | 'hash-present'
  | 'bundle-dir'
  | 'content-match'
  | 'unknown';

/** A2: the project's active custom workflow vs marketplace upstream. */
export interface CustomWorkflowStatus {
  /** 'native' | marketplace workflow id | 'unknown'. */
  id: string;
  source: 'native' | 'marketplace';
  identifiedBy: WorkflowIdentifiedBy;
  /** Whether marketplace upstream files could be read. */
  upstreamReachable: boolean;
  driftFiles: FileDrift[];
  driftCount: number;
  /** Upstream provider resolved from the project's registry source. */
  sourceProvider?: 'github' | 'gitlab';
  /** Self-hosted gitlab host (undefined for github). */
  sourceHost?: string;
}

export type WorkflowOverallStatus =
  | 'up-to-date'
  | 'core-modified'
  | 'workflow-drifted'
  | 'behind'
  | 'unknown';

/** Combined result of A1 + A2 for one project. */
export interface WorkflowVersionStatus {
  projectId: string;
  core: CoreRuntimeStatus;
  workflow: CustomWorkflowStatus;
  /** `.version` file mtime — approximate "last sync" time. */
  lastSyncAt: string | null;
  checkedAt: string;
  overall: WorkflowOverallStatus;
  error?: string;
}

// ============ Cross-project knowledge search (B) ============

export interface SearchResult {
  projectId: string;
  /** Present for task-source results. */
  taskId?: string;
  title: string;
  /** Present for task-source results. */
  status?: string;
  source: 'task' | 'spec' | 'journal';
  matchedIn: string;
  snippet: string;
  /** Present for spec/journal results; relative to project root. */
  path?: string;
}
