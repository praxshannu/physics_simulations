/**
 * Spherical & plane mirror optics using the NEW CARTESIAN SIGN CONVENTION.
 *
 *  - The pole P is the origin. The principal axis is the x-axis.
 *  - Incident light travels from left to right (+x). Objects sit on the left, so u < 0.
 *  - Distances measured against the incident light (to the left of P) are negative.
 *  - Heights above the axis are positive.
 *  - Concave mirror: F and C are in front of the mirror → f < 0, R < 0.
 *  - Convex mirror:  F and C are behind the mirror    → f > 0, R > 0.
 *
 * Mirror formula:   1/v + 1/u = 1/f        Magnification: m = h_i / h_o = −v / u
 * Relation:         R = 2f
 */
export type MirrorKind = 'concave' | 'convex' | 'plane';

export const EPS = 1e-9;

/** Convert a positive focal length magnitude into the signed Cartesian value. */
export function signedFocal(kind: MirrorKind, focalMagnitude: number): number {
  if (kind === 'plane') return Infinity;
  const f = Math.abs(focalMagnitude);
  return kind === 'concave' ? -f : f;
}

export const radiusFromFocal = (f: number) => 2 * f;
export const focalFromRadius = (R: number) => R / 2;

/**
 * Mirror formula solved for v.  1/v = 1/f − 1/u
 * Handles object at infinity (u = −∞ → v = f), plane mirror (f = ∞ → v = −u)
 * and object at F (v → ∞).
 */
export function imageDistance(u: number, f: number): number {
  if (!Number.isFinite(f)) return -u; // plane mirror
  if (!Number.isFinite(u)) return f; // parallel rays focus at F
  const inv = 1 / f - 1 / u;
  if (Math.abs(inv) < 1e-9) return Infinity; // object at F: image at infinity
  return 1 / inv;
}

export function magnification(u: number, v: number): number {
  if (!Number.isFinite(u)) return 0; // point-sized image of a distant object
  if (!Number.isFinite(v)) return Infinity;
  return -v / u;
}

export type ImageNature = 'real' | 'virtual' | 'none';

export interface ImageSolution {
  u: number;
  v: number;
  f: number;
  R: number;
  m: number;
  ho: number;
  hi: number;
  nature: ImageNature;
  atInfinity: boolean;
  orientation: 'inverted' | 'erect' | 'n/a';
  size: 'magnified' | 'diminished' | 'same size' | 'point-sized' | 'highly magnified' | 'n/a';
  /** Short human summary e.g. "Real, inverted, diminished" */
  summary: string;
}

export function solveImage(u: number, ho: number, f: number): ImageSolution {
  const v = imageDistance(u, f);
  const m = magnification(u, v);
  const atInfinity = !Number.isFinite(v);
  const R = Number.isFinite(f) ? 2 * f : Infinity;
  let nature: ImageNature = 'none';
  if (!atInfinity) nature = v < 0 ? 'real' : 'virtual';
  const hi = Number.isFinite(m) ? m * ho : Infinity;
  let orientation: ImageSolution['orientation'] = 'n/a';
  let size: ImageSolution['size'] = 'n/a';
  if (!atInfinity) {
    orientation = m < 0 ? 'inverted' : 'erect';
    const am = Math.abs(m);
    if (!Number.isFinite(u)) size = 'point-sized';
    else if (Math.abs(am - 1) < 0.02) size = 'same size';
    else if (am > 5) size = 'highly magnified';
    else size = am > 1 ? 'magnified' : 'diminished';
  } else {
    size = 'highly magnified';
  }
  const summary = atInfinity
    ? 'Image at infinity (highly magnified, real & inverted)'
    : `${cap(nature)}, ${orientation}, ${size}`;
  return { u, v, f, R, m, ho, hi, nature, atInfinity, orientation, size, summary };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** x-coordinate of the mirror surface at height y. R is signed (R = 2f). */
export function surfaceX(y: number, R: number): number {
  if (!Number.isFinite(R)) return 0;
  const r2 = R * R - y * y;
  if (r2 <= 0) return R; // beyond the hemisphere – clamp
  return R - Math.sign(R) * Math.sqrt(r2);
}

/** Outward-facing (towards the object side) unit normal at height y of the mirror. */
export function surfaceNormal(y: number, R: number): { x: number; y: number } {
  if (!Number.isFinite(R)) return { x: -1, y: 0 };
  const x = surfaceX(y, R);
  // normal passes through C = (R, 0); point it towards the incoming light (−x side)
  let nx = x - R;
  let ny = y;
  const l = Math.hypot(nx, ny);
  nx /= l;
  ny /= l;
  if (nx > 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: nx, y: ny };
}

export type ConcaveCase = 'infinity' | 'beyondC' | 'atC' | 'betweenCF' | 'atF' | 'betweenFP';

export const CONCAVE_CASE_LABEL: Record<ConcaveCase, string> = {
  infinity: 'At infinity',
  beyondC: 'Beyond C',
  atC: 'At C',
  betweenCF: 'Between C and F',
  atF: 'At F',
  betweenFP: 'Between F and P',
};

/** Classify where a real object sits relative to a concave mirror (f < 0). */
export function classifyConcave(u: number, f: number, objectAtInfinity = false): ConcaveCase {
  const F = Math.abs(f);
  const d = Math.abs(u);
  const tol = Math.max(0.35, F * 0.025);
  if (objectAtInfinity || !Number.isFinite(u)) return 'infinity';
  if (Math.abs(d - 2 * F) <= tol) return 'atC';
  if (Math.abs(d - F) <= tol) return 'atF';
  if (d > 2 * F) return 'beyondC';
  if (d > F) return 'betweenCF';
  return 'betweenFP';
}

/** Textbook expectation table for a concave mirror (used by tests & UI tables). */
export const CONCAVE_TABLE: Record<
  ConcaveCase,
  { image: string; size: string; nature: string }
> = {
  infinity: { image: 'At F', size: 'Highly diminished, point-sized', nature: 'Real and inverted' },
  beyondC: { image: 'Between F and C', size: 'Diminished', nature: 'Real and inverted' },
  atC: { image: 'At C', size: 'Same size', nature: 'Real and inverted' },
  betweenCF: { image: 'Beyond C', size: 'Enlarged', nature: 'Real and inverted' },
  atF: { image: 'At infinity', size: 'Highly enlarged', nature: 'Real and inverted' },
  betweenFP: { image: 'Behind the mirror', size: 'Enlarged', nature: 'Virtual and erect' },
};

/**
 * Blur-circle diameter on a screen at x = xs for a point imaged at v, when the mirror
 * aperture has half-height a. Geometric optics: the cone of reflected rays has its apex at v.
 */
export function blurDiameter(xs: number, v: number, a: number): number {
  if (!Number.isFinite(v)) return 2 * a; // parallel bundle
  if (Math.abs(v) < EPS) return Infinity;
  return (2 * a * Math.abs(xs - v)) / Math.abs(v);
}

/**
 * Where the image of a point lands on a screen at xs, following the chief ray through the pole.
 * Returns the height on the screen for an image point of height hi at v.
 */
export function chiefRayHeightOnScreen(xs: number, v: number, hi: number): number {
  if (!Number.isFinite(v)) return 0;
  return (hi * xs) / v;
}

export const fmt = (n: number, digits = 1): string => {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '−∞';
  const r = Number(n.toFixed(digits));
  const s = Math.abs(r).toFixed(digits).replace(/\.0+$/, '');
  return (r < 0 ? '−' : '') + s;
};
export const fmtSigned = (n: number, digits = 1): string => {
  if (!Number.isFinite(n)) return n > 0 ? '+∞' : '−∞';
  return (n >= 0 ? '+' : '') + fmt(n, digits);
};
