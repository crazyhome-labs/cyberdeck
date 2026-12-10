import { describe, it, expect } from 'vitest';
import { existsSync, statSync } from 'node:fs';

describe('bundle', () => {
  it('dist/cyberdeck.js exists and is under 60 kB', () => {
    expect(existsSync('dist/cyberdeck.js')).toBe(true);
    expect(statSync('dist/cyberdeck.js').size).toBeLessThan(60000);
  });
});
