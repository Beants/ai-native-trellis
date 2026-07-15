import type { WorkflowVersionStatus } from '../schemas/types.js';

const DEFAULT_TTL_MS = 10 * 60 * 1000;

interface CacheEntry {
  status: WorkflowVersionStatus;
  expireAt: number;
}

/**
 * In-memory TTL cache for `WorkflowVersionStatus`. Per-project entries expire
 * after `ttlMs`; concurrent computes for the same project are deduped via a
 * promise map so a burst of requests triggers one detection run. `force`
 * bypasses both the cache and dedupe.
 */
export class WorkflowVersionCache {
  private cache = new Map<string, CacheEntry>();
  private inflight = new Map<string, Promise<WorkflowVersionStatus>>();

  constructor(private readonly ttlMs: number = DEFAULT_TTL_MS) {}

  get(projectId: string): WorkflowVersionStatus | undefined {
    const entry = this.cache.get(projectId);
    if (!entry) return undefined;
    if (Date.now() > entry.expireAt) {
      this.cache.delete(projectId);
      return undefined;
    }
    return entry.status;
  }

  set(projectId: string, status: WorkflowVersionStatus): void {
    this.cache.set(projectId, { status, expireAt: Date.now() + this.ttlMs });
  }

  /** Compute (or return cached) status, deduping concurrent calls. */
  async compute(
    projectId: string,
    force: boolean,
    fn: () => Promise<WorkflowVersionStatus>,
  ): Promise<WorkflowVersionStatus> {
    if (!force) {
      const hit = this.get(projectId);
      if (hit) return hit;
      const inflight = this.inflight.get(projectId);
      if (inflight) return inflight;
    }
    const p = fn()
      .then((status) => {
        this.set(projectId, status);
        this.inflight.delete(projectId);
        return status;
      })
      .catch((err) => {
        this.inflight.delete(projectId);
        throw err;
      });
    this.inflight.set(projectId, p);
    return p;
  }

  invalidate(projectId?: string): void {
    if (projectId) {
      this.cache.delete(projectId);
      this.inflight.delete(projectId);
    } else {
      this.cache.clear();
      this.inflight.clear();
    }
  }
}
