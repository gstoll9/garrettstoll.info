import { describe, expect, it } from 'vitest';
import { getLayerSegments, planetStructures } from '@/app/solarsystem/data/planetStructure';

describe('planetStructures', () => {
  it('has the eight planets', () => {
    expect(Object.keys(planetStructures).sort()).toEqual(
      ['Earth', 'Jupiter', 'Mars', 'Mercury', 'Neptune', 'Saturn', 'Uranus', 'Venus'],
    );
  });

  for (const [name, structure] of Object.entries(planetStructures)) {
    describe(name, () => {
      const segs = getLayerSegments(structure);

      it('layers go strictly outward, centre to surface, then the atmosphere', () => {
        const solid = segs.filter(s => s.kind !== 'atmosphere');
        for (let i = 1; i < solid.length; i++) {
          expect(solid[i].radiusFraction).toBeGreaterThan(solid[i - 1].radiusFraction);
        }
        expect(solid[0].radiusFraction).toBeGreaterThan(0);
        expect(solid.at(-1)!.kind).toBe('crust');
        expect(solid.at(-1)!.radiusFraction).toBe(1);
      });

      it('atmosphere (if any) extends beyond the surface and its gases sum to ~100%', () => {
        const atmo = structure.atmosphere;
        if (!atmo) return;
        expect(segs.at(-1)!.kind).toBe('atmosphere');
        expect(atmo.radiusFraction).toBeGreaterThan(1);
        const total = atmo.composition.reduce((s, g) => s + g.percent, 0);
        expect(total).toBeGreaterThan(95);
        expect(total).toBeLessThanOrEqual(100.5);
      });

      it('physical facts are positive and plausible', () => {
        const f = structure.facts;
        expect(f.massKg).toBeGreaterThan(1e22);
        expect(f.gravityMs2).toBeGreaterThan(1);
        expect(f.meanRadiusKm).toBeGreaterThan(2000);
        expect(f.densityGCm3).toBeGreaterThan(0.5);
        expect(Math.abs(f.axialTiltDeg)).toBeLessThanOrEqual(180);
      });

      it('density agrees with mass and radius within 3%', () => {
        const f = structure.facts;
        const volM3 = (4 / 3) * Math.PI * (f.meanRadiusKm * 1e3) ** 3;
        const gcm3 = f.massKg / volM3 / 1000;
        expect(Math.abs(gcm3 - f.densityGCm3) / f.densityGCm3).toBeLessThan(0.03);
      });
    });
  }
});
