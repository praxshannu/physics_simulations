/**
 * Minimal 2D / 3D vector maths used by the physics engine.
 * Plain objects (no Three.js) so the physics is testable and renderer-independent.
 */
export interface Vec2 {
  x: number;
  y: number;
}

export const v2 = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const len = (a: Vec2): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const norm = (a: Vec2): Vec2 => {
  const l = len(a);
  return l < 1e-12 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
};
export const perp = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x });
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
export const rotate = (a: Vec2, rad: number): Vec2 => {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
};
export const fromAngle = (rad: number): Vec2 => ({ x: Math.cos(rad), y: Math.sin(rad) });
export const deg = (rad: number) => (rad * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;

/** Law of reflection: r = d − 2(d·n)n  (n must be unit length). */
export const reflect = (d: Vec2, n: Vec2): Vec2 => sub(d, scale(n, 2 * dot(d, n)));

/**
 * Intersect the ray p + t·d (t > eps) with the infinite line q + s·e.
 * Returns t and s, or null when parallel.
 */
export function rayLine(p: Vec2, d: Vec2, q: Vec2, e: Vec2): { t: number; s: number } | null {
  const den = cross(d, e);
  if (Math.abs(den) < 1e-12) return null;
  const w = sub(q, p);
  return { t: cross(w, e) / den, s: cross(w, d) / den };
}

/** Intersection of two infinite lines (point + direction). */
export function lineLine(p: Vec2, d: Vec2, q: Vec2, e: Vec2): Vec2 | null {
  const r = rayLine(p, d, q, e);
  return r ? add(p, scale(d, r.t)) : null;
}

/** Clip the segment a→b to an axis-aligned box. Liang–Barsky. */
export function clipSegment(
  a: Vec2,
  b: Vec2,
  box: { xmin: number; xmax: number; ymin: number; ymax: number },
): [Vec2, Vec2] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const p = [-dx, dx, -dy, dy];
  const q = [a.x - box.xmin, box.xmax - a.x, a.y - box.ymin, box.ymax - a.y];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-12) {
      if (q[i] < 0) return null;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
    }
  }
  if (t0 > t1) return null;
  return [lerp(a, b, t0), lerp(a, b, t1)];
}

/* ---------------- 3D ---------------- */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const dot3 = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const sub3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const add3 = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const scale3 = (a: Vec3, s: number): Vec3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const len3 = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
export const norm3 = (a: Vec3): Vec3 => {
  const l = len3(a);
  return l < 1e-12 ? { x: 0, y: 0, z: 0 } : scale3(a, 1 / l);
};
export const reflect3 = (d: Vec3, n: Vec3): Vec3 => sub3(d, scale3(n, 2 * dot3(d, n)));
export const angleBetween3 = (a: Vec3, b: Vec3) =>
  Math.acos(Math.max(-1, Math.min(1, dot3(norm3(a), norm3(b)))));
