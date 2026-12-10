import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

describe('ci workflows', () => {
  it('tests run on every push without the HACS check', () => {
    const v = readFileSync('.github/workflows/validate.yml', 'utf8');
    expect(v).not.toContain('hacs/action');
  });
  it('release workflow creates the release from package.json version on push to main', () => {
    const r = readFileSync('.github/workflows/release.yml', 'utf8');
    expect(r).toMatch(/push:\s*\n\s*branches:\s*\[main\]/);
    expect(r).toContain('package.json');
    expect(r).toContain('gh release create');
    expect(r).toContain('dist/cyberdeck.js');
  });
  it('HACS check runs only once a release (with its asset) exists', () => {
    expect(existsSync('.github/workflows/hacs.yml')).toBe(true);
    const h = readFileSync('.github/workflows/hacs.yml', 'utf8');
    expect(h).toMatch(/workflow_run:\s*\n\s*workflows:\s*\[Release\]/);
    expect(h).toContain('workflow_dispatch');
    expect(h).toContain('category: plugin');
  });
});
