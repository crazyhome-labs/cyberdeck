import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

// Guard: the public repository must never contain the owner's personal data.
// The words to block are kept OUTSIDE the repo, in the git-ignored file `.privacy-patterns`
// (one case-insensitive regex per line), so the guard never publishes what it protects.
const PATTERN_FILE = '.privacy-patterns';
const patterns = existsSync(PATTERN_FILE)
  ? readFileSync(PATTERN_FILE, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).map((p) => new RegExp(p, 'i'))
  : [];

describe('privacy', () => {
  it.runIf(patterns.length > 0)('tracked files contain no personal data', () => {
    const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => f && !/\.(png|jpg)$/.test(f));
    const hits: string[] = [];
    for (const f of files) {
      if (!existsSync(f)) continue;
      const txt = readFileSync(f, 'utf8');
      patterns.forEach((re, i) => { if (re.test(txt)) hits.push(`${f}: pattern #${i + 1}`); });
    }
    expect(hits).toEqual([]);
  });
  it('readme and workflows exist', () => {
    const files = execSync('git ls-files', { encoding: 'utf8' });
    expect(files).toContain('README.md');
    expect(files).toContain('.github/workflows/release.yml');
    expect(files).toContain('.github/workflows/validate.yml');
  });
});
