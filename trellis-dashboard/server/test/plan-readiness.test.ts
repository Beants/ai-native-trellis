import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { parsePlanReadiness } from '../src/scanner/plan-readiness.js';

function makeTmpTaskDir(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), `pr-test-${name}-`));
  mkdirSync(dir, { recursive: true });
  return dir;
}

describe('plan-readiness scanner', () => {
  it('returns all-false for empty task dir', () => {
    const dir = makeTmpTaskDir('empty');
    const r = parsePlanReadiness(dir);
    expect(r.status).toBeNull();
    expect(r.prdReady).toBe(false);
    expect(r.designReady).toBe(false);
    expect(r.implementReady).toBe(false);
    expect(r.sourceIndexReady).toBe(false);
    expect(r.selfCheckPassed).toBe(false);
    expect(r.specFreezeConfirmed).toBe(false);
  });

  it('detects artifact presence', () => {
    const dir = makeTmpTaskDir('artifacts');
    writeFileSync(join(dir, 'prd.md'), '# PRD\n');
    writeFileSync(join(dir, 'design.md'), '# Design\n');
    writeFileSync(join(dir, 'implement.md'), '# Implement\n');
    writeFileSync(join(dir, 'source-index.md'), '# Sources\n');

    const r = parsePlanReadiness(dir);
    expect(r.prdReady).toBe(true);
    expect(r.designReady).toBe(true);
    expect(r.implementReady).toBe(true);
    expect(r.sourceIndexReady).toBe(true);
  });

  it('parses plan-state.yaml status', () => {
    const dir = makeTmpTaskDir('planstate');
    writeFileSync(join(dir, 'plan-state.yaml'), 'status: ready_for_spec_freeze\nreadiness:\n  self_check_passed: true\n  spec_freeze_confirmed: false\n');

    const r = parsePlanReadiness(dir);
    expect(r.status).toBe('ready_for_spec_freeze');
    expect(r.selfCheckPassed).toBe(true);
    expect(r.specFreezeConfirmed).toBe(false);
  });

  it('parses spec_freeze_confirmed true', () => {
    const dir = makeTmpTaskDir('frozen');
    writeFileSync(join(dir, 'plan-state.yaml'), 'status: spec_frozen\nreadiness:\n  self_check_passed: true\n  spec_freeze_confirmed: true\n');

    const r = parsePlanReadiness(dir);
    expect(r.specFreezeConfirmed).toBe(true);
  });

  it('detects self-check passed from plan-self-check.md', () => {
    const dir = makeTmpTaskDir('selfcheck');
    writeFileSync(join(dir, 'plan-self-check.md'), '# Self Check\n\nstatus: `pass`\n');

    const r = parsePlanReadiness(dir);
    expect(r.selfCheckPassed).toBe(true);
  });
});
