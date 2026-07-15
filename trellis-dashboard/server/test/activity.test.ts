import { describe, it, expect } from 'vitest';
import { computeProjectActivity } from '../src/scanner/activity.js';
import { join } from 'node:path';

const TASKS_DIR = join(import.meta.dirname, 'fixtures', 'seed-project', '.trellis', 'tasks');

describe('activity', () => {
  it('returns a Date for existing tasks dir', () => {
    const d = computeProjectActivity(TASKS_DIR);
    expect(d.getTime()).toBeGreaterThan(0);
  });

  it('returns epoch for missing dir', () => {
    const d = computeProjectActivity(join(TASKS_DIR, 'nope'));
    expect(d.getTime()).toBe(0);
  });
});
