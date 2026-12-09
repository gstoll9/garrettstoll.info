import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { orbitalPosition, type OrbitProps } from '@/app/solarsystem/utils';

// Epoch-anchored branch: solves Kepler's equation with Newton's method. The old fixed-point
// loop was tens of degrees off for high eccentricity (Sedna), so check the geometry holds.
const EPOCH = Date.UTC(2000, 0, 1);

const orbit = (a: number, e: number, i: number, node: number, w: number, m0: number, period: number): OrbitProps => ({
  semimajorAxis: a,
  semimajorAxisSimplified: a,
  eccentricity: e,
  inclination: i,
  longitudeOfAscendingNode: node,
  argumentOfPerihelion: w,
  meanAnomaly: m0,
  orbitalPeriod: period,
  epochMs: EPOCH,
});

// scene (x, y, z) = (X, Z, -Y) in the orbital frame; only the length matters here
const dist = ([x, y, z]: [number, number, number]) => Math.hypot(x, y, z);

describe('orbitalPosition (epoch branch)', () => {
  it('keeps the radius between perihelion and aphelion for any eccentricity', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1, max: 600, noNaN: true }),
        fc.double({ min: 0, max: 0.99, noNaN: true }),
        fc.double({ min: 0, max: 180, noNaN: true }),
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.integer({ min: 0, max: 2e11 }),
        (a, e, inc, node, w, m0, dtMs) => {
          const p = orbitalPosition('Real', 0, orbit(a, e, inc, node, w, m0, 3.15e9), false, undefined, EPOCH + dtMs);
          const r = dist(p);
          expect(r).toBeGreaterThanOrEqual(a * (1 - e) - 1e-6 * a);
          expect(r).toBeLessThanOrEqual(a * (1 + e) + 1e-6 * a);
        },
      ),
    );
  });

  it('is periodic: one period later the body is back where it started', () => {
    const periodS = 3.15576e9; // ~100 yr
    const o = orbit(40, 0.85, 20, 80, 120, 30, periodS);
    const t0 = EPOCH + 1e11;
    const a = orbitalPosition('Real', 0, o, false, undefined, t0);
    const b = orbitalPosition('Real', 0, o, false, undefined, t0 + periodS * 1000);
    for (let k = 0; k < 3; k++) expect(b[k]).toBeCloseTo(a[k], 5);
  });

  it('a body at mean anomaly 0 sits at perihelion', () => {
    const e = 0.9;
    const p = orbitalPosition('Real', 0, orbit(100, e, 0, 0, 0, 0, 3e9), false, undefined, EPOCH);
    expect(dist(p)).toBeCloseTo(100 * (1 - e), 6);
  });

  it('stays in the orbital plane (zero inclination keeps scene y at 0)', () => {
    const p = orbitalPosition('Real', 0, orbit(30, 0.3, 0, 40, 50, 60, 1e9), false, undefined, EPOCH + 5e10);
    expect(p[1]).toBeCloseTo(0, 9);
  });
});
