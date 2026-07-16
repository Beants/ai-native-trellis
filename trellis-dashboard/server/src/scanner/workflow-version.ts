/**
 * Workflow version detection (A1 core runtime + A2 custom workflow).
 *
 * A1 `detectCoreRuntime`: compares on-disk workflow runtime files against the
 * install-time baseline in `.template-hashes.json` ("which file did the user
 * modify?"), plus a single npm-registry fetch to tell whether the installed
 * `.version` lags the latest release.
 *
 * Hash contract mirrors the CLI's `template-hash.ts`: SHA-256 over
 * LF-normalized content, POSIX path keys. `.template-hashes.json` is the
 * install baseline, NOT an upstream manifest — see
 * `research/marketplace-structure.md`.
 *
 * A2 `detectCustomWorkflow` + `computeWorkflowVersion` are added in Phase A2.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { logger } from '../lib/logger.js';
import type {
  CoreRuntimeStatus,
  CoreVersionStatus,
  CustomWorkflowStatus,
  FileDrift,
  MarketplaceConfig,
  WorkflowIdentifiedBy,
  WorkflowOverallStatus,
  WorkflowVersionStatus,
} from '../schemas/types.js';
import { listWorkflowTemplates, parseMarketplaceSource, readManifest, resolveUpstreamFile } from './marketplace-source.js';
import { readRegistrySource } from './registry-source.js';

/** Trellis CLI npm package — used to look up the latest published version. */
export const TRELLIS_NPM_PACKAGE = '@mindfoldhq/trellis';
const NPM_FETCH_TIMEOUT_MS = 5_000;

/**
 * Paths that `.template-hashes.json` may track but are pure runtime noise
 * (sessions, bytecode caches). Excluded from drift display so the real signal
 * ("did a workflow file change?") isn't drowned out. The CLI's own EXCLUDE
 * list misses `.runtime/`, so dashboard filters it here.
 */
const DRIFT_IGNORE_PATTERNS = ['.trellis/.runtime/', '__pycache__/', '.pyc'];

function shouldIgnoreForDrift(posixPath: string): boolean {
  return DRIFT_IGNORE_PATTERNS.some((p) => posixPath.includes(p));
}

/** SHA-256 over LF-normalized content (matches CLI template-hash.computeHash). */
export function computeHash(content: string): string {
  return createHash('sha256').update(content.replace(/\r\n/g, '\n'), 'utf-8').digest('hex');
}

interface StoredHashes {
  __version: number;
  hashes: Record<string, string>;
}

/** Load the install-baseline hash map from `.trellis/.template-hashes.json`. */
export function loadBaselineHashes(projectPath: string): Record<string, string> {
  const p = join(projectPath, '.trellis', '.template-hashes.json');
  if (!existsSync(p)) return {};
  try {
    const parsed = JSON.parse(readFileSync(p, 'utf-8')) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      (parsed as StoredHashes).__version === 2 &&
      typeof (parsed as StoredHashes).hashes === 'object' &&
      (parsed as StoredHashes).hashes !== null
    ) {
      return (parsed as StoredHashes).hashes;
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Minimal semver-ish compare: splits on `.`/`-`/`+`, compares numeric segments.
 * Good enough for `0.6.6` vs `0.7.0`; non-numeric segments fall back to string
 * compare. Returns negative / 0 / positive.
 */
export function compareVersions(a: string, b: string): number {
  const sa = a.split(/[.\-+]/);
  const sb = b.split(/[.\-+]/);
  const len = Math.max(sa.length, sb.length);
  for (let i = 0; i < len; i++) {
    const xa = sa[i] ?? '0';
    const xb = sb[i] ?? '0';
    const na = Number(xa);
    const nb = Number(xb);
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      if (na !== nb) return na - nb;
    } else if (xa !== xb) {
      return xa < xb ? -1 : 1;
    }
  }
  return 0;
}

function computeVersionStatus(local: string | null, latest: string | null): CoreVersionStatus {
  if (!local || !latest) return 'unknown';
  const cmp = compareVersions(local, latest);
  if (cmp === 0) return 'latest';
  return cmp < 0 ? 'behind' : 'ahead';
}

/** Fetch the latest published version from npm; null on any failure. */
export async function fetchLatestNpmVersion(
  packageName: string = TRELLIS_NPM_PACKAGE,
  proxy?: string,
): Promise<string | null> {
  try {
    const url = `https://registry.npmjs.org/${packageName}/latest`;
    const init: RequestInit & { dispatcher?: unknown } = {
      signal: AbortSignal.timeout(NPM_FETCH_TIMEOUT_MS),
    };
    if (proxy) {
      const { ProxyAgent } = await import('undici');
      init.dispatcher = new ProxyAgent(proxy);
    }
    const res = await fetch(url, init);
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: string };
    return typeof data.version === 'string' ? data.version : null;
  } catch (err) {
    logger.debug({ err }, 'npm latest fetch failed');
    return null;
  }
}

/**
 * A1: detect core Trellis runtime drift.
 *
 * Walks the install-baseline paths in `.template-hashes.json`, hashing current
 * on-disk content and comparing to the stored baseline. Only anomalous files
 * (modified / deleted) are returned — pristine files are omitted to keep the
 * payload focused. `modifiedCount` counts user-modified files only (not
 * deletions).
 */
export async function detectCoreRuntime(projectPath: string, proxy?: string): Promise<CoreRuntimeStatus> {
  const versionPath = join(projectPath, '.trellis', '.version');
  let localVersion: string | null = null;
  if (existsSync(versionPath)) {
    localVersion = readFileSync(versionPath, 'utf-8').trim() || null;
  }

  const baseline = loadBaselineHashes(projectPath);
  const driftFiles: FileDrift[] = [];

  for (const [posixPath, baselineHash] of Object.entries(baseline)) {
    if (shouldIgnoreForDrift(posixPath)) continue;
    const fullPath = join(projectPath, ...posixPath.split('/'));
    if (!existsSync(fullPath)) {
      driftFiles.push({
        path: posixPath,
        baselineHash,
        currentHash: null,
        upstreamHash: null,
        status: 'deleted',
      });
      continue;
    }
    const currentHash = computeHash(readFileSync(fullPath, 'utf-8'));
    if (currentHash !== baselineHash) {
      driftFiles.push({
        path: posixPath,
        baselineHash,
        currentHash,
        upstreamHash: null,
        status: 'modified',
      });
    }
    // unmodified files are intentionally omitted from the result.
  }

  const latestVersion = await fetchLatestNpmVersion(TRELLIS_NPM_PACKAGE, proxy);
  const versionStatus = computeVersionStatus(localVersion, latestVersion);

  return {
    localVersion,
    latestVersion,
    versionStatus,
    driftFiles,
    modifiedCount: driftFiles.filter((d) => d.status === 'modified').length,
  };
}

// =============================================================================
// A2: custom workflow detection (vs marketplace upstream)
// =============================================================================

/** Find the first non-hidden workflow bundle dir under `.trellis/workflows/`. */
function findBundleWorkflowId(projectPath: string): string | null {
  const dir = join(projectPath, '.trellis', 'workflows');
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith('.')) return entry.name;
  }
  return null;
}

function hashFile(fullPath: string): string {
  return computeHash(readFileSync(fullPath, 'utf-8'));
}

/**
 * A2: detect the project's active custom workflow and its drift vs the
 * marketplace upstream.
 *
 * Identification precedence: native (baseline has `.trellis/workflow.md`
 * hash) → bundle dir under `.trellis/workflows/<id>/` → content match against
 * marketplace templates → unknown. Native is owned by A1's baseline check, so
 * A2 returns a clean no-drift status for it. Upstream is local-checkout-first
 * then remote (see marketplace-source.ts); unreachable upstream degrades to
 * `upstreamReachable=false` without throwing.
 */
export async function detectCustomWorkflow(
  projectPath: string,
  globalMp: MarketplaceConfig,
): Promise<CustomWorkflowStatus> {
  const baseline = loadBaselineHashes(projectPath);

  // 1. native — owned by A1; nothing to compare upstream.
  if ('.trellis/workflow.md' in baseline) {
    return {
      id: 'native',
      source: 'native',
      identifiedBy: 'hash-present',
      upstreamReachable: true,
      driftFiles: [],
      driftCount: 0,
    };
  }

  // Per-project source: prefer registry.spec.source from the project's config,
  // fall back to the dashboard global marketplace config.
  const projSource = readRegistrySource(projectPath);
  const mp: MarketplaceConfig = projSource
    ? { source: projSource, localPath: globalMp.localPath, proxy: globalMp.proxy }
    : globalMp;

  let sourceProvider: 'github' | 'gitlab' | undefined;
  let sourceHost: string | undefined;
  try {
    const r = parseMarketplaceSource(mp.source);
    sourceProvider = r.provider;
    sourceHost = r.host;
  } catch {
    // malformed source — proceed; upstream will be unreachable.
  }

  const entries = await listWorkflowTemplates(mp);

  // 2. bundle dir
  let id: string | null = findBundleWorkflowId(projectPath);
  let identifiedBy: WorkflowIdentifiedBy = id ? 'bundle-dir' : 'unknown';

  // 3. content match (only when not identified by bundle dir)
  if (id === null) {
    const localWf = join(projectPath, '.trellis', 'workflow.md');
    if (existsSync(localWf)) {
      const localHash = hashFile(localWf);
      for (const e of entries) {
        const upstream = await resolveUpstreamFile(mp, e.id, 'workflow.md');
        if (upstream !== null && computeHash(upstream) === localHash) {
          id = e.id;
          identifiedBy = 'content-match';
          break;
        }
      }
    }
  }

  if (id === null) {
    return {
      id: 'unknown',
      source: 'marketplace',
      identifiedBy: 'unknown',
      upstreamReachable: entries.length > 0,
      driftFiles: [],
      driftCount: 0,
      sourceProvider,
      sourceHost,
    };
  }

  // drift comparison vs upstream
  const driftFiles: FileDrift[] = [];
  let upstreamReachable = entries.length > 0;

  const compareUpstream = (relPath: string, localFull: string, upstreamContent: string): void => {
    const upstreamHash = computeHash(upstreamContent);
    if (existsSync(localFull)) {
      const currentHash = hashFile(localFull);
      if (currentHash !== upstreamHash) {
        driftFiles.push({ path: relPath, baselineHash: null, currentHash, upstreamHash, status: 'drifted' });
      }
    } else {
      driftFiles.push({ path: relPath, baselineHash: null, currentHash: null, upstreamHash, status: 'upstream-only' });
    }
  };

  // active workflow.md
  const upstreamWf = await resolveUpstreamFile(mp, id, 'workflow.md');
  if (upstreamWf !== null) {
    upstreamReachable = true;
    compareUpstream('.trellis/workflow.md', join(projectPath, '.trellis', 'workflow.md'), upstreamWf);
  } else {
    upstreamReachable = false;
  }

  // bundle assets (only when the marketplace entry declares a manifest)
  const entry = entries.find((e) => e.id === id);
  if (entry?.manifest) {
    const manifest = await readManifest(mp, id);
    if (manifest) {
      for (const asset of manifest.assets) {
        const upstreamAsset = await resolveUpstreamFile(mp, id, asset.path);
        if (upstreamAsset === null) continue;
        upstreamReachable = true;
        compareUpstream(
          `.trellis/workflows/${id}/${asset.path}`,
          join(projectPath, '.trellis', 'workflows', id, ...asset.path.split('/')),
          upstreamAsset,
        );
      }
    }
  }

  return {
    id,
    source: 'marketplace',
    identifiedBy,
    upstreamReachable,
    driftFiles,
    driftCount: driftFiles.length,
    sourceProvider,
    sourceHost,
  };
}

function computeOverall(core: CoreRuntimeStatus, workflow: CustomWorkflowStatus): WorkflowOverallStatus {
  if (workflow.driftCount > 0) return 'workflow-drifted';
  if (core.driftFiles.length > 0) return 'core-modified';
  if (core.versionStatus === 'behind') return 'behind';
  if (core.versionStatus === 'unknown' && !workflow.upstreamReachable) return 'unknown';
  return 'up-to-date';
}

/**
 * Combined A1 + A2 detection for one project. A1 and A2 compute independently
 * and degrade independently — a failure in one (e.g. a malformed marketplace
 * source breaking A2) is captured rather than rejecting the whole request, so
 * the other half's result still reaches the client. The failure is surfaced
 * via the optional `error` field.
 */
export async function computeWorkflowVersion(
  projectPath: string,
  mp: MarketplaceConfig,
  projectId: string,
): Promise<WorkflowVersionStatus> {
  const [coreSettled, workflowSettled] = await Promise.allSettled([
    detectCoreRuntime(projectPath, mp.proxy),
    detectCustomWorkflow(projectPath, mp),
  ]);

  const errors: string[] = [];

  const core: CoreRuntimeStatus =
    coreSettled.status === 'fulfilled'
      ? coreSettled.value
      : (errors.push(
          `core: ${coreSettled.reason instanceof Error ? coreSettled.reason.message : String(coreSettled.reason)}`,
        ),
        { localVersion: null, latestVersion: null, versionStatus: 'unknown', driftFiles: [], modifiedCount: 0 });

  const workflow: CustomWorkflowStatus =
    workflowSettled.status === 'fulfilled'
      ? workflowSettled.value
      : (errors.push(
          `workflow: ${
            workflowSettled.reason instanceof Error ? workflowSettled.reason.message : String(workflowSettled.reason)
          }`,
        ),
        {
          id: 'unknown',
          source: 'marketplace',
          identifiedBy: 'unknown',
          upstreamReachable: false,
          driftFiles: [],
          driftCount: 0,
        });

  const versionPath = join(projectPath, '.trellis', '.version');
  let lastSyncAt: string | null = null;
  if (existsSync(versionPath)) {
    lastSyncAt = statSync(versionPath).mtime.toISOString();
  }

  return {
    projectId,
    core,
    workflow,
    lastSyncAt,
    checkedAt: new Date().toISOString(),
    overall: computeOverall(core, workflow),
    ...(errors.length > 0 ? { error: errors.join('; ') } : {}),
  };
}
