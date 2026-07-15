import type {
  AttentionItem,
  AttentionSeverity,
  EvidenceSummary,
  BaselineDiffSummary,
  ProjectData,
  RichTask,
  Worktree,
} from '../schemas/types.js';

const STALE_PLANNING_DAYS = 7;
const STALE_IN_PROGRESS_DAYS = 14;
const DIRTY_WORKTREE_HOURS = 24;

export function synthesizeProjectAttention(
  project: ProjectData,
): AttentionItem[] {
  const items: AttentionItem[] = [];

  for (const task of project.tasks) {
    if (task.isArchived) continue;

    const evidence = (task as RichTask & { evidenceRuntime?: { evidenceSummary?: EvidenceSummary; baselineDiff?: BaselineDiffSummary } }).evidenceRuntime;
    const evidenceSummary = evidence?.evidenceSummary ?? null;
    const baselineDiff = evidence?.baselineDiff ?? null;

    if (evidenceSummary && evidenceSummary.hardFailures > 0) {
      items.push({
        severity: 'critical',
        kind: 'gate-failure',
        projectId: project.id,
        taskId: task.id,
        title: `${task.title}: ${evidenceSummary.hardFailures} hard gate failure(s)`,
        evidence: [`gate-result.jsonl`],
      });
    }

    if (baselineDiff && baselineDiff.blocking) {
      items.push({
        severity: 'critical',
        kind: 'baseline-regression',
        projectId: project.id,
        taskId: task.id,
        title: `${task.title}: ${baselineDiff.newFailures.length} new failure(s) introduced`,
        evidence: [`baseline/diff.json`],
      });
    }

    if (evidenceSummary && evidenceSummary.softScars > 0) {
      items.push({
        severity: 'warning',
        kind: 'soft-scar',
        projectId: project.id,
        taskId: task.id,
        title: `${task.title}: ${evidenceSummary.softScars} soft-gate scar(s)`,
        evidence: [`gate-result.jsonl`],
      });
    }

    if (isStaleTask(task)) {
      items.push({
        severity: 'warning',
        kind: 'stale-task',
        projectId: project.id,
        taskId: task.id,
        title: `${task.title}: stale (${task.status} for too long)`,
      });
    }

    if (task.status === 'in_progress' && !task.hasPrd) {
      items.push({
        severity: 'warning',
        kind: 'missing-plan',
        projectId: project.id,
        taskId: task.id,
        title: `${task.title}: in_progress without prd.md`,
      });
    }

    if (task.status === 'completed' && !evidenceSummary) {
      items.push({
        severity: 'warning',
        kind: 'missing-plan',
        projectId: project.id,
        taskId: task.id,
        title: `${task.title}: completed without evidence records`,
      });
    }
  }

  for (const wt of project.worktrees) {
    if (isDirtyWorktree(wt)) {
      items.push({
        severity: 'warning',
        kind: 'dirty-worktree',
        projectId: project.id,
        title: `Worktree ${wt.projectName}: dirty/ahead for >${DIRTY_WORKTREE_HOURS}h`,
      });
    }
  }

  return items.sort(bySeverity);
}

export function synthesizeCrossProjectAttention(
  projects: ProjectData[],
  topN = 5,
): AttentionItem[] {
  const all: AttentionItem[] = [];
  for (const p of projects) {
    all.push(...synthesizeProjectAttention(p));
  }
  all.sort(bySeverity);
  return all.slice(0, topN);
}

const SEVERITY_RANK: Record<AttentionSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

function bySeverity(a: AttentionItem, b: AttentionItem): number {
  const rankDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
  if (rankDiff !== 0) return rankDiff;
  return Math.random() - 0.5;
}

function isStaleTask(task: RichTask): boolean {
  const created = new Date(task.createdAt).getTime();
  const now = Date.now();
  const ageDays = (now - created) / (1000 * 60 * 60 * 24);

  if (task.status === 'planning' && ageDays > STALE_PLANNING_DAYS) return true;
  if (task.status === 'in_progress' && ageDays > STALE_IN_PROGRESS_DAYS) return true;
  return false;
}

function isDirtyWorktree(wt: Worktree): boolean {
  if (wt.type === 'main') return false;
  if (!wt.dirty && !(wt.ahead && wt.ahead > 0)) return false;
  if (!wt.lastCommitDate) return true;
  const ageHours = (Date.now() - new Date(wt.lastCommitDate).getTime()) / (1000 * 60 * 60);
  return ageHours > DIRTY_WORKTREE_HOURS;
}
