import { describe, it, expect } from 'vitest';
import { WorkflowVersionCache } from '../src/scanner/workflow-version-cache.js';
import type { WorkflowVersionStatus } from '../src/schemas/types.js';

function makeStatus(id: string): WorkflowVersionStatus {
  return {
    projectId: id,
    core: {
      localVersion: '0.6.6',
      latestVersion: '0.6.6',
      versionStatus: 'latest',
      driftFiles: [],
      modifiedCount: 0,
    },
    workflow: {
      id: 'native',
      source: 'native',
      identifiedBy: 'hash-present',
      upstreamReachable: true,
      driftFiles: [],
      driftCount: 0,
    },
    lastSyncAt: null,
    checkedAt: 'now',
    overall: 'up-to-date',
  };
}

describe('WorkflowVersionCache', () => {
  it('misses when empty', () => {
    const c = new WorkflowVersionCache();
    expect(c.get('p1')).toBeUndefined();
  });

  it('hits after set within TTL', () => {
    const c = new WorkflowVersionCache();
    c.set('p1', makeStatus('p1'));
    expect(c.get('p1')?.projectId).toBe('p1');
  });

  it('expires after TTL', async () => {
    const c = new WorkflowVersionCache(10);
    c.set('p1', makeStatus('p1'));
    await new Promise((r) => setTimeout(r, 20));
    expect(c.get('p1')).toBeUndefined();
  });

  it('dedupes concurrent computes and caches the result', async () => {
    const c = new WorkflowVersionCache();
    let calls = 0;
    const fn = async (): Promise<WorkflowVersionStatus> => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return makeStatus('p1');
    };
    const [a, b] = await Promise.all([c.compute('p1', false, fn), c.compute('p1', false, fn)]);
    expect(a).toBe(b);
    expect(calls).toBe(1);
    // subsequent call hits cache
    const d = await c.compute('p1', false, fn);
    expect(d).toBe(a);
    expect(calls).toBe(1);
  });

  it('force bypasses cache and dedupe', async () => {
    const c = new WorkflowVersionCache();
    let calls = 0;
    const fn = async (): Promise<WorkflowVersionStatus> => {
      calls++;
      return makeStatus('p1');
    };
    await c.compute('p1', false, fn);
    await c.compute('p1', true, fn);
    expect(calls).toBe(2);
  });

  it('invalidate clears a single entry', () => {
    const c = new WorkflowVersionCache();
    c.set('p1', makeStatus('p1'));
    c.set('p2', makeStatus('p2'));
    c.invalidate('p1');
    expect(c.get('p1')).toBeUndefined();
    expect(c.get('p2')?.projectId).toBe('p2');
  });

  it('invalidate() clears all', () => {
    const c = new WorkflowVersionCache();
    c.set('p1', makeStatus('p1'));
    c.invalidate();
    expect(c.get('p1')).toBeUndefined();
  });
});
