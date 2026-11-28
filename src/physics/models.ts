/**
 * Scenario builders. Each takes plain experiment parameters and returns an OpticalModel –
 * a renderer-independent description of everything that has to be drawn (mirror, rays,
 * points, arrows, angle marks, measurements). Both the 3D laboratory and the 2D diagram
 * render the SAME model, so they can never disagree.
 */
import {
  Vec2,
  add,
  angleBetween3,
  clipSegment,
  deg,
  dot,
  fromAngle,
  lineLine,
  norm,
  rad,
  rayLine,
  reflect,
  reflect3,
  rotate,
  scale,
  sub,
  v2,
  v3,
  Vec3,
  len,
} from './vec';
import {
  ConcaveCase,
  MirrorKind,
  classifyConcave,
  signedFocal,
  solveImage,
  surfaceX,
  ImageSolution,
} from './mirror';
import {
  BENCH_BOUNDS,
  Bounds,
  RaySeg,
  TracedRay,
  axisCrossing,
  fanRays,
  parallelBundle,
  principalRays,
  traceMirrorRay,
} from './raytrace';

export interface MarkPoint {
  id: string;
  label: string;
  p: Vec2;
  kind: 'focus' | 'center' | 'pole' | 'image' | 'object' | 'eye' | 'point' | 'source';
}
export interface ArrowMark {
  id: string;
  base: Vec2;
  tip: Vec2;
  kind: 'object' | 'real' | 'virtual';
  label: string;
}
export interface AngleMark {
  id: string;
  at: Vec2;
  /** start and end angle (radians, measured anticlockwise from +x in the model plane) */
  a1: number;
  a2: number;
  r: number;
  label: string;
  role: 'incident' | 'reflected';
}
export type ShapeDef =
  | { kind: 'sphericalMirror'; id: string; f: number; aperture: number; extendTo: number }
  | { kind: 'planeMirror'; id: string; a: Vec2; b: Vec2; normal: Vec2; rough?: boolean }
  | { kind: 'obstacle'; id: string; a: Vec2; b: Vec2 }
  | { kind: 'screen'; id: string; a: Vec2; b: Vec2; lit?: [number, number]; shadow?: [number, number] }
  | { kind: 'sphere'; id: string; c: Vec2; r: number }
  | { kind: 'focalPlane'; id: string; x: number; h: number }
  | { kind: 'source'; id: string; p: Vec2; dir: Vec2 };
export interface Measure {
  id: string;
  a: Vec2;
  b: Vec2;
  label: string;
  /** perpendicular offset of the dimension line in model units */
  offset: number;
}
export interface OpticalModel {
  plane: 'vertical' | 'table';
  bounds: Bounds;
  axis: boolean;
  rays: TracedRay[];
  points: MarkPoint[];
  arrows: ArrowMark[];
  angles: AngleMark[];
  shapes: ShapeDef[];
  measures: Measure[];
  /** dotted construction lines such as normals */
  guides: RaySeg[];
}

const emptyModel = (plane: OpticalModel['plane'], bounds: Bounds): OpticalModel => ({
  plane,
  bounds,
  axis: plane === 'vertical',
  rays: [],
  points: [],
  arrows: [],
  angles: [],
  shapes: [],
  measures: [],
  guides: [],
});

/* =================================================================================
 * 1. OPTICAL BENCH – object in front of a concave / convex / plane mirror
 * ================================================================================= */
export interface BenchParams {
  kind: MirrorKind;
  focal: number; // magnitude, cm
  u: number; // object distance magnitude, cm
  ho: number; // object height, cm
  atInfinity?: boolean;
  rules: (1 | 2 | 3 | 4)[];
  fan: number;
  aperture: number;
  showImage?: boolean;
  exact?: boolean;
}
export interface BenchResult {
  model: OpticalModel;
  sol: ImageSolution;
  f: number;
  concaveCase: ConcaveCase | null;
  convergence: 'converge' | 'diverge' | 'parallel';
}

export function buildBench(p: BenchParams): BenchResult {
  const f = signedFocal(p.kind, p.focal);
  const u = p.atInfinity ? -Infinity : -Math.abs(p.u);
  const model = emptyModel('vertical', BENCH_BOUNDS);
  const sol = solveImage(u, p.ho, f);
  let rays: TracedRay[] = [];

  if (p.atInfinity) {
    // distant object: its top sends a bundle of parallel rays inclined slightly downwards
    const tilt = rad(-3.2);
    rays = parallelBundle(f, p.aperture, Math.max(3, p.fan || 5), tilt, { spread: 0.85 });
    const Q = v2(f, -f * Math.tan(tilt));
    if (p.showImage !== false && Number.isFinite(f)) {
      model.arrows.push({
        id: 'image',
        base: v2(f, 0),
        tip: Q,
        kind: f < 0 ? 'real' : 'virtual',
        label: 'Image',
      });
    }
  } else {
    const O = v2(u, p.ho);
    rays = [
      ...principalRays(O, f, p.aperture, p.rules),
      ...(p.fan > 0 ? fanRays(O, f, p.aperture, p.fan) : []),
    ];
    model.arrows.push({ id: 'object', base: v2(u, 0), tip: O, kind: 'object', label: 'Object' });
    if (p.showImage !== false && !sol.atInfinity) {
      model.arrows.push({
        id: 'image',
        base: v2(sol.v, 0),
        tip: v2(sol.v, sol.hi),
        kind: sol.nature === 'real' ? 'real' : 'virtual',
        label: sol.nature === 'real' ? 'Real image' : 'Virtual image',
      });
    }
    model.measures.push({ id: 'u', a: v2(u, 0), b: v2(0, 0), label: `u = ${Math.round(u * 10) / 10} cm`, offset: -7 });
    if (!sol.atInfinity && Math.abs(sol.v) < 105 && p.showImage !== false)
      model.measures.push({
        id: 'v',
        a: v2(sol.v, 0),
        b: v2(0, 0),
        label: `v = ${Math.round(sol.v * 10) / 10} cm`,
        offset: sol.v < 0 ? -12 : -7,
      });
  }

  model.rays = rays;
  const extendTo = Math.max(p.aperture, ...rays.map((r) => (r.hit ? Math.abs(r.hit.y) : 0)));
  if (p.kind === 'plane') {
    model.shapes.push({
      kind: 'sphericalMirror',
      id: 'mirror',
      f: Infinity,
      aperture: p.aperture,
      extendTo,
    });
  } else {
    model.shapes.push({ kind: 'sphericalMirror', id: 'mirror', f, aperture: p.aperture, extendTo });
  }
  model.points.push({ id: 'P', label: 'P', p: v2(0, 0), kind: 'pole' });
  if (Number.isFinite(f)) {
    model.points.push({ id: 'F', label: 'F', p: v2(f, 0), kind: 'focus' });
    model.points.push({ id: 'C', label: 'C', p: v2(2 * f, 0), kind: 'center' });
  }
  const concaveCase = p.kind === 'concave' ? classifyConcave(u, f, p.atInfinity) : null;
  const convergence: BenchResult['convergence'] = sol.atInfinity
    ? 'parallel'
    : p.atInfinity
      ? f < 0
        ? 'converge'
        : 'diverge'
      : sol.nature === 'real'
        ? 'converge'
        : 'diverge';
  return { model, sol, f, concaveCase, convergence };
}

/* =================================================================================
 * 2. PARALLEL RAYS & PRINCIPAL FOCUS
 * ================================================================================= */
export interface FocusParams {
  kind: 'concave' | 'convex';
  focal: number;
  count: number;
  angleDeg: number;
  exact: boolean;
  aperture: number;
}
export interface FocusResult {
  model: OpticalModel;
  f: number;
  R: number;
  focusPoint: Vec2;
  /** axis crossings of each reflected ray (exact mode shows the spread = spherical aberration) */
  crossings: number[];
}
export function buildFocus(p: FocusParams): FocusResult {
  const f = signedFocal(p.kind, p.focal);
  const a = rad(p.angleDeg);
  const model = emptyModel('vertical', BENCH_BOUNDS);
  model.rays = parallelBundle(f, p.aperture, p.count, a, { exact: p.exact, spread: 0.92 });
  const focusPoint = v2(f, -f * Math.tan(a));
  model.shapes.push({ kind: 'sphericalMirror', id: 'mirror', f, aperture: p.aperture, extendTo: p.aperture });
  model.shapes.push({ kind: 'focalPlane', id: 'fp', x: f, h: p.aperture * 1.1 });
  model.points.push({ id: 'P', label: 'P', p: v2(0, 0), kind: 'pole' });
  model.points.push({ id: 'F', label: 'F', p: v2(f, 0), kind: 'focus' });
  model.points.push({ id: 'C', label: 'C', p: v2(2 * f, 0), kind: 'center' });
  if (Math.abs(p.angleDeg) > 0.05)
    model.points.push({ id: 'Q', label: 'Focus point', p: focusPoint, kind: 'image' });
  model.measures.push({ id: 'f', a: v2(f, 0), b: v2(0, 0), label: `f = ${Math.abs(f).toFixed(1)} cm`, offset: -8 });
  model.measures.push({ id: 'R', a: v2(2 * f, 0), b: v2(0, 0), label: `R = ${Math.abs(2 * f).toFixed(1)} cm`, offset: -15 });
  const crossings = model.rays
    .filter((r) => Math.abs(r.hit?.y ?? 0) > 0.3)
    .map(axisCrossing)
    .filter((x): x is number => x !== null && Number.isFinite(x));
  return { model, f, R: 2 * f, focusPoint, crossings };
}

/* =================================================================================
 * 3. CENTRE OF CURVATURE – every normal passes through C
 * ================================================================================= */
export interface NormalsParams {
  kind: 'concave' | 'convex';
  R: number;
  count: number;
  aperture: number;
  showSphere: boolean;
}
export function buildNormals(p: NormalsParams): { model: OpticalModel; f: number; R: number } {
  const R = p.kind === 'concave' ? -Math.abs(p.R) : Math.abs(p.R);
  const f = R / 2;
  const model = emptyModel('vertical', BENCH_BOUNDS);
  const C = v2(R, 0);
  for (let i = 0; i < p.count; i++) {
    const y = p.count === 1 ? 0 : -p.aperture * 0.9 + (1.8 * p.aperture * i) / (p.count - 1);
    const S = v2(surfaceX(y, R), y);
    const dirToC = norm(sub(C, S));
    // a ray travelling along the normal (through / towards C) hits the mirror and comes straight back
    const origin = p.kind === 'concave' ? add(C, scale(dirToC, 22)) : add(S, scale(dirToC, -Math.abs(R) * 0.9));
    const r = traceMirrorRay({
      id: `n${i}`,
      origin,
      dir: norm(sub(S, origin)),
      f,
      aperture: p.aperture,
      exact: true,
      virtual: false,
    });
    if (r) {
      // shorten the reflected ray so the overlap with the incident ray stays readable
      const refl = r.segs.find((s) => s.kind === 'reflected');
      if (refl) refl.b = add(refl.a, scale(norm(sub(refl.b, refl.a)), Math.min(len(sub(r.hit!, origin)), 60)));
      model.rays.push(r);
    }
    const g = clipSegment(S, add(C, scale(norm(sub(C, S)), p.kind === 'concave' ? 0 : 0)), BENCH_BOUNDS);
    if (g) model.guides.push({ a: g[0], b: g[1], kind: 'normal', phase: 2 });
  }
  if (p.showSphere) model.shapes.push({ kind: 'sphere', id: 'sphere', c: C, r: Math.abs(R) });
  model.shapes.push({ kind: 'sphericalMirror', id: 'mirror', f, aperture: p.aperture, extendTo: p.aperture });
  model.points.push({ id: 'P', label: 'P', p: v2(0, 0), kind: 'pole' });
  model.points.push({ id: 'F', label: 'F', p: v2(f, 0), kind: 'focus' });
  model.points.push({ id: 'C', label: 'C', p: C, kind: 'center' });
  model.measures.push({ id: 'R', a: C, b: v2(0, 0), label: `R = ${Math.abs(R).toFixed(1)} cm`, offset: -12 });
  return { model, f, R };
}

/* =================================================================================
 * 4. REFLECTION ON A TABLE-TOP (ray box + plane mirror) – exact law of reflection
 * ================================================================================= */
export interface ReflectionParams {
  incidence: number; // degrees, measured from the normal of the un-rotated mirror
  mirrorRot: number; // degrees
  count: number;
  fromRight: boolean;
  rough: boolean;
  spacing: number; // cm between parallel rays
}
export interface ReflectionResult {
  model: OpticalModel;
  measuredI: number;
  measuredR: number;
  deviation: number;
  normal: Vec2;
}
const MIRROR_HALF = 30;

/** deterministic pseudo-random for rough-surface facets */
const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function buildReflection(p: ReflectionParams): ReflectionResult {
  const bounds: Bounds = { xmin: -60, xmax: 60, ymin: -12, ymax: 62 };
  const model = emptyModel('table', bounds);
  const rot = rad(p.mirrorRot);
  const t = rotate(v2(1, 0), rot); // along the mirror
  const n = rotate(v2(0, 1), rot); // normal (reflecting side)
  const A = scale(t, -MIRROR_HALF);
  const B = scale(t, MIRROR_HALF);
  model.shapes.push({ kind: 'planeMirror', id: 'mirror', a: A, b: B, normal: n, rough: p.rough });
  const side = p.fromRight ? -1 : 1;
  const i0 = rad(Math.min(89.5, Math.max(0, p.incidence)));
  const d = norm(v2(side * Math.sin(i0), -Math.cos(i0))); // travelling down towards the mirror
  const across = v2(-d.y, d.x);
  let measuredI = 0;
  let measuredR = 0;
  for (let k = 0; k < p.count; k++) {
    const off = (k - (p.count - 1) / 2) * p.spacing;
    // aim each ray at a point along the mirror near the origin
    const aim = add(v2(0, 0), scale(across, off));
    const origin = add(aim, scale(d, -70));
    const hitR = rayLine(origin, d, A, sub(B, A));
    if (!hitR || hitR.t <= 0 || hitR.s < 0 || hitR.s > 1) {
      // the ray misses the mirror – it just carries on
      const seg = clipSegment(origin, add(origin, scale(d, 200)), bounds);
      if (seg) model.rays.push({ id: `r${k}`, segs: [{ a: seg[0], b: seg[1], kind: 'incident', phase: 0 }] });
      continue;
    }
    const H = add(origin, scale(d, hitR.t));
    let nl = n;
    if (p.rough) nl = rotate(n, rad((hash(k + 1) - 0.5) * 70));
    if (dot(d, nl) > 0) nl = scale(nl, -1);
    const out = norm(reflect(d, nl));
    const segs: RaySeg[] = [];
    const inc = clipSegment(origin, H, bounds);
    if (inc) segs.push({ a: inc[0], b: inc[1], kind: 'incident', phase: 0 });
    const ref = clipSegment(H, add(H, scale(out, 200)), bounds);
    if (ref) segs.push({ a: ref[0], b: ref[1], kind: 'reflected', phase: 1 });
    model.rays.push({ id: `r${k}`, segs, hit: H });
    const iAng = Math.acos(Math.min(1, dot(scale(d, -1), nl)));
    const rAng = Math.acos(Math.min(1, dot(out, nl)));
    const isCentre = k === Math.floor((p.count - 1) / 2);
    if (isCentre || p.rough) {
      const nEnd = add(H, scale(nl, 26));
      model.guides.push({ a: add(H, scale(nl, -4)), b: nEnd, kind: 'normal', phase: 2 });
    }
    if (isCentre) {
      measuredI = deg(iAng);
      measuredR = deg(rAng);
      const aN = Math.atan2(nl.y, nl.x);
      const aIn = Math.atan2(-d.y, -d.x);
      const aOut = Math.atan2(out.y, out.x);
      model.angles.push(arc('i', H, aN, aIn, 11, `i = ${deg(iAng).toFixed(1)}°`, 'incident'));
      model.angles.push(arc('r', H, aN, aOut, 14, `r = ${deg(rAng).toFixed(1)}°`, 'reflected'));
      model.points.push({ id: 'O', label: 'Point of incidence', p: H, kind: 'point' });
    }
  }
  const src = add(scale(d, -70), v2(0, 0));
  model.shapes.push({ kind: 'source', id: 'raybox', p: src, dir: d });
  return { model, measuredI, measuredR, deviation: 180 - 2 * measuredI, normal: n };
}

function arc(id: string, at: Vec2, a: number, b: number, r: number, label: string, role: AngleMark['role']): AngleMark {
  // choose the short way round
  let a1 = a;
  let a2 = b;
  let diff = a2 - a1;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  a2 = a1 + diff;
  if (a2 < a1) [a1, a2] = [a2, a1];
  return { id, at, a1, a2, r, label, role };
}

/* =================================================================================
 * 5. LAWS OF REFLECTION IN 3D – coplanarity check with a fully 3D ray
 * ================================================================================= */
export interface Laws3DResult {
  incidentDir: Vec3;
  reflectedDir: Vec3;
  normal: Vec3;
  i: number;
  r: number;
  /** |n · (d × r)| – zero when incident ray, normal and reflected ray share one plane */
  coplanarity: number;
}
/** Mirror stands vertically, its reflecting face looking along +z. */
export function buildLaws3D(incidenceDeg: number, elevationDeg: number, fromRight = false): Laws3DResult {
  const i = rad(incidenceDeg);
  const e = rad(elevationDeg);
  const s = fromRight ? -1 : 1;
  const d = v3(s * Math.sin(i) * Math.cos(e), -Math.sin(e), -Math.cos(i) * Math.cos(e));
  const n = v3(0, 0, 1);
  const r = reflect3(d, n);
  const neg = v3(-d.x, -d.y, -d.z);
  const cx = d.y * r.z - d.z * r.y;
  const cy = d.z * r.x - d.x * r.z;
  const cz = d.x * r.y - d.y * r.x;
  // incident, normal and reflected are coplanar  ⇔  n · (d × r) = 0
  const coplanarity = Math.abs(n.x * cx + n.y * cy + n.z * cz);
  return {
    incidentDir: d,
    reflectedDir: r,
    normal: n,
    i: deg(angleBetween3(neg, n)),
    r: deg(angleBetween3(r, n)),
    coplanarity,
  };
}

/* =================================================================================
 * 6. PLANE MIRROR (top view of a table) – image behind the mirror
 * ================================================================================= */
export interface PlaneMirrorParams {
  objDist: number;
  lateral: number;
  mirrorAngle: number; // degrees, rotation of mirror about the vertical axis
  eyeX: number; // eye distance in front of mirror
  eyeY: number; // eye lateral position
  rays: number;
  mirrorHalf: number;
}
export interface PlaneMirrorResult {
  model: OpticalModel;
  object: Vec2;
  image: Vec2;
  eye: Vec2;
  objectDistance: number;
  imageDistance: number;
  eyeSeesImage: boolean;
}
export function buildPlaneMirror(p: PlaneMirrorParams): PlaneMirrorResult {
  const bounds: Bounds = { xmin: -75, xmax: 75, ymin: -45, ymax: 45 };
  const model = emptyModel('table', bounds);
  model.axis = false;
  const rot = rad(p.mirrorAngle);
  const t = rotate(v2(0, 1), rot); // mirror runs "across" the table (along y)
  const n = rotate(v2(-1, 0), rot); // reflecting face looks towards −x (object side)
  const A = scale(t, -p.mirrorHalf);
  const B = scale(t, p.mirrorHalf);
  model.shapes.push({ kind: 'planeMirror', id: 'mirror', a: A, b: B, normal: n });
  const O = v2(-p.objDist, p.lateral);
  // image = reflection of the object point in the mirror line (through the origin)
  const dO = dot(O, n);
  const I = sub(O, scale(n, 2 * dO));
  const E = v2(-p.eyeX, p.eyeY);
  model.points.push({ id: 'O', label: 'Object', p: O, kind: 'object' });
  model.points.push({ id: 'I', label: 'Virtual image', p: I, kind: 'image' });
  model.points.push({ id: 'E', label: 'Eye', p: E, kind: 'eye' });

  const traceFrom = (id: string, target: Vec2, highlight = false) => {
    const dir = norm(sub(target, O));
    const hitR = rayLine(O, dir, A, sub(B, A));
    if (!hitR || hitR.t <= 0 || hitR.s < -1e-6 || hitR.s > 1 + 1e-6) return null;
    const H = add(O, scale(dir, hitR.t));
    const out = norm(reflect(dir, n));
    const len2 = highlight ? Math.hypot(E.x - H.x, E.y - H.y) : 70;
    const segs: RaySeg[] = [];
    segs.push({ a: O, b: H, kind: 'incident', phase: 0 });
    const r = clipSegment(H, add(H, scale(out, len2)), bounds);
    if (r) segs.push({ a: r[0], b: r[1], kind: 'reflected', phase: 1 });
    segs.push({ a: H, b: I, kind: 'virtual', phase: 2 });
    return { id, segs, hit: H, label: highlight ? 'Ray reaching the eye' : undefined } as TracedRay;
  };
  for (let k = 0; k < p.rays; k++) {
    const s = p.rays === 1 ? 0.5 : 0.08 + (0.84 * k) / (p.rays - 1);
    const target = add(A, scale(sub(B, A), s));
    const r = traceFrom(`m${k}`, target);
    if (r) model.rays.push(r);
  }
  // the ray that actually enters the eye: aim at where the line I→E crosses the mirror
  const cross = lineLine(I, sub(E, I), A, sub(B, A));
  let eyeSeesImage = false;
  if (cross && dot(sub(E, cross), n) > 0) {
    const sParam = dot(sub(cross, A), sub(B, A)) / dot(sub(B, A), sub(B, A));
    if (sParam >= 0 && sParam <= 1 && dot(sub(O, cross), n) > 0) {
      const r = traceFrom('eye', cross, true);
      if (r) {
        model.rays.push(r);
        eyeSeesImage = true;
      }
    }
  }
  // perpendicular distances
  const foot = sub(O, scale(n, dO));
  model.measures.push({ id: 'do', a: O, b: foot, label: `${Math.abs(dO).toFixed(1)} cm`, offset: 4 });
  model.measures.push({ id: 'di', a: foot, b: I, label: `${Math.abs(dO).toFixed(1)} cm`, offset: 4 });
  model.guides.push({ a: O, b: I, kind: 'guide', phase: 2 });
  return {
    model,
    object: O,
    image: I,
    eye: E,
    objectDistance: Math.abs(dO),
    imageDistance: Math.abs(dot(I, n)),
    eyeSeesImage,
  };
}

/* =================================================================================
 * 7. LIGHT TRAVELS IN STRAIGHT LINES – source, obstacle, screen, shadow
 * ================================================================================= */
export interface LightParams {
  rays: number;
  spread: number; // full cone angle, degrees
  obstacle: boolean;
  obstacleDist: number;
  obstacleSize: number;
  screenDist: number;
}
export interface LightResult {
  model: OpticalModel;
  shadow: [number, number] | null;
  lit: [number, number];
  shadowSize: number;
}
export function buildLight(p: LightParams): LightResult {
  const bounds: Bounds = { xmin: -8, xmax: 130, ymin: -46, ymax: 46 };
  const model = emptyModel('vertical', bounds);
  model.axis = false;
  const S = v2(0, 0);
  const half = rad(p.spread / 2);
  const screenH = 42;
  const oA = v2(p.obstacleDist, -p.obstacleSize / 2);
  const oB = v2(p.obstacleDist, p.obstacleSize / 2);
  for (let k = 0; k < p.rays; k++) {
    const a = p.rays === 1 ? 0 : -half + (2 * half * k) / (p.rays - 1);
    const d = fromAngle(a);
    let end = add(S, scale(d, p.screenDist / Math.max(0.05, Math.cos(a))));
    let kind: RaySeg['kind'] = 'incident';
    if (p.obstacle && p.obstacleDist < p.screenDist) {
      const h = rayLine(S, d, oA, sub(oB, oA));
      if (h && h.t > 0 && h.s >= 0 && h.s <= 1) {
        end = add(S, scale(d, h.t));
        kind = 'blocked';
      }
    }
    const seg = clipSegment(S, end, bounds);
    if (seg) model.rays.push({ id: `l${k}`, segs: [{ a: seg[0], b: seg[1], kind: kind === 'blocked' ? 'incident' : 'incident', phase: 0 }], hit: kind === 'blocked' ? end : undefined });
  }
  const litHalf = Math.min(screenH, Math.tan(half) * p.screenDist);
  const lit: [number, number] = [-litHalf, litHalf];
  let shadow: [number, number] | null = null;
  if (p.obstacle && p.obstacleDist < p.screenDist) {
    const k = p.screenDist / p.obstacleDist;
    shadow = [Math.max(-screenH, oA.y * k), Math.min(screenH, oB.y * k)];
    model.shapes.push({ kind: 'obstacle', id: 'block', a: oA, b: oB });
  }
  model.shapes.push({
    kind: 'screen',
    id: 'screen',
    a: v2(p.screenDist, -screenH),
    b: v2(p.screenDist, screenH),
    lit,
    shadow: shadow ?? undefined,
  });
  model.shapes.push({ kind: 'source', id: 'source', p: S, dir: v2(1, 0) });
  model.points.push({ id: 'S', label: 'Source', p: S, kind: 'source' });
  if (shadow)
    model.measures.push({
      id: 'sh',
      a: v2(p.screenDist, shadow[0]),
      b: v2(p.screenDist, shadow[1]),
      label: `shadow ${(shadow[1] - shadow[0]).toFixed(1)} cm`,
      offset: 6,
    });
  return { model, shadow, lit, shadowSize: shadow ? shadow[1] - shadow[0] : 0 };
}

/* =================================================================================
 * 8. MAGNIFICATION CURVE m(u) for a given mirror
 * ================================================================================= */
export function magnificationCurve(kind: MirrorKind, focal: number, uMax = 90, n = 160): Vec2[] {
  const f = signedFocal(kind, focal);
  const pts: Vec2[] = [];
  for (let i = 1; i <= n; i++) {
    const d = (uMax * i) / n;
    const sol = solveImage(-d, 1, f);
    if (Number.isFinite(sol.m)) pts.push(v2(d, sol.m));
  }
  return pts;
}
