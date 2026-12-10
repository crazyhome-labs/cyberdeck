import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

describe('privacy guard', () => {
  it('pattern list lives in a git-ignored local file', () => {
    expect(() => execSync('git check-ignore -q .privacy-patterns')).not.toThrow();
  });
  it('tracked privacy test holds no literal pattern list and does not exclude itself', () => {
    const src = readFileSync('test/privacy.test.ts', 'utf8');
    expect(src).not.toMatch(/FORBIDDEN\s*=\s*\[/);
    expect(src).not.toMatch(/!==\s*'test\/privacy\.test\.ts'/);
  });
});
