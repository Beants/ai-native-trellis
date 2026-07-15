import { describe, it, expect } from 'vitest';
import { parseTask, parseTaskFile, computeTaskActivity } from '../src/scanner/task-parser.js';
import { join } from 'node:path';

const FIXTURE = join(import.meta.dirname, 'fixtures', 'seed-project', '.trellis', 'tasks');

describe('task-parser', () => {
  describe('parseTaskFile', () => {
    it('parses a valid task.json', () => {
      const t = parseTaskFile(join(FIXTURE, '01-task-in-progress', 'task.json'));
      expect(t).not.toBeNull();
      expect(t?.id).toBe('task-in-progress');
      expect(t?.priority).toBe('P1');
      expect(t?.relatedFiles).toEqual(['src/foo.ts']);
      expect(t?.notes).toBe('in progress note');
      expect(t?.meta).toEqual({ custom: 'value' });
    });

    it('returns null for partial/corrupt JSON', () => {
      const t = parseTaskFile(join(FIXTURE, '04-broken-task', 'task.json'));
      expect(t).toBeNull();
    });

    it('returns null for missing file', () => {
      const t = parseTaskFile(join(FIXTURE, 'does-not-exist', 'task.json'));
      expect(t).toBeNull();
    });
  });

  describe('parseTask (rich)', () => {
    it('attaches hasPrd/hasDesign/hasImplement flags', () => {
      const t = parseTask(join(FIXTURE, '01-task-in-progress'), 'pid', false);
      expect(t).not.toBeNull();
      expect(t?.hasPrd).toBe(true);
      expect(t?.hasDesign).toBe(true);
      expect(t?.hasImplement).toBe(false);
    });

    it('marks archived tasks when isArchived=true', () => {
      const t = parseTask(join(FIXTURE, 'archive', 'old-task'), 'pid', true);
      expect(t?.isArchived).toBe(true);
    });

    it('computes lastActivityAt from files in dir', () => {
      const t = parseTask(join(FIXTURE, '01-task-in-progress'), 'pid', false);
      expect(t?.lastActivityAt.getTime()).toBeGreaterThan(0);
    });
  });

  describe('computeTaskActivity', () => {
    it('returns epoch for empty dir', () => {
      const d = computeTaskActivity(join(FIXTURE, 'does-not-exist'));
      expect(d.getTime()).toBe(0);
    });
  });
});
