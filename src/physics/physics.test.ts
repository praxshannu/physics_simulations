import { describe, expect, it } from 'vitest';
import {
  CONCAVE_TABLE,
  blurDiameter,
  classifyConcave,
  imageDistance,
  signedFocal,
  solveImage,
  surfaceX,
} from './mirror';
import { axisCrossing, fanRays, hitMirror, parallelBundle, principalRays, traceMirrorRay } from './raytrace';
import { buildBench, buildFocus, buildLaws3D, buildLight, buildNormals, buildPlaneMirror, buildReflection } from './models';
import { dist, lineLine, norm, sub, v2 } from './vec';

const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol);

/** intersection of two reflected (or extended) rays */
function meet(r1: ReturnType<typeof traceMirrorRay>, r2: ReturnType<typeof traceMirrorRay>) {
  const s1 = r1!.segs.find((s) => s.kind === 'reflected')!;
  const s2 = r2!.segs.find((s) => s.kind === 'reflected')!;
  return lineLine(s1.a, sub(s1.b, s1.a), s2.a, sub(s2.b, s2.a))!;
}

describe('sign convention & mirror formula', () => {
  it('concave focal length is negative, convex positive', () => {
    expect(signedFocal('concave', 15)).toBe(-15);
    expect(signedFocal('convex', 15)).toBe(15);
    expect(signedFocal('plane', 15)).toBe(Infinity);
  });

  it('satisfies 1/v + 1/u = 1/f for many cases', () => {
    for (const f of [-10, -15, -20, 12, 25]) {
      for (const u of [-5, -12, -18, -30, -45, -80]) {
        const v = imageDistance(u, f);
        if (Number.isFinite(v)) close(1 / v + 1 / u, 1 / f, 1e-9);
      }
    }
  });

  it('reproduces the six textbook concave cases', () => {
    const f = -15;
    const cases: [number | null, keyof typeof CONCAVE_TABLE][] = [
      [null, 'infinity'],
      [-50, 'beyondC'],
      [-30, 'atC'],
      [-22, 'betweenCF'],
      [-15, 'atF'],
      [-8, 'betweenFP'],
    ];
    for (const [u, c] of cases) {
      expect(classifyConcave(u ?? -Infinity, f, u === null)).toBe(c);
    }
    // beyond C: real, inverted, diminished, between F and C
    let s = solveImage(-50, 4, f);
    expect(s.nature).toBe('real');
    expect(s.orientation).toBe('inverted');
    expect(Math.abs(s.m)).toBeLessThan(1);
    expect(s.v).toBeLessThan(-15);
    expect(s.v).toBeGreaterThan(-30);
    // at C: same size, at C
    s = solveImage(-30, 4, f);
    close(s.v, -30);
    close(s.m, -1);
    expect(s.size).toBe('same size');
    // between C and F: magnified real image beyond C
    s = solveImage(-22, 4, f);
    expect(s.v).toBeLessThan(-30);
    expect(s.m).toBeLessThan(-1);
    // at F: image at infinity
    s = solveImage(-15, 4, f);
    expect(s.atInfinity).toBe(true);
    // between F and P: virtual, erect, magnified, behind the mirror
    s = solveImage(-8, 4, f);
    expect(s.nature).toBe('virtual');
    expect(s.orientation).toBe('erect');
    expect(s.m).toBeGreaterThan(1);
    expect(s.v).toBeGreaterThan(0);
  });

  it('convex mirror always gives a virtual, erect, diminished image between P and F', () => {
    const f = 15;
    for (const u of [-3, -10, -15, -30, -90]) {
      const s = solveImage(u, 4, f);
      expect(s.nature).toBe('virtual');
      expect(s.orientation).toBe('erect');
      expect(s.m).toBeGreaterThan(0);
      expect(s.m).toBeLessThan(1);
      expect(s.v).toBeGreaterThan(0);
      expect(s.v).toBeLessThan(f);
    }
  });

  it('plane mirror: v = −u, m = +1', () => {
    const s = solveImage(-20, 5, Infinity);
    close(s.v, 20);
    close(s.m, 1);
    expect(s.nature).toBe('virtual');
  });

  it('magnification m = h_i/h_o = −v/u', () => {
    const s = solveImage(-40, 3, -12);
    close(s.hi / s.ho, -s.v / s.u);
  });
});

describe('ray tracing agrees with the formula', () => {
  it('real image forms at the actual intersection of the reflected rays', () => {
    const f = -15;
    const O = v2(-40, 4);
    const rays = principalRays(O, f, 12);
    const sol = solveImage(-40, 4, f);
    for (let i = 0; i < rays.length; i++)
      for (let j = i + 1; j < rays.length; j++) {
        const p = meet(rays[i], rays[j]);
        expect(dist(p, v2(sol.v, sol.hi))).toBeLessThan(1e-6);
      }
  });

  it('fan rays all converge on the image point', () => {
    const f = -20;
    const O = v2(-55, 5);
    const sol = solveImage(-55, 5, f);
    const rays = fanRays(O, f, 10, 7);
    for (let i = 1; i < rays.length; i++) {
      const p = meet(rays[0], rays[i]);
      expect(dist(p, v2(sol.v, sol.hi))).toBeLessThan(1e-6);
    }
  });

  it('virtual image lies on the backward extensions (convex mirror)', () => {
    const f = 15;
    const O = v2(-30, 5);
    const sol = solveImage(-30, 5, f);
    const rays = principalRays(O, f, 12);
    for (const r of rays) {
      const virt = r.segs.find((s) => s.kind === 'virtual');
      expect(virt).toBeDefined();
      // the virtual extension heads from the hit point to the image
      const s = r.segs.find((s) => s.kind === 'reflected')!;
      const dir = norm(sub(s.b, s.a));
      const toImg = norm(sub(r.hit!, v2(sol.v, sol.hi)));
      close(dir.x, toImg.x, 1e-6);
      close(dir.y, toImg.y, 1e-6);
    }
  });

  it('the ray through C returns along itself', () => {
    const f = -15;
    const O = v2(-45, 4);
    const [r] = principalRays(O, f, 15, [3]);
    const inc = r.segs.find((s) => s.kind === 'incident')!;
    const ref = r.segs.find((s) => s.kind === 'reflected')!;
    const d1 = norm(sub(inc.b, inc.a));
    const d2 = norm(sub(ref.b, ref.a));
    close(d1.x, -d2.x, 1e-9);
    close(d1.y, -d2.y, 1e-9);
  });

  it('the ray at P reflects at an equal angle to the axis', () => {
    const f = -15;
    const O = v2(-45, 4);
    const [r] = principalRays(O, f, 15, [4]);
    const inc = r.segs.find((s) => s.kind === 'incident')!;
    const ref = r.segs.find((s) => s.kind === 'reflected')!;
    const d1 = norm(sub(inc.b, inc.a));
    const d2 = norm(sub(ref.b, ref.a));
    close(Math.atan2(d1.y, d1.x), Math.atan2(d2.y, -d2.x), 1e-9);
  });

  it('ideal parallel rays pass through F; exact sphere shows spherical aberration', () => {
    const ideal = parallelBundle(-15, 12, 7, 0);
    for (const r of ideal) {
      if (Math.abs(r.hit!.y) < 1e-6) continue;
      close(axisCrossing(r)!, -15, 1e-6);
    }
    const exact = parallelBundle(-15, 12, 7, 0, { exact: true });
    const xs = exact.filter((r) => Math.abs(r.hit!.y) > 1).map((r) => axisCrossing(r)!);
    // marginal rays cross closer to the mirror than F (|x| < 15)
    for (const x of xs) expect(Math.abs(x)).toBeLessThan(15);
    // near-axis rays are close to F
    const near = parallelBundle(-15, 0.5, 3, 0, { exact: true });
    close(axisCrossing(near[0])!, -15, 0.01);
  });

  it('oblique parallel rays meet in the focal plane', () => {
    const f = -15;
    const a = 0.08;
    const rays = parallelBundle(f, 10, 5, a);
    const p = meet(rays[0], rays[4]);
    close(p.x, f, 1e-6);
    close(p.y, -f * Math.tan(a), 1e-6);
  });

  it('rays hit the actual curved surface', () => {
    const R = -30;
    const h = hitMirror(v2(-50, 6), v2(1, 0), R)!;
    close(h.p.x, surfaceX(6, R), 1e-9);
  });
});

describe('scenario builders', () => {
  it('bench: image arrow equals the formula result', () => {
    const b = buildBench({ kind: 'concave', focal: 15, u: 45, ho: 4, rules: [1, 2, 3, 4], fan: 0, aperture: 12 });
    const img = b.model.arrows.find((a) => a.id === 'image')!;
    close(img.base.x, b.sol.v);
    close(img.tip.y, b.sol.hi);
    expect(b.convergence).toBe('converge');
  });

  it('R = 2f in the focus scenario', () => {
    const r = buildFocus({ kind: 'concave', focal: 12, count: 5, angleDeg: 0, exact: false, aperture: 10 });
    close(r.R, 2 * r.f);
  });

  it('normals all pass through C', () => {
    const { model, R } = buildNormals({ kind: 'concave', R: 30, count: 5, aperture: 12, showSphere: true });
    for (const g of model.guides) {
      const d = sub(g.b, g.a);
      // C lies on each guide line
      const t = (R - g.a.x) / d.x;
      close(g.a.y + t * d.y, 0, 1e-6);
    }
  });

  it('law of reflection: i = r for any mirror rotation', () => {
    for (const rot of [-20, 0, 15]) {
      for (const inc of [0, 20, 45, 70]) {
        if (Math.abs(inc - rot) >= 85) continue; // grazing incidence – ray skims the mirror
        const r = buildReflection({ incidence: inc, mirrorRot: rot, count: 1, fromRight: false, rough: false, spacing: 6 });
        close(r.measuredI, r.measuredR, 1e-6);
        close(r.measuredI, Math.abs(inc - rot), 1e-6);
      }
    }
  });

  it('3D reflection keeps incident ray, normal and reflected ray in one plane', () => {
    for (const e of [0, 15, 35]) {
      const r = buildLaws3D(40, e);
      close(r.i, r.r, 1e-9);
      close(r.coplanarity, 0, 1e-12);
    }
  });

  it('plane mirror: image as far behind as object in front', () => {
    for (const ang of [0, 12, -20]) {
      const r = buildPlaneMirror({ objDist: 25, lateral: 5, mirrorAngle: ang, eyeX: 35, eyeY: -15, rays: 3, mirrorHalf: 30 });
      close(r.objectDistance, r.imageDistance, 1e-9);
    }
  });

  it('shadow size follows similar triangles', () => {
    const r = buildLight({ rays: 9, spread: 40, obstacle: true, obstacleDist: 30, obstacleSize: 8, screenDist: 90 });
    close(r.shadowSize, 8 * 3, 1e-9);
  });

  it('blur vanishes only at the image position', () => {
    close(blurDiameter(-22.5, -22.5, 10), 0);
    expect(blurDiameter(-30, -22.5, 10)).toBeGreaterThan(1);
  });
});
