import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { comets } from '@/app/solarsystem/data/comets';

const focusDir = path.resolve(__dirname, '../../public/worldmap/focus');
const ids = fs.readdirSync(focusDir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''));

const Index = z.object({
  generated: z.string(),
  source: z.object({ name: z.string(), url: z.string().url(), license: z.string() }),
  label: z.string(),
  shards: z.number().int().positive(),
  categories: z.array(z.object({ id: z.string(), label: z.string(), color: z.string().regex(/^#[0-9a-f]{6}$/i) })).min(1),
  points: z.array(z.array(z.any())).min(1),
});

describe('worldmap focus indexes', () => {
  it('finds the expected focuses', () => {
    expect(ids).toEqual(expect.arrayContaining(['airports', 'archaeology', 'astrophysics', 'ports', 'universities']));
  });

  for (const id of ids) {
    describe(id, () => {
      const data = JSON.parse(fs.readFileSync(path.join(focusDir, `${id}.json`), 'utf8'));

      it('matches the schema', () => {
        Index.parse(data);
      });

      it('every point has a valid category, coordinates and unique id', () => {
        const cats = new Set<number>(data.categories.map((_: unknown, i: number) => i));
        const seen = new Set<string>();
        for (const p of data.points) {
          const [pid, cat, , lon, lat] = p;
          expect(typeof pid).toBe('string');
          expect(seen.has(pid), `duplicate id ${pid}`).toBe(false);
          seen.add(pid);
          expect(cats.has(cat), `${pid}: category index ${cat}`).toBe(true);
          expect(lon).toBeGreaterThanOrEqual(-180);
          expect(lon).toBeLessThanOrEqual(180);
          expect(lat).toBeGreaterThanOrEqual(-90);
          expect(lat).toBeLessThanOrEqual(90);
        }
      });

      it('shard files exist', () => {
        const dir = path.join(focusDir, id);
        expect(fs.readdirSync(dir).filter(f => f.endsWith('.json')).length).toBeGreaterThan(0);
        expect(fs.existsSync(path.join(dir, '0.json'))).toBe(true);
      });
    });
  }
});

describe('comet elements', () => {
  it('are physically valid', () => {
    expect(comets.length).toBeGreaterThan(5);
    for (const c of comets) {
      expect(c.q, c.name).toBeGreaterThan(0);
      expect(c.e, c.name).toBeGreaterThanOrEqual(0);
      expect(c.inclinationDeg, c.name).toBeLessThanOrEqual(180);
      if (c.kind === 'interstellar') expect(c.e, c.name).toBeGreaterThan(1);
      if (c.kind === 'periodic') expect(c.e, c.name).toBeLessThan(1);
    }
  });
});
