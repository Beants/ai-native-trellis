import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { execFile } from 'node:child_process';

vi.mock('node:child_process', () => ({ execFile: vi.fn() }));

// Mock undici so the github proxy path can be exercised without a real proxy.
// ProxyAgent is only constructed when `proxy` is set on a github source.
const proxyAgentMock = vi.fn().mockImplementation((uri: string) => ({ uri }));
vi.mock('undici', () => ({ ProxyAgent: proxyAgentMock }));

import { join } from 'node:path';
import {
  parseMarketplaceSource,
  resolveUpstreamFile,
  listWorkflowTemplates,
  readManifest,
  glabApiRaw,
} from '../src/scanner/marketplace-source.js';
import type { MarketplaceConfig } from '../src/schemas/types.js';

const FIXTURE = join(import.meta.dirname, 'fixtures', 'marketplace');

function localConfig(localPath: string | undefined = FIXTURE): MarketplaceConfig {
  const cfg: MarketplaceConfig = { source: 'gh:mindfold-ai/marketplace' };
  if (localPath !== undefined) cfg.localPath = localPath;
  return cfg;
}

// Default: remote returns 404 so local-first paths are deterministic and
// offline-safe. Tests that need remote content override this mock.
beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 404 }));
  proxyAgentMock.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseMarketplaceSource', () => {
  it('parses gh: prefix with default main ref', () => {
    const p = parseMarketplaceSource('gh:mindfold-ai/marketplace');
    expect(p).toMatchObject({ provider: 'github', owner: 'mindfold-ai', repo: 'marketplace', ref: 'main' });
    expect(p.host).toBeUndefined();
    expect(p.rawBase).toBe('https://raw.githubusercontent.com/mindfold-ai/marketplace/main');
  });

  it('parses github.com URL', () => {
    const p = parseMarketplaceSource('https://github.com/mindfold-ai/marketplace');
    expect(p.provider).toBe('github');
    expect(p.owner).toBe('mindfold-ai');
    expect(p.repo).toBe('marketplace');
  });

  it('parses a self-hosted gitlab URL as gitlab', () => {
    const p = parseMarketplaceSource(
      'https://gitlab-cloud.hisense.com/ai-engineering-practices/trellis-marketplace.git',
    );
    expect(p).toMatchObject({
      provider: 'gitlab',
      host: 'gitlab-cloud.hisense.com',
      owner: 'ai-engineering-practices',
      repo: 'trellis-marketplace',
      ref: 'main',
    });
    expect(p.rawBase).toBe(
      'https://gitlab-cloud.hisense.com/ai-engineering-practices/trellis-marketplace/-/raw/main',
    );
  });

  it('parses gitlab: prefix as gitlab.com', () => {
    const p = parseMarketplaceSource('gitlab:myorg/marketplace#dev');
    expect(p).toMatchObject({ provider: 'gitlab', host: 'gitlab.com', owner: 'myorg', repo: 'marketplace', ref: 'dev' });
  });

  it('throws on unsupported source', () => {
    expect(() => parseMarketplaceSource('bitbucket:foo/bar')).toThrow(/Unsupported/);
  });
});

describe('resolveUpstreamFile', () => {
  it('reads from local checkout when configured', async () => {
    const content = await resolveUpstreamFile(localConfig(), 'tdd', 'workflow.md');
    expect(content).toContain('# TDD workflow');
  });

  it('falls back to remote when local path absent', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('# remote content', { status: 200 }));
    const content = await resolveUpstreamFile(
      { source: 'gh:mindfold-ai/marketplace' },
      'tdd',
      'workflow.md',
    );
    expect(content).toBe('# remote content');
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('returns null when remote unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
    const content = await resolveUpstreamFile(
      { source: 'gh:mindfold-ai/marketplace' },
      'tdd',
      'workflow.md',
    );
    expect(content).toBeNull();
  });

  it('rejects escaping paths', async () => {
    await expect(
      resolveUpstreamFile(localConfig(), 'tdd', '../../../etc/passwd'),
    ).rejects.toThrow(/escapes/);
  });

  it('routes github fetch through ProxyAgent when proxy is configured', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('# proxied', { status: 200 }));
    const mp: MarketplaceConfig = {
      source: 'gh:mindfold-ai/marketplace',
      proxy: 'http://localhost:7890',
    };
    const content = await resolveUpstreamFile(mp, 'tdd', 'workflow.md');
    expect(content).toBe('# proxied');
    // ProxyAgent must have been constructed with the configured proxy URI.
    expect(proxyAgentMock).toHaveBeenCalledWith('http://localhost:7890');
    // The dispatcher option must be passed to fetch (undici reads it).
    const init = (vi.mocked(globalThis.fetch).mock.calls[0]?.[1] ?? {}) as { dispatcher?: unknown };
    expect(init.dispatcher).toBeDefined();
  });

  it('does not use a proxy when not configured (direct fetch)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('# direct', { status: 200 }));
    const content = await resolveUpstreamFile(
      { source: 'gh:mindfold-ai/marketplace' },
      'tdd',
      'workflow.md',
    );
    expect(content).toBe('# direct');
    expect(proxyAgentMock).not.toHaveBeenCalled();
  });

  it('uses glab (not github raw/proxy) for a gitlab source', async () => {
    const glabExec = vi.mocked(execFile);
    glabExec.mockImplementation(
      (
        _cmd: string,
        _args: unknown,
        _opts: unknown,
        cb: (e: unknown, o: { stdout: string; stderr: string }) => void,
      ) => cb(null, { stdout: '# glab content', stderr: '' }),
    );
    const mp: MarketplaceConfig = {
      source: 'https://gitlab.example.com/group/repo',
      proxy: 'http://localhost:7890', // must be IGNORED for gitlab
    };
    const content = await resolveUpstreamFile(mp, 'tdd', 'workflow.md');
    expect(content).toBe('# glab content');
    expect(glabExec).toHaveBeenCalled();
    // proxy must not be constructed for gitlab (glab manages its own network).
    expect(proxyAgentMock).not.toHaveBeenCalled();
  });
});

describe('listWorkflowTemplates', () => {
  it('lists only workflow entries from local index', async () => {
    const entries = await listWorkflowTemplates(localConfig());
    const ids = entries.map((e) => e.id).sort();
    expect(ids).toEqual(['ai-native-harness-dev', 'tdd']);
  });

  it('records manifest path for bundle workflows', async () => {
    const entries = await listWorkflowTemplates(localConfig());
    const tdd = entries.find((e) => e.id === 'tdd');
    const ai = entries.find((e) => e.id === 'ai-native-harness-dev');
    expect(tdd?.manifest).toBeUndefined();
    expect(ai?.manifest).toBe('workflows/ai-native-harness-dev/manifest.json');
  });

  it('returns empty when remote index unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
    const entries = await listWorkflowTemplates({ source: 'gh:mindfold-ai/marketplace' });
    expect(entries).toEqual([]);
  });
});

describe('readManifest', () => {
  it('parses a manifest with assets', async () => {
    const m = await readManifest(localConfig(), 'ai-native-harness-dev');
    expect(m?.version).toBe(1);
    expect(m?.assets.length).toBeGreaterThan(0);
    expect(m?.assets.some((a) => a.executable)).toBe(true);
  });

  it('returns null for a workflow without manifest', async () => {
    const m = await readManifest(localConfig(), 'tdd');
    expect(m).toBeNull();
  });
});

describe('glabApiRaw', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mockFn = () => execFile as any;

  it('builds the gitlab API path and returns stdout', async () => {
    mockFn().mockImplementation(
      (_cmd: string, _args: unknown, _opts: unknown, cb: (e: unknown, o: { stdout: string; stderr: string }) => void) =>
        cb(null, { stdout: 'raw-content', stderr: '' }),
    );
    const out = await glabApiRaw(
      'gitlab.example.com',
      'group',
      'repo',
      'workflows/tdd/workflow.md',
      'main',
    );
    expect(out).toBe('raw-content');
    const calls = mockFn().mock.calls as unknown[][];
    const cmd = calls[0]?.[0];
    const argv = calls[0]?.[1] as string[];
    expect(cmd).toBe('glab');
    expect(argv?.[0]).toBe('api');
    expect(argv).toContain('--hostname');
    expect(argv).toContain('gitlab.example.com');
    const apiPath = argv[argv.length - 1];
    expect(apiPath).toMatch(/group%2Frepo/);
    expect(apiPath).toMatch(/repository\/files/);
    expect(apiPath).toMatch(/raw\?ref=main/);
  });

  it('returns null when glab fails', async () => {
    mockFn().mockImplementation(
      (_cmd: string, _args: unknown, _opts: unknown, cb: (e: unknown) => void) =>
        cb(new Error('glab not found')),
    );
    const out = await glabApiRaw('gitlab.example.com', 'g', 'r', 'index.json', 'main');
    expect(out).toBeNull();
  });
});
