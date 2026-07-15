import { describe, it, expect } from 'vitest';
import { normalize, isSubpath, toKebabId } from '../src/scanner/paths.js';

describe('paths', () => {
  describe('normalize', () => {
    it('resolves relative to absolute', () => {
      expect(normalize('.').startsWith('/')).toBe(true);
    });
    it('handles non-existent paths without throwing', () => {
      expect(() => normalize('/definitely/not/here/xyz')).not.toThrow();
    });
  });

  describe('isSubpath', () => {
    it('returns true for descendant', () => {
      expect(isSubpath('/Users/xu', '/Users/xu/docs')).toBe(true);
    });
    it('returns true for same path', () => {
      expect(isSubpath('/Users/xu', '/Users/xu')).toBe(true);
    });
    it('returns false for sibling', () => {
      expect(isSubpath('/Users/xu', '/Users/yv')).toBe(false);
    });
    it('returns false for unrelated path', () => {
      expect(isSubpath('/Users/xu/docs', '/etc/passwd')).toBe(false);
    });
  });

  describe('toKebabId', () => {
    it('converts ASCII names to kebab-case', () => {
      expect(toKebabId('SCPAssistant')).toBe('scpassistant');
      expect(toKebabId('My Project Name')).toBe('my-project-name');
    });
    it('handles CJK names by falling back to hash', () => {
      const id = toKebabId('马旭');
      expect(id).toMatch(/^proj-[a-z0-9]+$/);
    });
    it('handles mixed names', () => {
      expect(toKebabId('Trellis（本体）')).toBe('trellis');
    });
  });
});
