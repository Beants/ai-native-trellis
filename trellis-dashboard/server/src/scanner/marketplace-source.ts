/**
 * Marketplace upstream source resolver for custom-workflow drift detection (A2).
 *
 * Reads workflow template files from the marketplace repository
 * (`gh:mindfold-ai/marketplace` by default). Strategy: if a local checkout
 * `localPath` is configured and present, read from disk (fast, offline);
 * otherwise fall back to fetching raw files from raw.githubusercontent.com.
 *
 * Network / missing-file failures degrade to `null` rather than throwing —
 * callers treat null as "upstream unreachable" and surface that without
 * blocking other detection (see scanner/workflow-version.ts).
 */
import { existsSync, readFileSync } from 'node:fs';
import { normalize as posixNormalize, isAbsolute as posixIsAbsolute } from 'node:path/posix';
import { join as osJoin } from 'node:path';
import { logger } from '../lib/logger.js';
import type { MarketplaceConfig } from '../schemas/types.js';

const FETCH_TIMEOUT_MS = 5_000;

interface ParsedSource {
  owner: string;
  repo: string;
  ref: string;
  rawBase: string;
}

/** Parse a marketplace source into GitHub raw-URL components (gh: or github.com URL). */
export function parseMarketplaceSource(source: string): ParsedSource {
  const ghMatch = source.match(/^gh:([^/\s]+)\/([^/#\s]+?)(?:\.git)?(?:#(.+))?$/);
  const urlMatch = source.match(/^https?:\/\/github\.com\/([^/\s]+)\/([^/\s?#]+)/);
  const m = ghMatch ?? urlMatch;
  if (!m || !m[1] || !m[2]) {
    throw new Error(
      `Unsupported marketplace source "${source}". Expected gh:owner/repo or a github.com URL.`,
    );
  }
  const owner = m[1];
  const repo = m[2];
  const ref = ghMatch?.[3] ?? 'main';
  return { owner, repo, ref, rawBase: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}` };
}

export interface WorkflowManifestAsset {
  path: string;
  executable?: boolean;
}

export interface WorkflowManifest {
  version: number;
  assets: WorkflowManifestAsset[];
}

export interface MarketplaceWorkflowEntry {
  id: string;
  type: string;
  path: string;
  manifest?: string;
}

interface MarketplaceIndex {
  templates: MarketplaceWorkflowEntry[];
}

/** Reject paths that escape the workflow root (`..`, absolute). */
function assertSafeRelPath(relPath: string): string {
  const normalized = posixNormalize(relPath);
  if (posixIsAbsolute(normalized) || normalized.startsWith('..')) {
    throw new Error(`Path "${relPath}" escapes the marketplace workflow root.`);
  }
  return normalized;
}

function localRootOrNull(mp: MarketplaceConfig): string | null {
  if (!mp.localPath) return null;
  return existsSync(mp.localPath) ? mp.localPath : null;
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;
    return await res.text();
  } catch (err) {
    logger.debug({ url, err }, 'marketplace upstream fetch failed');
    return null;
  }
}

/**
 * Read an upstream file at `workflows/<workflowId>/<relPath>`.
 * Local checkout first (if configured + exists), then remote raw fetch.
 * Returns null when the file is absent or unreachable.
 */
export async function resolveUpstreamFile(
  mp: MarketplaceConfig,
  workflowId: string,
  relPath: string,
): Promise<string | null> {
  const safe = assertSafeRelPath(relPath);

  const localRoot = localRootOrNull(mp);
  if (localRoot) {
    const localFile = osJoin(localRoot, 'workflows', workflowId, ...safe.split('/'));
    if (existsSync(localFile)) {
      try {
        return readFileSync(localFile, 'utf-8');
      } catch {
        // fall through to remote
      }
    }
  }

  const { rawBase } = parseMarketplaceSource(mp.source);
  return fetchText(`${rawBase}/workflows/${workflowId}/${safe}`);
}

/** List marketplace workflow template entries (type === 'workflow'). */
export async function listWorkflowTemplates(
  mp: MarketplaceConfig,
): Promise<MarketplaceWorkflowEntry[]> {
  let raw: string | null = null;

  const localRoot = localRootOrNull(mp);
  if (localRoot) {
    const localIndex = osJoin(localRoot, 'index.json');
    if (existsSync(localIndex)) {
      try {
        raw = readFileSync(localIndex, 'utf-8');
      } catch {
        // fall through to remote
      }
    }
  }
  if (raw === null) {
    const { rawBase } = parseMarketplaceSource(mp.source);
    raw = await fetchText(`${rawBase}/index.json`);
  }
  if (raw === null) return [];

  try {
    const idx = JSON.parse(raw) as MarketplaceIndex;
    if (!Array.isArray(idx.templates)) return [];
    return idx.templates.filter((t) => t && t.type === 'workflow');
  } catch {
    return [];
  }
}

/** Read a workflow bundle manifest, or null if absent / malformed. */
export async function readManifest(
  mp: MarketplaceConfig,
  workflowId: string,
): Promise<WorkflowManifest | null> {
  const raw = await resolveUpstreamFile(mp, workflowId, 'manifest.json');
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WorkflowManifest>;
    if (typeof parsed.version !== 'number' || !Array.isArray(parsed.assets)) return null;
    return { version: parsed.version, assets: parsed.assets as WorkflowManifestAsset[] };
  } catch {
    return null;
  }
}
