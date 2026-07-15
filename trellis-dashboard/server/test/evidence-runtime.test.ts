import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import {
  parseGateResultJsonl,
  summarizeEvidence,
  parseBaselineDiff,
  parseEvidenceRuntime,
} from '../src/scanner/evidence-runtime.js';

function makeTmpTaskDir(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), `ev-test-${name}-`));
  const taskDir = join(dir, name);
  mkdirSync(taskDir, { recursive: true });
  return taskDir;
}

describe('evidence-runtime scanner', () => {
  describe('parseGateResultJsonl', () => {
    it('returns empty array for missing file', () => {
      expect(parseGateResultJsonl('/nonexistent/path.jsonl')).toEqual([]);
    });

    it('parses valid events', () => {
      const dir = makeTmpTaskDir('pass');
      const path = join(dir, 'gate-result.jsonl');
      writeFileSync(path, [
        JSON.stringify({ schema: 1, ts: '2026-07-08T10:00:00Z', task: 'test', phase: 'check', gate: 'test', command: 'pnpm test', status: 'pass', duration_ms: 100, hard: true, summary: 'ok', evidence: [], new_failures: 0 }),
        JSON.stringify({ schema: 1, ts: '2026-07-08T10:01:00Z', task: 'test', phase: 'check', gate: 'typecheck', command: 'pnpm typecheck', status: 'fail', duration_ms: 200, hard: true, summary: 'exit 1', evidence: ['src/foo.ts'], new_failures: 2 }),
      ].join('\n') + '\n');

      const events = parseGateResultJsonl(path);
      expect(events).toHaveLength(2);
      expect(events[0]!.status).toBe('pass');
      expect(events[1]!.status).toBe('fail');
      expect(events[1]!.hard).toBe(true);
      expect(events[1]!.new_failures).toBe(2);
    });

    it('skips malformed lines gracefully', () => {
      const dir = makeTmpTaskDir('malformed');
      const path = join(dir, 'gate-result.jsonl');
      writeFileSync(path, 'not json\n' + JSON.stringify({ schema: 1, ts: '2026-07-08T10:00:00Z', task: 't', phase: 'check', gate: 'test', command: '', status: 'pass', duration_ms: 0, hard: false, summary: '', evidence: [], new_failures: 0 }) + '\n');

      const events = parseGateResultJsonl(path);
      expect(events).toHaveLength(1);
      expect(events[0]!.status).toBe('pass');
    });

    it('normalizes unknown enum values to safe defaults', () => {
      const dir = makeTmpTaskDir('normalize');
      const path = join(dir, 'gate-result.jsonl');
      writeFileSync(path, JSON.stringify({ schema: 1, ts: '2026-07-08T10:00:00Z', task: 't', phase: 'invalid_phase', gate: 'unknown_gate', command: '', status: 'invalid_status', duration_ms: 0, hard: false, summary: '', evidence: [], new_failures: 0 }) + '\n');

      const events = parseGateResultJsonl(path);
      expect(events).toHaveLength(1);
      expect(events[0]!.phase).toBe('check');
      expect(events[0]!.status).toBe('skipped');
    });
  });

  describe('summarizeEvidence', () => {
    it('computes correct aggregates', () => {
      const events = parseGateResultJsonl(
        (() => {
          const dir = makeTmpTaskDir('summary');
          const path = join(dir, 'gate-result.jsonl');
          writeFileSync(path, [
            JSON.stringify({ schema: 1, ts: '2026-07-08T10:00:00Z', task: 't', phase: 'check', gate: 'test', command: '', status: 'pass', duration_ms: 0, hard: true, summary: '', evidence: [], new_failures: 0 }),
            JSON.stringify({ schema: 1, ts: '2026-07-08T11:00:00Z', task: 't', phase: 'check', gate: 'lint', command: '', status: 'fail', duration_ms: 0, hard: true, summary: '', evidence: [], new_failures: 0 }),
            JSON.stringify({ schema: 1, ts: '2026-07-08T12:00:00Z', task: 't', phase: 'check', gate: 'soft', command: '', status: 'warn', duration_ms: 0, hard: false, summary: '', evidence: [], new_failures: 0 }),
            JSON.stringify({ schema: 1, ts: '2026-07-08T09:00:00Z', task: 't', phase: 'check', gate: 'skip', command: '', status: 'skipped', duration_ms: 0, hard: true, summary: '', evidence: [], new_failures: 0 }),
          ].join('\n') + '\n');
          return path;
        })(),
      );

      const summary = summarizeEvidence(events);
      expect(summary.total).toBe(4);
      expect(summary.pass).toBe(1);
      expect(summary.fail).toBe(1);
      expect(summary.warn).toBe(1);
      expect(summary.skipped).toBe(1);
      expect(summary.hardFailures).toBe(1);
      expect(summary.softScars).toBe(1);
      expect(summary.latestAt).toBe('2026-07-08T12:00:00Z');
      expect(summary.recentEvents).toHaveLength(4);
    });

    it('handles empty events', () => {
      const summary = summarizeEvidence([]);
      expect(summary.total).toBe(0);
      expect(summary.latestAt).toBeNull();
      expect(summary.recentEvents).toEqual([]);
    });
  });

  describe('parseBaselineDiff', () => {
    it('returns null for missing file', () => {
      expect(parseBaselineDiff('/nonexistent/diff.json')).toBeNull();
    });

    it('parses blocking diff', () => {
      const dir = makeTmpTaskDir('blocking');
      const baselineDir = join(dir, 'baseline');
      mkdirSync(baselineDir, { recursive: true });
      writeFileSync(join(baselineDir, 'diff.json'), JSON.stringify({
        schema: 1, task: 't', before: 'baseline/before.json', after: 'baseline/after.json',
        new_failures: ['[typecheck] src/new.ts:1:1 - error'], known_failures: [], resolved_failures: [], blocking: true,
      }));
      writeFileSync(join(baselineDir, 'before.json'), JSON.stringify({ schema: 1, task: 't', ts: '2026-07-08T10:00:00Z', commands: {} }));
      writeFileSync(join(baselineDir, 'after.json'), JSON.stringify({ schema: 1, task: 't', ts: '2026-07-08T11:00:00Z', commands: {} }));

      const diff = parseBaselineDiff(join(baselineDir, 'diff.json'));
      expect(diff).not.toBeNull();
      expect(diff!.blocking).toBe(true);
      expect(diff!.newFailures).toHaveLength(1);
      expect(diff!.beforeAt).toBe('2026-07-08T10:00:00Z');
    });

    it('parses non-blocking diff with known failures only', () => {
      const dir = makeTmpTaskDir('known');
      const baselineDir = join(dir, 'baseline');
      mkdirSync(baselineDir, { recursive: true });
      writeFileSync(join(baselineDir, 'diff.json'), JSON.stringify({
        schema: 1, task: 't', before: 'b.json', after: 'a.json',
        new_failures: [], known_failures: ['old error'], resolved_failures: [], blocking: false,
      }));

      const diff = parseBaselineDiff(join(baselineDir, 'diff.json'));
      expect(diff!.blocking).toBe(false);
      expect(diff!.knownFailures).toHaveLength(1);
    });
  });

  describe('parseEvidenceRuntime', () => {
    it('returns null summaries for empty task dir', () => {
      const dir = makeTmpTaskDir('empty');
      const result = parseEvidenceRuntime(dir);
      expect(result.evidenceSummary).toBeNull();
      expect(result.baselineDiff).toBeNull();
    });

    it('returns both summaries for complete task dir', () => {
      const dir = makeTmpTaskDir('complete');
      const baselineDir = join(dir, 'baseline');
      mkdirSync(baselineDir, { recursive: true });
      writeFileSync(join(dir, 'gate-result.jsonl'),
        JSON.stringify({ schema: 1, ts: '2026-07-08T10:00:00Z', task: 't', phase: 'check', gate: 'test', command: 'test', status: 'pass', duration_ms: 10, hard: true, summary: 'ok', evidence: [], new_failures: 0 }) + '\n');
      writeFileSync(join(baselineDir, 'diff.json'), JSON.stringify({
        schema: 1, task: 't', before: 'b.json', after: 'a.json', new_failures: [], known_failures: [], resolved_failures: [], blocking: false,
      }));

      const result = parseEvidenceRuntime(dir);
      expect(result.evidenceSummary).not.toBeNull();
      expect(result.evidenceSummary!.total).toBe(1);
      expect(result.baselineDiff).not.toBeNull();
      expect(result.baselineDiff!.blocking).toBe(false);
    });
  });
});
