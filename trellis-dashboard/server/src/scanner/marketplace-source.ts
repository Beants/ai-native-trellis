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
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { normalize as posixNormalize, isAbsolute as posixIsAbsolute } from 'node:path/posix';
import { join as osJoin } from 'node:path';
import { logger } from '../lib/logger.js';
import type { MarketplaceConfig } from '../schemas/types.js';

const execFileAsync = promisify(execFile);

const FETCH_TIMEOUT_MS = 5_000;
const GLAB_TIMEOUT_MS = 15_000;

interface ParsedSource {
  provider: 'github' | 'gitlab';
  /** GitLab self-hosted host (undefined for github, which uses raw.githubusercontent.com). */
  host?: string;
  /** github owner or gitlab group/subgroup path. */
  owner: string;
  repo: string;
  ref: string;
  rawBase: string;
}

/** Extract an explicit ref from a URL: `#ref` or `/tree/<ref>`. */
function extractRef(source: string): string | null {
  const hash = source.match(/#([^/?#]+)$/);
  if (hash && hash[1]) return hash[1];
  const tree = source.match(/\/tree\/([^/?#]+)/);
  if (tree && tree[1]) return tree[1];
  return null;
}

function githubSource(owner: string, repo: string, ref: string): ParsedSource {
  return {
    provider: 'github',
    owner,
    repo,
    ref,
    rawBase: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}`,
  };
}

function gitlabSource(host: string, owner: string, repo: string, ref: string): ParsedSource {
  return {
    provider: 'gitlab',
    host,
    owner,
    repo,
    ref,
    rawBase: `https://${host}/${owner}/${repo}/-/raw/${ref}`,
  };
}

/**
 * Parse a marketplace source into components. Supports:
 * - `gh:owner/repo[#ref]` → github
 * - `https://github.com/owner/repo[/tree/ref]` → github
 * - `gitlab:owner/repo[#ref]` → gitlab.com
 * - `https://<host>/owner/repo[.git]` (host ≠ github.com) → self-hosted gitlab
 */
export function parseMarketplaceSource(source: string): ParsedSource {
  const ghMatch = source.match(/^gh:([^/\s]+)\/([^/#\s]+?)(?:\.git)?(?:#(.+))?$/);
  if (ghMatch && ghMatch[1] && ghMatch[2]) {
    return githubSource(ghMatch[1], ghMatch[2], ghMatch[3] ?? 'main');
  }
  const gitlabMatch = source.match(/^gitlab:([^/\s]+)\/([^/#\s]+?)(?:\.git)?(?:#(.+))?$/);
  if (gitlabMatch && gitlabMatch[1] && gitlabMatch[2]) {
    return gitlabSource('gitlab.com', gitlabMatch[1], gitlabMatch[2], gitlabMatch[3] ?? 'main');
  }
  const urlMatch = source.match(/^https?:\/\/([^/\s]+)\/([^/\s]+)\/([^/\s?#]+)/);
  if (urlMatch && urlMatch[1] && urlMatch[2] && urlMatch[3]) {
    const host = urlMatch[1];
    const owner = urlMatch[2];
    const repo = urlMatch[3].replace(/\.git$/, '');
    const ref = extractRef(source) ?? 'main';
    if (host === 'github.com' || host === 'www.github.com') {
      return githubSource(owner, repo, ref);
    }
    return gitlabSource(host, owner, repo, ref);
  }
  throw new Error(
    `Unsupported marketplace source "${source}". Expected gh:owner/repo, gitlab:owner/repo, or an https URL.`,
  );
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

async function fetchText(url: string, proxy?: string): Promise<string | null> {
  try {
    const init: RequestInit & { dispatcher?: unknown } = {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    };
    if (proxy) init.dispatcher = await getProxyAgent(proxy);
    const res = await fetch(url, init);
    if (!res.ok) return null;
    return await res.text();
  } catch (err) {
    logger.debug({ url, err }, 'marketplace upstream fetch failed');
    return null;
  }
}

const proxyAgentCache = new Map<string, unknown>();
async function getProxyAgent(proxy: string): Promise<unknown> {
  let agent = proxyAgentCache.get(proxy);
  if (!agent) {
    const { ProxyAgent } = await import('undici');
    agent = new ProxyAgent(proxy);
    proxyAgentCache.set(proxy, agent);
  }
  return agent;
}

/**
 * Read a file from a private self-hosted GitLab via `glab api`, reusing the
 * host's local glab auth (no token stored in dashboard). Returns null on any
 * failure (glab missing / not authed / file absent / timeout).
 */
export async function glabApiRaw(
  host: string,
  owner: string,
  repo: string,
  filePath: string,
  ref: string,
): Promise<string | null> {
  // :id = url-encoded "owner/repo"; :filepath = url-encoded (slashes -> %2F)
  const projectId = encodeURIComponent(`${owner}/${repo}`);
  const encPath = encodeURIComponent(filePath);
  const apiPath = `projects/${projectId}/repository/files/${encPath}/raw?ref=${encodeURIComponent(ref)}`;
  try {
    const { stdout } = await execFileAsync('glab', ['api', '--hostname', host, apiPath], {
      timeout: GLAB_TIMEOUT_MS,
      maxBuffer: 5 * 1024 * 1024,
    });
    return stdout;
  } catch (err) {
    logger.debug({ host, apiPath, err }, 'glab api fetch failed');
    return null;
  }
}

/**
 * Fetch an upstream file by provider: github → raw fetch (via proxy if set);
 * gitlab → glab api (reuses local auth). Callers handle localPath first.
 */
async function fetchUpstreamText(mp: MarketplaceConfig, filePath: string): Promise<string | null> {
  const resolved = parseMarketplaceSource(mp.source);
  if (resolved.provider === 'gitlab' && resolved.host) {
    return glabApiRaw(resolved.host, resolved.owner, resolved.repo, filePath, resolved.ref);
  }
  return fetchText(`${resolved.rawBase}/${filePath}`, mp.proxy);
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

  return fetchUpstreamText(mp, `workflows/${workflowId}/${safe}`);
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
    raw = await fetchUpstreamText(mp, 'index.json');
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
