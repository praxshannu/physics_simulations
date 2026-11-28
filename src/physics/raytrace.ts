/**
 * Ray tracing against plane and spherical mirrors.
 *
 * Two reflection models are provided for spherical mirrors:
 *  - IDEAL (paraxial) – the mirror forms a perfect image exactly where the mirror formula says.
 *    Rays strike the real curved surface, then leave towards (real image) or away from
 *    (virtual image) the image point predicted by 1/v + 1/u = 1/f. Parallel bundles go through
 *    the matching point of the focal plane. This is the model every textbook ray diagram uses.
 *  - EXACT – the true law of reflection about the sphere's normal (which always passes through C).
 *    Rays far from the axis then miss F slightly (spherical aberration).
 */
import {
  Vec2,
  add,
  clipSegment,
  dist,
  norm,
  reflect,
  scale,
  sub,
  v2,
  len,
} from './vec';
import { imageDistance, magnification, surfaceNormal, surfaceX } from './mirror';

export type SegKind = 'incident' | 'reflected' | 'virtual' | 'blocked' | 'normal' | 'guide';

export interface RaySeg {
  a: Vec2;
  b: Vec2;
  kind: SegKind;
  /** animation phase: 0 = travelling to the mirror, 1 = leaving the mirror, 2 = construction lines */
  phase: 0 | 1 | 2;
}

export interface TracedRay {
  id: string;
  label?: string;
  rule?: 1 | 2 | 3 | 4;
  segs: RaySeg[];
  hit?: Vec2;
  /** The ray struck the imaginary extension of the mirror beyond its real edge */
  outsideMirror?: boolean;
}

export interface Bounds {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export const BENCH_BOUNDS: Bounds = { xmin: -112, xmax: 72, ymin: -46, ymax: 46 };

/** Intersect a ray with the spherical surface (or plane x = 0 when R is infinite). */
export function hitMirror(origin: Vec2, dir: Vec2, R: number): { p: Vec2; t: number } | null {
  if (!Number.isFinite(R)) {
    if (Math.abs(dir.x) < 1e-12) return null;
    const t = -origin.x / dir.x;
    if (t <= 1e-9) return null;
    return { p: add(origin, scale(dir, t)), t };
  }
  const c = v2(R, 0);
  const oc = sub(origin, c);
  const b = oc.x * dir.x + oc.y * dir.y;
  const cc = oc.x * oc.x + oc.y * oc.y - R * R;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const roots = [-b - sq, -b + sq].filter((t) => t > 1e-9);
  for (const t of roots) {
    const p = add(origin, scale(dir, t));
    // keep the cap that contains the pole (the side of the sphere facing the object)
    if (Math.sign(p.x - R) === -Math.sign(R)) return { p, t };
  }
  return null;
}

/** Image of a point source formed by the ideal mirror (Cartesian convention). */
export function imageOfPoint(src: Vec2, f: number): Vec2 | null {
  const v = imageDistance(src.x, f);
  if (!Number.isFinite(v)) return null;
  return v2(v, magnification(src.x, v) * src.y);
}

/**
 * Direction of the reflected ray for the ideal (paraxial) mirror.
 * @param source finite object point this ray came from (null for a parallel bundle)
 */
export function idealReflect(hit: Vec2, dir: Vec2, f: number, source: Vec2 | null): Vec2 {
  if (!Number.isFinite(f)) return v2(-dir.x, dir.y); // plane mirror at x = 0
  if (source) {
    const I = imageOfPoint(source, f);
    if (I) {
      let d = norm(sub(I, hit));
      if (I.x > 0) d = scale(d, -1); // virtual image: ray appears to come FROM I
      if (d.x < 0) return d;
    } else {
      // object in the focal plane: emergent rays are parallel to the line from the object through C
      let d = norm(sub(v2(2 * f, 0), source));
      if (d.x > 0) d = scale(d, -1);
      return d;
    }
  }
  // parallel bundle: all rays pass through (or diverge from) one point Q of the focal plane
  const Q = v2(f, (-f * dir.y) / dir.x);
  let d = norm(f < 0 ? sub(Q, hit) : sub(hit, Q));
  if (d.x > 0) d = scale(d, -1);
  return d;
}

/** True law of reflection at the spherical surface. */
export function exactReflect(hit: Vec2, dir: Vec2, R: number): Vec2 {
  const n = surfaceNormal(hit.y, R);
  return norm(reflect(dir, n));
}

export interface TraceOptions {
  id: string;
  origin: Vec2;
  dir: Vec2;
  f: number;
  aperture: number;
  source?: Vec2 | null;
  exact?: boolean;
  bounds?: Bounds;
  /** how far beyond a real image to keep drawing the reflected ray (cm) */
  extendPast?: number;
  label?: string;
  rule?: 1 | 2 | 3 | 4;
  /** draw the virtual (backward) extension for diverging reflected rays */
  virtual?: boolean;
}

export function traceMirrorRay(o: TraceOptions): TracedRay | null {
  const bounds = o.bounds ?? BENCH_BOUNDS;
  const R = Number.isFinite(o.f) ? 2 * o.f : Infinity;
  const dir = norm(o.dir);
  const h = hitMirror(o.origin, dir, R);
  if (!h) return null;
  const hit = h.p;
  const segs: RaySeg[] = [];
  const inc = clipSegment(o.origin, hit, bounds);
  if (inc) segs.push({ a: inc[0], b: inc[1], kind: 'incident', phase: 0 });

  const out = o.exact && Number.isFinite(R) ? exactReflect(hit, dir, R) : idealReflect(hit, dir, o.f, o.source ?? null);
  const I = o.source && Number.isFinite(o.f) ? imageOfPoint(o.source, o.f) : o.source ? v2(-o.source.x, o.source.y) : null;
  const realImage = I && I.x < 0;
  const far = 400;
  let L = far;
  if (realImage && !o.exact) L = dist(hit, I!) + (o.extendPast ?? 22);
  if (!o.source && Number.isFinite(o.f) && o.f < 0) {
    // parallel bundle on a concave mirror: stop a little after the focal plane
    const Q = v2(o.f, (-o.f * dir.y) / dir.x);
    L = dist(hit, Q) + (o.extendPast ?? Math.max(18, Math.abs(o.f) * 0.9));
  }
  const refl = clipSegment(hit, add(hit, scale(out, L)), bounds);
  if (refl) segs.push({ a: refl[0], b: refl[1], kind: 'reflected', phase: 1 });

  // virtual (backward) extensions for rays that diverge after reflection
  if (o.virtual !== false) {
    let vEnd: Vec2 | null = null;
    if (I && I.x >= 0 && !o.exact) vEnd = I;
    else if (!o.source && Number.isFinite(o.f) && o.f > 0 && !o.exact) {
      vEnd = v2(o.f, (-o.f * dir.y) / dir.x); // appears to come from the focal plane point
    } else if (o.exact && Number.isFinite(o.f) && o.f > 0) {
      vEnd = add(hit, scale(out, -1.6 * o.f));
    }
    if (vEnd) {
      // continue a little beyond the virtual image so the meeting point is visible
      const back = norm(sub(vEnd, hit));
      const end = add(vEnd, scale(back, 5));
      const vs = clipSegment(hit, end, bounds);
      if (vs) segs.push({ a: vs[0], b: vs[1], kind: 'virtual', phase: 2 });
    }
  }
  return {
    id: o.id,
    label: o.label,
    rule: o.rule,
    segs,
    hit,
    outsideMirror: Math.abs(hit.y) > o.aperture + 1e-6,
  };
}

export const RULE_TEXT = {
  concave: {
    1: 'Parallel to the axis → reflects through F',
    2: 'Through F → reflects parallel to the axis',
    3: 'Through C → reflects back along itself',
    4: 'Hits P → reflects at an equal angle',
  },
  convex: {
    1: 'Parallel to the axis → appears to come from F',
    2: 'Aimed at F → reflects parallel to the axis',
    3: 'Aimed at C → reflects back along itself',
    4: 'Hits P → reflects at an equal angle',
  },
  plane: {
    1: 'Hits the mirror normally → reflects straight back',
    2: 'Aimed at the mirror → reflects at an equal angle',
    3: 'Aimed at the mirror → reflects at an equal angle',
    4: 'Hits P → reflects at an equal angle',
  },
} as const;

/**
 * The four textbook "principal rays" from the tip of an object at O = (u, h).
 * Returns only rays that are geometrically defined (e.g. no ray through F when the object is at F).
 */
export function principalRays(
  O: Vec2,
  f: number,
  aperture: number,
  which: (1 | 2 | 3 | 4)[] = [1, 2, 3, 4],
  bounds: Bounds = BENCH_BOUNDS,
): TracedRay[] {
  const kind = !Number.isFinite(f) ? 'plane' : f < 0 ? 'concave' : 'convex';
  const rays: TracedRay[] = [];
  const add1 = (rule: 1 | 2 | 3 | 4, dir: Vec2 | null) => {
    if (!dir || len(dir) < 1e-9) return;
    const r = traceMirrorRay({
      id: `rule${rule}`,
      origin: O,
      dir,
      f,
      aperture,
      source: O,
      bounds,
      rule,
      label: RULE_TEXT[kind][rule],
    });
    if (r) rays.push(r);
  };
  for (const rule of which) {
    if (rule === 1) add1(1, v2(1, 0));
    if (rule === 4) add1(4, norm(sub(v2(0, 0), O)));
    if (!Number.isFinite(f)) continue;
    if (rule === 2) {
      const F = v2(f, 0);
      if (Math.abs(O.x - f) < 1e-3) continue; // object at F – the ray "through F" is undefined
      let d = sub(F, O);
      if (d.x <= 0) d = sub(O, F);
      if (Math.abs(d.x) < 1e-6) continue;
      add1(2, norm(d));
    }
    if (rule === 3) {
      const C = v2(2 * f, 0);
      if (Math.abs(O.x - 2 * f) < 1e-3) continue; // object at C – direction undefined
      let d = sub(C, O);
      if (d.x <= 0) d = sub(O, C);
      if (Math.abs(d.x) < 1e-6) continue;
      add1(3, norm(d));
    }
  }
  return rays;
}

/** A fan of n rays from point O spread evenly over the mirror's aperture. */
export function fanRays(
  O: Vec2,
  f: number,
  aperture: number,
  n: number,
  bounds: Bounds = BENCH_BOUNDS,
): TracedRay[] {
  const R = Number.isFinite(f) ? 2 * f : Infinity;
  const rays: TracedRay[] = [];
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? 0 : -aperture * 0.92 + (1.84 * aperture * i) / (n - 1);
    const target = v2(surfaceX(y, R), y);
    const r = traceMirrorRay({
      id: `fan${i}`,
      origin: O,
      dir: norm(sub(target, O)),
      f,
      aperture,
      source: O,
      bounds,
    });
    if (r) rays.push(r);
  }
  return rays;
}

/**
 * A bundle of n parallel rays arriving at angle `angleRad` to the axis
 * (positive = travelling slightly upwards), spread over the aperture.
 */
export function parallelBundle(
  f: number,
  aperture: number,
  n: number,
  angleRad: number,
  opts: { exact?: boolean; bounds?: Bounds; startX?: number; spread?: number } = {},
): TracedRay[] {
  const bounds = opts.bounds ?? BENCH_BOUNDS;
  const startX = opts.startX ?? bounds.xmin + 2;
  const spread = opts.spread ?? 0.9;
  const dir = v2(Math.cos(angleRad), Math.sin(angleRad));
  const rays: TracedRay[] = [];
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? 0 : -aperture * spread + (2 * aperture * spread * i) / (n - 1);
    // start on the line x = startX such that the ray would cross the pole plane at height y
    const origin = v2(startX, y - Math.tan(angleRad) * (0 - startX));
    const r = traceMirrorRay({
      id: `par${i}`,
      origin,
      dir,
      f,
      aperture,
      source: null,
      exact: opts.exact,
      bounds,
    });
    if (r) rays.push(r);
  }
  return rays;
}

/** Where a reflected ray crosses the principal axis (used to show spherical aberration). */
export function axisCrossing(ray: TracedRay): number | null {
  const s = ray.segs.find((g) => g.kind === 'reflected');
  if (!s) return null;
  const dy = s.b.y - s.a.y;
  if (Math.abs(dy) < 1e-9) return null;
  const t = -s.a.y / dy;
  return s.a.x + t * (s.b.x - s.a.x);
}
