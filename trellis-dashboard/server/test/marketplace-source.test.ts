import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { join } from 'node:path';
import {
  parseMarketplaceSource,
  resolveUpstreamFile,
  listWorkflowTemplates,
  readManifest,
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
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('parseMarketplaceSource', () => {
  it('parses gh: prefix with default main ref', () => {
    const p = parseMarketplaceSource('gh:mindfold-ai/marketplace');
    expect(p).toMatchObject({ owner: 'mindfold-ai', repo: 'marketplace', ref: 'main' });
    expect(p.rawBase).toBe('https://raw.githubusercontent.com/mindfold-ai/marketplace/main');
  });

  it('parses github.com URL', () => {
    const p = parseMarketplaceSource('https://github.com/mindfold-ai/marketplace');
    expect(p.owner).toBe('mindfold-ai');
    expect(p.repo).toBe('marketplace');
  });

  it('throws on unsupported source', () => {
    expect(() => parseMarketplaceSource('gitlab:foo/bar')).toThrow(/Unsupported/);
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
