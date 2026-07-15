import type { Config, OverviewData, ProjectData } from '../schemas/types.js';
import { scanProject } from './project-scanner.js';
import { computeHealth } from './health.js';
import { logger } from '../lib/logger.js';

/**
 * In-memory index of all scanned projects. Rebuilt on demand by
 * `refresh()` — no background watcher (PRD decision: manual/auto poll
 * from the frontend via TanStack Query refetchInterval).
 */
export class IndexCache {
  private projects = new Map<string, ProjectData>();
  private lastScannedAt = new Date(0);

  constructor(private config: Config) {}

  updateConfig(config: Config): void {
    this.config = config;
  }

  async refresh(): Promise<{ scanned: number }> {
    const visible = this.config.projects.filter((p) => !p.hidden);
    const results = await Promise.all(
      visible.map((ref) => scanProject(ref, this.config).catch((err) => {
        logger.error({ err, projectId: ref.id }, 'project scan threw');
        return null;
      })),
    );

    this.projects.clear();
    for (const p of results) {
      if (p) this.projects.set(p.id, p);
    }
    this.lastScannedAt = new Date();
    return { scanned: this.projects.size };
  }

  /**
   * Re-scan worktrees only (structural update), keeping task data as-is
   * until the next refresh. Cheaper than a full refresh.
   */
  async refreshWorktrees(): Promise<{ scanned: number }> {
    // For simplicity, we just do a full refresh here. The PRD says
    // worktree discovery is triggered by user action; this is acceptable
    // for v1. A targeted refresh can be added in v2.
    return this.refresh();
  }

  get(projectId: string): ProjectData | undefined {
    return this.projects.get(projectId);
  }

  overview(): OverviewData {
    const projects = Array.from(this.projects.values()).map((p) => ({
      id: p.id,
      name: p.name,
      taskCounts: countByStatus(p.tasks),
      worktreeCount: p.worktrees.length,
      lastActivityAt: p.lastActivityAt,
      scanError: p.scanError,
      health: computeHealth(p.tasks),
    }));
    return { projects, scannedAt: this.lastScannedAt };
  }

  list(): ProjectData[] {
    return Array.from(this.projects.values());
  }

  get size(): number {
    return this.projects.size;
  }
}

function countByStatus(tasks: { status: string }[]): {
  planning: number;
  in_progress: number;
  completed: number;
} {
  const counts = { planning: 0, in_progress: 0, completed: 0 };
  for (const t of tasks) {
    const key = t.status as keyof typeof counts;
    if (key in counts) counts[key]++;
  }
  return counts;
}
