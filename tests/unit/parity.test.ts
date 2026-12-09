import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import fs from 'node:fs';
import path from 'node:path';
import { countrySlug as appSlug } from '@/app/worldmap/lib/countryNames';
import { countrySlug as scriptSlug } from '../../scripts/worldmap-geo.mjs';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

// Pull `function shardOf(...) { ... }` out of a source file, whitespace-normalised.
function shardOfSource(file: string) {
  const src = read(file);
  const m = src.match(/function shardOf\([^)]*\)\s*\{[\s\S]*?\n\}/);
  if (!m) throw new Error(`shardOf not found in ${file}`);
  return m[0].replace(/\s+/g, ' ').replace(/: (string|number)/g, '');
}

describe('app/script duplicates stay in lockstep', () => {
  it('countrySlug: app and build script agree on any input', () => {
    fc.assert(fc.property(fc.string({ unit: 'binary' }), s => appSlug(s) === scriptSlug(s)));
    for (const s of ['Côte d’Ivoire', 'São Tomé and Príncipe', 'Türkiye', 'Bosnia and Herz.', 'Curaçao'])
      expect(appSlug(s)).toBe(scriptSlug(s));
  });

  it('countrySlug output is a safe file name', () => {
    fc.assert(fc.property(fc.string({ unit: 'binary' }), s => /^[a-z0-9-]*$/.test(appSlug(s))));
  });

  it('shardOf: identical source in lib/focus.ts and scripts/build-focus.mjs', () => {
    expect(shardOfSource('src/app/worldmap/lib/focus.ts')).toBe(shardOfSource('scripts/build-focus.mjs'));
  });

  // KNOWN BUG (it.fails flips red once fixed; fixing needs regenerating every shard via build-focus.mjs)
  it.fails('shardOf: QID branch is not a dead regex (a literal "Qd+" would never match "Q42")', () => {
    // Currently both files contain /^Qd+$/ instead of /^Q\d+$/, so every id takes the hash
    // path. Harmless while both agree, but the intended numeric branch never runs.
    expect(shardOfSource('src/app/worldmap/lib/focus.ts')).toContain('\\d');
  });
});
