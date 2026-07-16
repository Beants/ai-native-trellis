import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  computeHash,
  compareVersions,
  loadBaselineHashes,
  detectCoreRuntime,
  detectCustomWorkflow,
  computeWorkflowVersion,
  fetchLatestNpmVersion,
} from '../src/scanner/workflow-version.js';
import type { MarketplaceConfig } from '../src/schemas/types.js';

// Mock undici's ProxyAgent so the npm proxy path can be exercised without a
// real proxy. Only constructed when `proxy` is passed.
const proxyAgentMock = vi.fn().mockImplementation((uri: string) => ({ uri }));
vi.mock('undici', () => ({ ProxyAgent: proxyAgentMock }));

const FIXTURE_MARKETPLACE = join(import.meta.dirname, 'fixtures', 'marketplace');
const localMp: MarketplaceConfig = {
  source: 'gh:mindfold-ai/marketplace',
  localPath: FIXTURE_MARKETPLACE,
};

let project: string;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'wf-'));
  mkdirSync(join(project, '.trellis'), { recursive: true });
});
afterEach(() => {
  rmSync(project, { recursive: true, force: true });
  vi.restoreAllMocks();
  proxyAgentMock.mockClear();
});

function writeVersion(v: string): void {
  writeFileSync(join(project, '.trellis', '.version'), v);
}
function writeBaseline(hashes: Record<string, string>): void {
  writeFileSync(
    join(project, '.trellis', '.template-hashes.json'),
    JSON.stringify({ __version: 2, hashes }),
  );
}
function writeFile(rel: string, content: string): void {
  const full = join(project, ...rel.split('/'));
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}
/** Mock the npm latest-version fetch; pass (null,false) to simulate failure. */
function mockNpm(version: string | null, ok = true): void {
  if (!ok) {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
    return;
  }
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify({ version }), { status: 200 }),
  );
}

describe('computeHash', () => {
  it('normalizes CRLF to LF before hashing', () => {
    expect(computeHash('a\r\nb')).toBe(computeHash('a\nb'));
  });
});

describe('compareVersions', () => {
  it('orders patch/minor/major', () => {
    expect(compareVersions('0.6.6', '0.7.0')).toBeLessThan(0);
    expect(compareVersions('0.7.0', '0.6.6')).toBeGreaterThan(0);
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0);
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
  });
});

describe('loadBaselineHashes', () => {
  it('returns hashes from a v2 file', () => {
    writeBaseline({ '.trellis/workflow.md': 'abc' });
    expect(loadBaselineHashes(project)).toEqual({ '.trellis/workflow.md': 'abc' });
  });

  it('returns empty for legacy flat format', () => {
    writeFileSync(
      join(project, '.trellis', '.template-hashes.json'),
      JSON.stringify({ '.trellis/workflow.md': 'abc' }), // no __version
    );
    expect(loadBaselineHashes(project)).toEqual({});
  });

  it('returns empty when the file is missing', () => {
    expect(loadBaselineHashes(join(project, 'nope'))).toEqual({});
  });
});

describe('detectCoreRuntime', () => {
  it('reports no drift when files match baseline + version behind', async () => {
    writeVersion('0.6.6');
    writeBaseline({ '.trellis/workflow.md': computeHash('native workflow') });
    writeFile('.trellis/workflow.md', 'native workflow');
    mockNpm('0.7.0');

    const r = await detectCoreRuntime(project);

    expect(r.driftFiles).toHaveLength(0);
    expect(r.modifiedCount).toBe(0);
    expect(r.localVersion).toBe('0.6.6');
    expect(r.latestVersion).toBe('0.7.0');
    expect(r.versionStatus).toBe('behind');
  });

  it('flags a user-modified file', async () => {
    writeVersion('0.6.6');
    writeBaseline({ '.trellis/workflow.md': computeHash('original') });
    writeFile('.trellis/workflow.md', 'changed by user');
    mockNpm('0.6.6');

    const r = await detectCoreRuntime(project);

    expect(r.driftFiles).toHaveLength(1);
    expect(r.driftFiles[0]?.status).toBe('modified');
    expect(r.driftFiles[0]?.path).toBe('.trellis/workflow.md');
    expect(r.modifiedCount).toBe(1);
    expect(r.versionStatus).toBe('latest');
  });

  it('flags a deleted tracked file', async () => {
    writeBaseline({ '.trellis/agents/missing.md': computeHash('x') });
    // file intentionally not written
    mockNpm('0.6.6');

    const r = await detectCoreRuntime(project);

    expect(r.driftFiles.find((d) => d.status === 'deleted')).toBeTruthy();
  });

  it('ignores runtime noise (.runtime/, __pycache__, .pyc)', async () => {
    writeBaseline({
      '.trellis/.runtime/sessions/s.json': computeHash('orig-session'),
      '.trellis/scripts/common/__pycache__/x.pyc': computeHash('orig-pyc'),
      '.trellis/workflow.md': computeHash('w'),
    });
    writeFile('.trellis/.runtime/sessions/s.json', 'changed-session'); // modified but ignored
    writeFile('.trellis/scripts/common/__pycache__/x.pyc', 'changed-pyc'); // ignored
    writeFile('.trellis/workflow.md', 'w'); // pristine
    mockNpm('0.6.6');

    const r = await detectCoreRuntime(project);

    expect(r.driftFiles).toHaveLength(0);
  });

  it('degrades to unknown version when npm is unreachable', async () => {
    writeVersion('0.6.6');
    writeBaseline({});
    mockNpm(null, false);

    const r = await detectCoreRuntime(project);

    expect(r.versionStatus).toBe('unknown');
    expect(r.latestVersion).toBeNull();
    expect(r.localVersion).toBe('0.6.6');
  });

  it('reports latest when local equals npm latest', async () => {
    writeVersion('0.6.6');
    writeBaseline({});
    mockNpm('0.6.6');

    const r = await detectCoreRuntime(project);

    expect(r.versionStatus).toBe('latest');
  });

  it('passes the configured proxy to the npm fetch (A1 uses proxy too)', async () => {
    writeVersion('0.6.6');
    writeBaseline({});
    mockNpm('0.7.0');

    await detectCoreRuntime(project, 'http://localhost:7890');

    expect(proxyAgentMock).toHaveBeenCalledWith('http://localhost:7890');
    const init = (vi.mocked(globalThis.fetch).mock.calls[0]?.[1] ?? {}) as { dispatcher?: unknown };
    expect(init.dispatcher).toBeDefined();
  });
});

describe('fetchLatestNpmVersion', () => {
  it('returns the latest version without a proxy', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ version: '1.2.3' }), { status: 200 }),
    );
    const v = await fetchLatestNpmVersion();
    expect(v).toBe('1.2.3');
    expect(proxyAgentMock).not.toHaveBeenCalled();
  });

  it('returns null on fetch failure (degrades, never throws)', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
    const v = await fetchLatestNpmVersion();
    expect(v).toBeNull();
  });
});

describe('detectCustomWorkflow', () => {
  it('identifies native when baseline tracks workflow.md', async () => {
    writeBaseline({ '.trellis/workflow.md': 'somehash' });
    const w = await detectCustomWorkflow(project, localMp);
    expect(w.id).toBe('native');
    expect(w.source).toBe('native');
    expect(w.identifiedBy).toBe('hash-present');
    expect(w.driftCount).toBe(0);
  });

  it('content-matches a pristine marketplace workflow (tdd)', async () => {
    const upstream = readFileSync(
      join(FIXTURE_MARKETPLACE, 'workflows', 'tdd', 'workflow.md'),
      'utf-8',
    );
    writeFile('.trellis/workflow.md', upstream);
    writeBaseline({});
    const w = await detectCustomWorkflow(project, localMp);
    expect(w.id).toBe('tdd');
    expect(w.identifiedBy).toBe('content-match');
    expect(w.driftCount).toBe(0);
    expect(w.upstreamReachable).toBe(true);
  });

  it('identifies workflow by bundle dir and flags a drifted workflow.md', async () => {
    const upstream = readFileSync(
      join(FIXTURE_MARKETPLACE, 'workflows', 'ai-native-harness-dev', 'workflow.md'),
      'utf-8',
    );
    writeFile('.trellis/workflow.md', `${upstream}\n# local edit`); // drifted
    mkdirSync(join(project, '.trellis', 'workflows', 'ai-native-harness-dev'), {
      recursive: true,
    });
    writeBaseline({});
    const w = await detectCustomWorkflow(project, localMp);
    expect(w.id).toBe('ai-native-harness-dev');
    expect(w.identifiedBy).toBe('bundle-dir');
    expect(w.driftCount).toBeGreaterThan(0);
    expect(w.driftFiles.some((d) => d.path === '.trellis/workflow.md')).toBe(true);
  });

  it('flags a drifted bundle asset', async () => {
    const upstreamWf = readFileSync(
      join(FIXTURE_MARKETPLACE, 'workflows', 'ai-native-harness-dev', 'workflow.md'),
      'utf-8',
    );
    writeFile('.trellis/workflow.md', upstreamWf); // pristine workflow.md
    writeFile('.trellis/workflows/ai-native-harness-dev/scripts/gate.py', 'modified asset');
    writeBaseline({});
    const w = await detectCustomWorkflow(project, localMp);
    expect(w.id).toBe('ai-native-harness-dev');
    expect(w.driftFiles.some((d) => d.path.endsWith('scripts/gate.py'))).toBe(true);
  });

  it('returns unknown when nothing matches and upstream unreachable', async () => {
    writeFile('.trellis/workflow.md', '# totally custom, matches nothing');
    writeBaseline({});
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
    const w = await detectCustomWorkflow(project, { source: 'gh:mindfold-ai/marketplace' });
    expect(w.id).toBe('unknown');
    expect(w.identifiedBy).toBe('unknown');
    expect(w.upstreamReachable).toBe(false);
  });
});

describe('computeWorkflowVersion', () => {
  it('aggregates overall = up-to-date for native pristine latest', async () => {
    writeVersion('0.6.6');
    writeBaseline({ '.trellis/workflow.md': computeHash('native') });
    writeFile('.trellis/workflow.md', 'native');
    mockNpm('0.6.6');
    const s = await computeWorkflowVersion(project, localMp, 'p1');
    expect(s.overall).toBe('up-to-date');
    expect(s.projectId).toBe('p1');
    expect(s.workflow.id).toBe('native');
    expect(s.lastSyncAt).toBeTruthy();
  });

  it('aggregates overall = behind when version lags', async () => {
    writeVersion('0.6.6');
    writeBaseline({ '.trellis/workflow.md': computeHash('native') });
    writeFile('.trellis/workflow.md', 'native');
    mockNpm('0.7.0');
    const s = await computeWorkflowVersion(project, localMp, 'p1');
    expect(s.overall).toBe('behind');
  });

  it('aggregates overall = workflow-drifted when custom workflow drifts', async () => {
    const upstream = readFileSync(
      join(FIXTURE_MARKETPLACE, 'workflows', 'ai-native-harness-dev', 'workflow.md'),
      'utf-8',
    );
    writeVersion('0.6.6');
    writeFile('.trellis/workflow.md', `${upstream}\n# edit`);
    mkdirSync(join(project, '.trellis', 'workflows', 'ai-native-harness-dev'), {
      recursive: true,
    });
    writeBaseline({});
    mockNpm('0.6.6');
    const s = await computeWorkflowVersion(project, localMp, 'p1');
    expect(s.overall).toBe('workflow-drifted');
  });

  it('degrades A2 independently when the marketplace source is malformed', async () => {
    // Non-native project (bundle dir present) + an invalid marketplace source
    // string would make detectCustomWorkflow throw. A1 must still come through.
    writeVersion('0.6.6');
    mkdirSync(join(project, '.trellis', 'workflows', 'tdd'), { recursive: true });
    writeFile('.trellis/workflow.md', '# custom');
    writeBaseline({});
    mockNpm('0.6.6');

    const s = await computeWorkflowVersion(project, { source: 'bitbucket:foo/bar' }, 'p1');

    expect(s.core.localVersion).toBe('0.6.6'); // A1 survived
    expect(s.core.versionStatus).toBe('latest');
    expect(s.workflow.id).toBe('unknown'); // A2 degraded
    expect(s.workflow.upstreamReachable).toBe(false);
    expect(s.error).toMatch(/workflow:/);
    expect(s.overall).toBe('up-to-date');
  });
});
