import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

describe('ci workflows', () => {
  it('tests run on every push without the HACS check', () => {
    const v = readFileSync('.github/workflows/validate.yml', 'utf8');
    expect(v).not.toContain('hacs/action');
  });
  it('HACS check runs only once a release (with its asset) exists', () => {
    expect(existsSync('.github/workflows/hacs.yml')).toBe(true);
    const h = readFileSync('.github/workflows/hacs.yml', 'utf8');
    expect(h).toMatch(/release:\s*\n\s*types:\s*\[published\]/);
    expect(h).toContain('workflow_dispatch');
    expect(h).toContain('category: plugin');
  });
});
