/**
 * Bridges topic parameters → physics scenario → everything the UI needs
 * (model for both renderers, live readouts, observations and synchronized captions).
 * Pure functions: no React, no Three.js.
 */
import type { Params } from '../store/lab';
import type { SceneKind } from '../data/types';
import {
  BenchResult,
  OpticalModel,
  buildBench,
  buildFocus,
  buildLaws3D,
  buildLight,
  buildNormals,
  buildPlaneMirror,
  buildReflection,
  Laws3DResult,
} from '../physics/models';
import {
  CONCAVE_CASE_LABEL,
  CONCAVE_TABLE,
  MirrorKind,
  blurDiameter,
  fmt,
  fmtSigned,
  signedFocal,
  surfaceNormal,
  surfaceX,
} from '../physics/mirror';
import { BENCH_BOUNDS, RaySeg, TracedRay, fanRays, parallelBundle } from '../physics/raytrace';
import { Vec2, add, clipSegment, deg, norm, reflect, scale, sub, v2 } from '../physics/vec';

export interface Readout {
  label: string;
  value: string;
  tone?: 'real' | 'virtual' | 'focus' | 'axis' | 'incident' | 'reflected' | 'good' | 'bad' | 'neutral';
}
export interface Caption {
  at: number;
  text: string;
}
export interface Computed {
  model: OpticalModel;
  readouts: Readout[];
  observations: string[];
  captions: Caption[];
  formulas: string[];
  bench?: BenchResult;
  laws?: Laws3DResult;
  screen?: ScreenInfo;
  extra: Record<string, unknown>;
}
export interface ScreenInfo {
  x: number; // signed model x of the screen (negative = in front of mirror)
  blur: number;
  sharpness: number;
  imageOnScreen: boolean;
  imageHeightOnScreen: number;
  canFormImage: boolean;
}

export const num = (p: Params, k: string, d = 0): number => {
  const v = p[k];
  return typeof v === 'number' ? v : typeof v === 'string' ? Number(v) || d : d;
};
export const str = (p: Params, k: string, d = ''): string => (typeof p[k] === 'string' ? (p[k] as string) : d);
export const bool = (p: Params, k: string, d = false): boolean => (typeof p[k] === 'boolean' ? (p[k] as boolean) : d);

export function rulesFrom(p: Params): (1 | 2 | 3 | 4)[] {
  const r: (1 | 2 | 3 | 4)[] = [];
  if (bool(p, 'r1', true)) r.push(1);
  if (bool(p, 'r2', true)) r.push(2);
  if (bool(p, 'r3', true)) r.push(3);
  if (bool(p, 'r4', false)) r.push(4);
  return r;
}

/* ---------------------------------------------------------------- bench helpers */
export function benchFromParams(p: Params, kindOverride?: MirrorKind): BenchResult {
  const kind = (kindOverride ?? str(p, 'kind', 'concave')) as MirrorKind;
  return buildBench({
    kind,
    focal: num(p, 'focal', 15),
    u: num(p, 'u', 45),
    ho: num(p, 'ho', 4),
    atInfinity: kind !== 'plane' && bool(p, 'atInfinity', false),
    rules: rulesFrom(p),
    fan: num(p, 'fan', 0),
    aperture: num(p, 'aperture', 12),
    showImage: bool(p, 'showImage', true),
  });
}

export function benchReadouts(b: BenchResult, kind: MirrorKind): Readout[] {
  const s = b.sol;
  const out: Readout[] = [];
  out.push({ label: 'Object distance u', value: Number.isFinite(s.u) ? `${fmt(s.u)} cm` : '−∞ (very far)', tone: 'axis' });
  if (kind !== 'plane') out.push({ label: 'Focal length f', value: `${fmt(b.f)} cm`, tone: 'focus' });
  if (kind !== 'plane') out.push({ label: 'Radius R = 2f', value: `${fmt(2 * b.f)} cm`, tone: 'axis' });
  out.push({
    label: 'Image distance v',
    value: s.atInfinity ? '∞ (rays parallel)' : `${fmtSigned(s.v)} cm`,
    tone: s.nature === 'real' ? 'real' : 'virtual',
  });
  out.push({
    label: 'Magnification m',
    value: s.atInfinity ? '∞' : Number.isFinite(s.u) ? `${fmtSigned(s.m, 2)}` : '≈ 0 (point)',
  });
  if (Number.isFinite(s.u) && !s.atInfinity) out.push({ label: 'Image height hᵢ', value: `${fmtSigned(s.hi, 2)} cm` });
  out.push({
    label: 'Nature',
    value: s.atInfinity ? 'No image (at infinity)' : s.nature === 'real' ? 'REAL' : 'VIRTUAL',
    tone: s.nature === 'real' ? 'real' : 'virtual',
  });
  if (!s.atInfinity) out.push({ label: 'Orientation', value: s.orientation === 'inverted' ? 'Inverted ↓' : 'Erect ↑' });
  if (!s.atInfinity) out.push({ label: 'Size', value: s.size });
  if (b.concaveCase) out.push({ label: 'Object position', value: CONCAVE_CASE_LABEL[b.concaveCase], tone: 'focus' });
  out.push({
    label: 'Reflected rays',
    value: b.convergence === 'converge' ? 'Converge (meet)' : b.convergence === 'diverge' ? 'Diverge (spread)' : 'Parallel',
    tone: 'reflected',
  });
  return out;
}

export function benchObservations(b: BenchResult, kind: MirrorKind): string[] {
  const s = b.sol;
  const o: string[] = [];
  if (kind === 'plane') {
    o.push(`The image is ${fmt(s.v)} cm behind the mirror — exactly as far as the object is in front.`);
    o.push('Same size (m = +1), erect and virtual.');
    return o;
  }
  if (b.concaveCase) {
    const t = CONCAVE_TABLE[b.concaveCase];
    o.push(`Object ${CONCAVE_CASE_LABEL[b.concaveCase].toLowerCase()} → image ${t.image.toLowerCase()}.`);
    o.push(`${t.nature}; ${t.size.toLowerCase()}.`);
  }
  if (s.atInfinity) {
    o.push('The reflected rays leave parallel. They never meet, so the image is "at infinity".');
  } else if (s.nature === 'real') {
    o.push(`Reflected rays really meet ${fmt(Math.abs(s.v))} cm in front of the mirror — a screen placed there shows the image.`);
  } else {
    o.push(`Reflected rays spread out. Their backward extensions meet ${fmt(Math.abs(s.v))} cm behind the mirror.`);
    o.push('You can see this image in the mirror, but no screen can catch it.');
  }
  if (Number.isFinite(s.u) && !s.atInfinity) {
    o.push(`Check: 1/v + 1/u = ${(1 / s.v + 1 / s.u).toFixed(4)} and 1/f = ${(1 / b.f).toFixed(4)} ✓`);
  }
  return o;
}

export function benchCaptions(b: BenchResult, kind: MirrorKind): Caption[] {
  const s = b.sol;
  const c: Caption[] = [];
  const from = Number.isFinite(s.u) ? 'Light leaves the top of the object and travels in straight lines.' : 'Rays from a very distant object arrive parallel to each other.';
  c.push({ at: 0, text: from });
  c.push({ at: 0.44, text: 'The rays strike the mirror. At each point, angle of incidence = angle of reflection.' });
  if (b.convergence === 'converge')
    c.push({ at: 0.56, text: kind === 'concave' ? 'The concave mirror turns the rays INWARDS — they converge.' : 'The rays converge.' });
  else if (b.convergence === 'diverge')
    c.push({ at: 0.56, text: 'The reflected rays spread apart (diverge). They will never meet in front of the mirror.' });
  else c.push({ at: 0.56, text: 'The reflected rays come out parallel to each other.' });
  if (s.atInfinity) c.push({ at: 0.86, text: 'Parallel rays never meet: the image is formed at infinity.' });
  else if (s.nature === 'real')
    c.push({ at: 0.86, text: `They meet at v = ${fmtSigned(s.v)} cm. A REAL, ${s.orientation} image forms where real rays cross.` });
  else
    c.push({
      at: 0.86,
      text: `Trace the reflected rays backwards (purple dashes). They seem to come from v = ${fmtSigned(s.v)} cm, behind the mirror: a VIRTUAL, ${s.orientation} image.`,
    });
  return c;
}

export function benchFormulas(b: BenchResult, kind: MirrorKind): string[] {
  const s = b.sol;
  if (kind === 'plane') return [`v = −u = ${fmtSigned(s.v)} cm`, 'm = +1'];
  if (!Number.isFinite(s.u)) return [`u = −∞  ⇒  1/v = 1/f  ⇒  v = f = ${fmtSigned(b.f)} cm`];
  if (s.atInfinity) return [`1/v = 1/f − 1/u = 1/(${fmt(b.f)}) − 1/(${fmt(s.u)}) = 0  ⇒  v = ∞`];
  return [
    `1/v = 1/f − 1/u = 1/(${fmt(b.f)}) − 1/(${fmt(s.u)})`,
    `v = ${fmtSigned(s.v, 2)} cm`,
    `m = −v/u = −(${fmt(s.v, 2)})/(${fmt(s.u)}) = ${fmtSigned(s.m, 2)}`,
    `hᵢ = m × hₒ = ${fmtSigned(s.m, 2)} × ${fmt(s.ho)} = ${fmtSigned(s.hi, 2)} cm`,
  ];
}

/* ---------------------------------------------------------------- screen experiment */
export function screenInfo(b: BenchResult, screenDist: number, aperture: number): ScreenInfo {
  const xs = -Math.abs(screenDist);
  const s = b.sol;
  const v = s.atInfinity ? Infinity : s.v;
  const canFormImage = s.nature === 'real' && !s.atInfinity;
  const blur = canFormImage ? blurDiameter(xs, v, aperture) : Infinity;
  const ref = Math.max(0.6, Math.abs(s.hi) * 0.6);
  const sharpness = canFormImage ? Math.max(0, 1 - blur / (ref * 3)) : 0;
  const imageHeightOnScreen = canFormImage ? (s.hi * xs) / v : 0;
  return { x: xs, blur, sharpness, imageOnScreen: canFormImage && sharpness > 0.93, imageHeightOnScreen, canFormImage };
}

/* ---------------------------------------------------------------- field of view (rear-view mirrors) */
export function fieldOfView(eye: Vec2, f: number, aperture: number, bounds = BENCH_BOUNDS) {
  const R = Number.isFinite(f) ? 2 * f : Infinity;
  const rays: TracedRay[] = [];
  const outs: Vec2[] = [];
  for (const y of [-aperture, aperture]) {
    const H = v2(surfaceX(y, R), y);
    const toMirror = norm(sub(H, eye));
    const n = surfaceNormal(y, R);
    const out = norm(reflect(toMirror, n)); // direction we LOOK along after reflection
    outs.push(out);
    const far = clipSegment(H, add(H, scale(out, 400)), bounds);
    const segs: RaySeg[] = [];
    if (far) segs.push({ a: far[1], b: far[0], kind: 'incident', phase: 0 });
    segs.push({ a: H, b: eye, kind: 'reflected', phase: 1 });
    rays.push({ id: `fov${y > 0 ? 'top' : 'bot'}`, segs, hit: H });
  }
  const angle = deg(Math.acos(Math.max(-1, Math.min(1, outs[0].x * outs[1].x + outs[0].y * outs[1].y))));
  return { rays, angle };
}

/* ================================================================= main entry */
export function compute(scene: SceneKind, p: Params, topicId: string): Computed {
  switch (scene) {
    case 'light':
      return computeLight(p);
    case 'reflection':
    case 'laws':
      return computeReflection(p, scene === 'laws');
    case 'plane':
      return computePlane(p);
    case 'parts':
    case 'radius':
      return computeNormals(p, scene);
    case 'focus':
      return computeFocus(p);
    case 'apps':
      return computeApp(p);
    case 'screen':
      return computeScreen(p);
    case 'experiments':
      return computeExperiment(p);
    case 'bench':
    default:
      return computeBench(p, topicId);
  }
}

function computeBench(p: Params, topicId: string): Computed {
  const kind = str(p, 'kind', topicId.startsWith('convex') ? 'convex' : 'concave') as MirrorKind;
  const b = benchFromParams(p, kind);
  if (!bool(p, 'showVirtual', true)) {
    b.model.rays.forEach((r) => (r.segs = r.segs.filter((s) => s.kind !== 'virtual')));
  }
  if (!bool(p, 'showAxis', true)) b.model.axis = false;
  if (!bool(p, 'showPoints', true)) b.model.points = [];
  return {
    model: b.model,
    bench: b,
    readouts: benchReadouts(b, kind),
    observations: benchObservations(b, kind),
    captions: benchCaptions(b, kind),
    formulas: benchFormulas(b, kind),
    extra: { kind },
  };
}

function computeScreen(p: Params): Computed {
  const base = computeBench(p, 'real-virtual');
  const kind = str(p, 'kind', 'concave') as MirrorKind;
  const scr = screenInfo(base.bench!, num(p, 'screen', 30), num(p, 'aperture', 12));
  base.screen = scr;
  base.readouts.unshift({
    label: 'Screen',
    value: !scr.canFormImage
      ? 'Only a blur of light'
      : scr.imageOnScreen
        ? 'SHARP IMAGE ✓'
        : `Blurry (${Math.round(scr.sharpness * 100)}% sharp)`,
    tone: scr.imageOnScreen ? 'good' : 'bad',
  });
  base.readouts.splice(1, 0, { label: 'Screen distance', value: `${fmt(scr.x)} cm`, tone: 'axis' });
  const o: string[] = [];
  if (!scr.canFormImage) {
    o.push(
      kind === 'concave' && base.bench!.sol.atInfinity
        ? 'Object at F: rays leave parallel, so no screen position gives an image.'
        : 'The reflected rays diverge – they never meet in front of the mirror.',
    );
    o.push('A virtual image cannot be caught on a screen. Look into the mirror to see it.');
  } else if (scr.imageOnScreen) {
    o.push('The rays really meet on the screen: a sharp REAL image appears (upside down).');
  } else {
    o.push(`Move the screen towards ${fmt(Math.abs(base.bench!.sol.v))} cm from the mirror to sharpen the image.`);
  }
  base.observations = [...o, ...base.observations];
  return base;
}

function computeLight(p: Params): Computed {
  const r = buildLight({
    rays: num(p, 'rays', 9),
    spread: num(p, 'spread', 30),
    obstacle: bool(p, 'obstacle', true),
    obstacleDist: num(p, 'obstacleDist', 40),
    obstacleSize: num(p, 'obstacleSize', 10),
    screenDist: num(p, 'screenDist', 110),
  });
  const ob = bool(p, 'obstacle', true);
  const readouts: Readout[] = [
    { label: 'Rays drawn', value: String(num(p, 'rays', 9)), tone: 'incident' },
    { label: 'Beam angle', value: `${num(p, 'spread', 30)}°` },
    { label: 'Lit patch on screen', value: `${fmt(r.lit[1] - r.lit[0])} cm` },
  ];
  if (ob) readouts.push({ label: 'Shadow height', value: `${fmt(r.shadowSize)} cm`, tone: 'axis' });
  const k = num(p, 'screenDist', 110) / num(p, 'obstacleDist', 40);
  return {
    model: r.model,
    readouts,
    observations: ob
      ? [
          'Rays that hit the block stop there. Light cannot bend around it.',
          `The shadow is ${fmt(k, 2)}× taller than the block.`,
          'Move the block closer to the light: the shadow grows.',
        ]
      : ['With nothing in the way, every ray reaches the screen in a straight line.'],
    captions: [
      { at: 0, text: 'Light leaves the source in every direction of the beam.' },
      { at: 0.3, text: 'Each ray travels in a perfectly straight line.' },
      { at: 0.7, text: ob ? 'Rays that meet the block are stopped. Behind it: a shadow.' : 'The rays light up the screen.' },
    ],
    formulas: ob
      ? [
          'shadow height = block height × (screen distance ÷ block distance)',
          `= ${fmt(num(p, 'obstacleSize', 10))} × (${fmt(num(p, 'screenDist', 110))} ÷ ${fmt(num(p, 'obstacleDist', 40))}) = ${fmt(r.shadowSize)} cm`,
        ]
      : [],
    extra: { light: r },
  };
}

function computeReflection(p: Params, isLaws: boolean): Computed {
  const r = buildReflection({
    incidence: num(p, 'incidence', 40),
    mirrorRot: num(p, 'mirrorRot', 0),
    count: isLaws ? 1 : num(p, 'count', 1),
    fromRight: bool(p, 'fromRight', false),
    rough: !isLaws && str(p, 'surface', 'smooth') === 'rough',
    spacing: num(p, 'spacing', 6),
  });
  const laws = isLaws ? buildLaws3D(Math.abs(num(p, 'incidence', 35) - num(p, 'mirrorRot', 0)), num(p, 'elevation', 0), bool(p, 'fromRight', false)) : undefined;
  const rough = !isLaws && str(p, 'surface', 'smooth') === 'rough';
  if (isLaws && !bool(p, 'showNormal', true)) r.model.guides = [];
  const iVal = laws ? laws.i : r.measuredI;
  const rVal = laws ? laws.r : r.measuredR;
  const readouts: Readout[] = [
    { label: 'Angle of incidence  i', value: `${fmt(iVal)}°`, tone: 'incident' },
    { label: 'Angle of reflection  r', value: `${fmt(rVal)}°`, tone: 'reflected' },
    { label: 'i − r', value: `${fmt(iVal - rVal, 2)}°`, tone: 'good' },
    { label: 'Mirror rotation', value: `${fmt(num(p, 'mirrorRot', 0))}°` },
    { label: 'Ray turned through', value: `${fmt(180 - 2 * iVal)}°` },
  ];
  if (laws) readouts.push({ label: 'Out-of-plane error', value: laws.coplanarity.toExponential(1), tone: 'good' });
  const observations = rough
    ? [
        'A rough surface is made of many tiny tilted pieces.',
        'Each piece still obeys i = r, but the normals point in different directions.',
        'So the reflected rays scatter everywhere: diffuse reflection. No clear image.',
      ]
    : [
        `i = ${fmt(r.measuredI)}° and r = ${fmt(r.measuredR)}° — always equal.`,
        'Rotate the mirror by θ and the reflected ray turns by 2θ.',
        'At i = 0° the ray hits along the normal and bounces straight back.',
      ];
  if (laws)
    observations.push(
      `Tilt the ray out of the table (${fmt(num(p, 'elevation', 0))}°): incident ray, normal and reflected ray still lie in ONE plane.`,
    );
  return {
    model: r.model,
    laws,
    readouts,
    observations,
    captions: [
      { at: 0, text: 'The ray box sends a narrow ray towards the mirror: the INCIDENT ray (red).' },
      { at: 0.44, text: 'It strikes the mirror at the point of incidence. The dashed line is the NORMAL, at 90° to the mirror.' },
      { at: 0.56, text: 'The light bounces off as the REFLECTED ray (green).' },
      { at: 0.86, text: `Measure from the normal: i = ${fmt(r.measuredI)}°, r = ${fmt(r.measuredR)}°. They are equal.` },
    ],
    formulas: ['∠i = ∠r', `${fmt(r.measuredI)}° = ${fmt(r.measuredR)}°`],
    extra: { reflection: r },
  };
}

function computePlane(p: Params): Computed {
  const r = buildPlaneMirror({
    objDist: num(p, 'objDist', 25),
    lateral: num(p, 'lateral', 0),
    mirrorAngle: num(p, 'mirrorAngle', 0),
    eyeX: num(p, 'eyeX', 40),
    eyeY: num(p, 'eyeY', -18),
    rays: num(p, 'rays', 3),
    mirrorHalf: 30,
  });
  const h = num(p, 'objHeight', 10);
  return {
    model: r.model,
    readouts: [
      { label: 'Object distance', value: `${fmt(r.objectDistance)} cm`, tone: 'axis' },
      { label: 'Image distance', value: `${fmt(r.imageDistance)} cm (behind)`, tone: 'virtual' },
      { label: 'Object height', value: `${fmt(h)} cm` },
      { label: 'Image height', value: `${fmt(h)} cm (m = +1)`, tone: 'virtual' },
      { label: 'Nature', value: 'VIRTUAL, erect', tone: 'virtual' },
      { label: 'Eye sees image?', value: r.eyeSeesImage ? 'Yes ✓' : 'No – move eye or mirror', tone: r.eyeSeesImage ? 'good' : 'bad' },
    ],
    observations: [
      'The image is exactly as far behind the mirror as the object is in front.',
      'The line joining object and image is perpendicular to the mirror.',
      'Image is the same size and upright — but left and right are swapped (lateral inversion).',
      'Reflected rays diverge. Only their purple backward extensions meet: a virtual image.',
    ],
    captions: [
      { at: 0, text: 'Light from the candle flame spreads out towards the mirror.' },
      { at: 0.44, text: 'Every ray reflects with i = r.' },
      { at: 0.56, text: 'The reflected rays spread apart. One of them enters the eye.' },
      { at: 0.86, text: 'The brain traces the rays straight back. They seem to come from a point BEHIND the mirror.' },
    ],
    formulas: ['image distance = object distance', `${fmt(r.objectDistance)} cm = ${fmt(r.imageDistance)} cm`, 'm = +1'],
    extra: { plane: r },
  };
}

function computeNormals(p: Params, scene: 'parts' | 'radius'): Computed {
  const kind = str(p, 'kind', 'concave') as 'concave' | 'convex';
  const R = num(p, 'R', 30);
  const aperture = num(p, 'aperture', 12);
  const r = buildNormals({
    kind,
    R,
    count: scene === 'parts' ? (bool(p, 'showNormals', false) ? 3 : 0) : num(p, 'count', 5),
    aperture,
    showSphere: bool(p, 'showSphere', true),
  });
  if (scene === 'parts') {
    r.model.measures.push({
      id: 'ap',
      a: v2(surfaceX(-aperture, r.R), -aperture),
      b: v2(surfaceX(aperture, r.R), aperture),
      label: `aperture ${fmt(2 * aperture)} cm`,
      offset: kind === 'concave' ? 6 : -6,
    });
  }
  return {
    model: r.model,
    readouts: [
      { label: 'Radius of curvature R', value: `${fmt(r.R)} cm`, tone: 'axis' },
      { label: 'Focal length f = R/2', value: `${fmt(r.f)} cm`, tone: 'focus' },
      { label: 'Aperture (width)', value: `${fmt(2 * aperture)} cm` },
      { label: 'C is', value: kind === 'concave' ? 'in front of the mirror' : 'behind the mirror' },
    ],
    observations:
      scene === 'parts'
        ? [
            'The mirror is a small piece cut from a hollow glass sphere.',
            'C is the centre of that sphere. R is its radius.',
            'The principal axis joins P and C.',
            kind === 'concave' ? 'Concave: the shiny side faces C (inside of the sphere).' : 'Convex: the shiny side faces away from C (outside of the sphere).',
          ]
        : [
            'Every normal (dotted line) passes through C.',
            'A ray travelling along a normal hits the mirror at 0° and returns along itself.',
            `F lies exactly halfway between P and C: f = R/2 = ${fmt(Math.abs(r.f))} cm.`,
          ],
    captions: [
      { at: 0, text: kind === 'concave' ? 'Rays travel towards the mirror passing through C.' : 'Rays travel towards the mirror aimed at C (behind it).' },
      { at: 0.44, text: 'Each one strikes the mirror along the normal: angle of incidence = 0°.' },
      { at: 0.56, text: 'So angle of reflection = 0°: the ray goes straight back the way it came.' },
      { at: 0.86, text: 'The dotted normals all meet at C — the centre of the sphere.' },
    ],
    formulas: ['R = 2f', `${fmt(Math.abs(r.R))} = 2 × ${fmt(Math.abs(r.f))}`],
    extra: { kind },
  };
}

function computeFocus(p: Params): Computed {
  const kind = str(p, 'kind', 'concave') as 'concave' | 'convex';
  const r = buildFocus({
    kind,
    focal: num(p, 'focal', 15),
    count: num(p, 'count', 7),
    angleDeg: num(p, 'angle', 0),
    exact: bool(p, 'exact', false),
    aperture: num(p, 'aperture', 12),
  });
  const spread = r.crossings.length ? Math.max(...r.crossings) - Math.min(...r.crossings) : 0;
  const readouts: Readout[] = [
    { label: 'Focal length f', value: `${fmt(r.f)} cm`, tone: 'focus' },
    { label: 'Radius R', value: `${fmt(r.R)} cm`, tone: 'axis' },
    { label: 'R ÷ f', value: (r.R / r.f).toFixed(2), tone: 'good' },
    { label: 'Ray direction', value: `${fmt(num(p, 'angle', 0))}° to the axis` },
    { label: 'Rays focus at', value: `(${fmt(r.focusPoint.x)}, ${fmt(r.focusPoint.y)}) cm`, tone: 'focus' },
  ];
  if (bool(p, 'exact', false)) readouts.push({ label: 'Focus blur (aberration)', value: `${fmt(spread, 2)} cm` });
  return {
    model: r.model,
    readouts,
    observations: [
      kind === 'concave'
        ? 'Rays parallel to the axis reflect and MEET at F, in front of the mirror: a real focus.'
        : 'Rays parallel to the axis reflect and SPREAD OUT. Traced back, they seem to come from F behind the mirror: a virtual focus.',
      'F is exactly halfway between P and C, so R = 2f.',
      Math.abs(num(p, 'angle', 0)) > 0.05
        ? 'Tilted parallel rays still meet at one point — on the focal plane (yellow line), not at F.'
        : 'Tilt the rays to see them focus beside F, on the focal plane.',
      bool(p, 'exact', false)
        ? 'With the exact sphere, rays far from the axis cross a little nearer the mirror: spherical aberration.'
        : 'Ideal (paraxial) mirror: every ray goes exactly through the focus.',
    ],
    captions: [
      { at: 0, text: 'Parallel rays arrive from a very distant source, like the Sun.' },
      { at: 0.44, text: 'They strike different parts of the curved mirror.' },
      { at: 0.56, text: kind === 'concave' ? 'Each ray is turned inwards by a different amount…' : 'Each ray is turned outwards by a different amount…' },
      {
        at: 0.86,
        text: kind === 'concave' ? '…so that they all meet at one point: the principal focus F.' : '…so that they all seem to spread from one point behind the mirror: F.',
      },
    ],
    formulas: ['R = 2f', `${fmt(Math.abs(r.R))} cm = 2 × ${fmt(Math.abs(r.f))} cm`, 'f = R / 2'],
    extra: { focus: r, kind },
  };
}

/* ---------------------------------------------------------------- applications */
export const APPS = [
  { id: 'shaving', label: 'Shaving / make-up mirror', mirror: 'concave' as MirrorKind },
  { id: 'dentist', label: "Dentist's mirror", mirror: 'concave' as MirrorKind },
  { id: 'rearview', label: 'Vehicle rear-view mirror', mirror: 'convex' as MirrorKind },
  { id: 'security', label: 'Shop security mirror', mirror: 'convex' as MirrorKind },
  { id: 'torch', label: 'Torch reflector', mirror: 'concave' as MirrorKind },
  { id: 'headlight', label: 'Car headlights', mirror: 'concave' as MirrorKind },
  { id: 'solar', label: 'Solar cooker', mirror: 'concave' as MirrorKind },
];

export const APP_SETUP: Record<string, { focal: number; aperture: number }> = {
  shaving: { focal: 25, aperture: 11 },
  dentist: { focal: 6, aperture: 1.6 },
  rearview: { focal: 30, aperture: 8 },
  security: { focal: 22, aperture: 18 },
  torch: { focal: 4, aperture: 6 },
  headlight: { focal: 5, aperture: 8 },
  solar: { focal: 30, aperture: 26 },
};

function computeApp(p: Params): Computed {
  const app = str(p, 'app', 'shaving');
  const setup = APP_SETUP[app];
  const fx = (kind: MirrorKind) => signedFocal(kind, setup.focal);
  switch (app) {
    case 'shaving':
    case 'dentist': {
      const u = app === 'shaving' ? num(p, 'faceDist', 15) : num(p, 'toothDist', 3.5);
      const ho = app === 'shaving' ? 4 : 0.9;
      const b = buildBench({ kind: 'concave', focal: setup.focal, u, ho, rules: [1, 3, 4], fan: 0, aperture: setup.aperture });
      const base = computeBenchLike(b, 'concave');
      base.observations.unshift(
        b.sol.nature === 'virtual'
          ? `Inside F, the ${app === 'shaving' ? 'face' : 'tooth'} looks ${fmt(b.sol.m, 1)}× bigger and the right way up.`
          : `Too far! Beyond F (${setup.focal} cm) the image flips upside down.`,
      );
      return base;
    }
    case 'rearview':
    case 'security': {
      const kind = (str(p, 'compare', 'convex') as MirrorKind) ?? 'convex';
      const u = app === 'rearview' ? num(p, 'carDist', 60) : num(p, 'personDist', 50);
      const ho = app === 'rearview' ? 5 : 6;
      const b = buildBench({ kind, focal: setup.focal, u, ho, rules: [1, 4], fan: 0, aperture: setup.aperture });
      const eye = app === 'rearview' ? v2(-35, -14) : v2(-45, -20);
      const fov = fieldOfView(eye, fx(kind), setup.aperture);
      const fovPlane = fieldOfView(eye, Infinity, setup.aperture);
      const fovConvex = fieldOfView(eye, fx('convex'), setup.aperture);
      const base = computeBenchLike(b, kind);
      if (bool(p, 'showFov', true)) base.model.rays = [...base.model.rays, ...fov.rays];
      base.model.points.push({ id: 'E', label: app === 'rearview' ? "Driver's eye" : "Shopkeeper's eye", p: eye, kind: 'eye' });
      base.readouts.unshift(
        { label: 'Field of view (convex)', value: `${fmt(fovConvex.angle)}°`, tone: 'good' },
        { label: 'Field of view (plane, same size)', value: `${fmt(fovPlane.angle)}°` },
      );
      base.observations.unshift(
        `A convex mirror of the same size shows a ${fmt(fovConvex.angle)}° view instead of ${fmt(fovPlane.angle)}° — about ${fmt(fovConvex.angle / Math.max(1, fovPlane.angle), 1)}× wider.`,
        'Images are always erect and smaller, so a lot of road fits in a small mirror.',
      );
      base.extra = { ...base.extra, fov, fovPlane, fovConvex, eye };
      return base;
    }
    case 'torch':
    case 'headlight': {
      const f = fx('concave');
      const off = app === 'torch' ? num(p, 'bulbOffset', 0) : 0;
      const lift = app === 'headlight' && str(p, 'beam', 'high') === 'low' ? 0.45 : 0;
      const src = v2(f - off, lift);
      const rays = fanRays(src, f, setup.aperture, num(p, 'rays', 9));
      const model: OpticalModel = {
        plane: 'vertical',
        bounds: BENCH_BOUNDS,
        axis: true,
        rays,
        points: [
          { id: 'F', label: 'F', p: v2(f, 0), kind: 'focus' },
          { id: 'P', label: 'P', p: v2(0, 0), kind: 'pole' },
          { id: 'B', label: 'Bulb', p: src, kind: 'source' },
        ],
        arrows: [],
        angles: [],
        shapes: [{ kind: 'sphericalMirror', id: 'mirror', f, aperture: setup.aperture, extendTo: setup.aperture }],
        measures: [],
        guides: [],
      };
      const beam = Math.abs(off) < 0.05 ? (lift ? 'Parallel, dipped down' : 'Parallel (strong, far-reaching)') : off > 0 ? 'Converging, then spreading' : 'Diverging (spreads out)';
      return {
        model,
        readouts: [
          { label: 'Mirror', value: 'Concave', tone: 'focus' },
          { label: 'Focal length', value: `${fmt(f)} cm`, tone: 'focus' },
          { label: 'Bulb position', value: app === 'torch' ? (Math.abs(off) < 0.05 ? 'At F' : off > 0 ? `${fmt(off)} cm beyond F` : `${fmt(-off)} cm inside F`) : lift ? '0.45 cm above F (dipped)' : 'At F' },
          { label: 'Beam', value: beam, tone: 'reflected' },
        ],
        observations:
          app === 'torch'
            ? [
                'A bulb at F sends rays to the mirror; they come back parallel — a strong beam.',
                'Move the bulb off F and the beam either spreads or crosses over.',
              ]
            : [
                'High beam: bulb at F → parallel beam straight ahead.',
                'Low (dipped) beam: bulb slightly above F → the beam tilts down so it does not dazzle other drivers.',
              ],
        captions: [
          { at: 0, text: 'Light leaves the bulb in all directions towards the mirror.' },
          { at: 0.44, text: 'Each ray reflects from the concave reflector.' },
          { at: 0.56, text: beam.startsWith('Parallel') ? 'Because the bulb is at F, every reflected ray comes out parallel.' : 'The bulb is not at F, so the reflected rays are not parallel.' },
          { at: 0.86, text: 'This is the reverse of "parallel rays meet at F".' },
        ],
        formulas: ['Source at F  ⇒  u = f  ⇒  v = ∞  (parallel beam)'],
        extra: { app, src },
      };
    }
    case 'solar':
    default: {
      const f = fx('concave');
      const ang = num(p, 'sunAngle', 0);
      const rays = parallelBundle(f, setup.aperture, num(p, 'rays', 9), (ang * Math.PI) / 180, { spread: 0.95 });
      const spot = v2(f, -f * Math.tan((ang * Math.PI) / 180));
      const onPot = Math.abs(spot.y) < 3.5;
      const model: OpticalModel = {
        plane: 'vertical',
        bounds: BENCH_BOUNDS,
        axis: true,
        rays,
        points: [
          { id: 'F', label: 'F (cooking pot)', p: v2(f, 0), kind: 'focus' },
          { id: 'Q', label: 'Hot spot', p: spot, kind: 'image' },
        ],
        arrows: [],
        angles: [],
        shapes: [{ kind: 'sphericalMirror', id: 'mirror', f, aperture: setup.aperture, extendTo: setup.aperture }],
        measures: [],
        guides: [],
      };
      return {
        model,
        readouts: [
          { label: 'Sun direction', value: `${fmt(ang)}° off the axis` },
          { label: 'Hot spot height', value: `${fmt(spot.y)} cm`, tone: 'focus' },
          { label: 'Pot heating', value: onPot ? 'YES — focused on pot 🔥' : 'No — re-aim the dish', tone: onPot ? 'good' : 'bad' },
        ],
        observations: [
          'Parallel sunlight is concentrated at F, where the pot sits.',
          'If the Sun moves, the hot spot slides along the focal plane — so the dish must be turned to follow the Sun.',
        ],
        captions: [
          { at: 0, text: 'Sunlight arrives as parallel rays.' },
          { at: 0.44, text: 'The big concave dish reflects all of it.' },
          { at: 0.56, text: 'Every reflected ray heads to the same point.' },
          { at: 0.86, text: 'All that energy meets at F: the pot gets hot enough to cook.' },
        ],
        formulas: ['Parallel rays → focus at F', `hot spot height = −f·tanθ = ${fmt(spot.y)} cm`],
        extra: { app, spot, onPot },
      };
    }
  }
}

function computeBenchLike(b: BenchResult, kind: MirrorKind): Computed {
  return {
    model: b.model,
    bench: b,
    readouts: benchReadouts(b, kind),
    observations: benchObservations(b, kind),
    captions: benchCaptions(b, kind),
    formulas: benchFormulas(b, kind),
    extra: { kind },
  };
}

/* ---------------------------------------------------------------- experiments */
export const EXPERIMENTS = [
  { id: 'focal', label: '1. Find the focal length' },
  { id: 'imagepos', label: '2. Find the image position' },
  { id: 'capture', label: '3. Capture a real image' },
  { id: 'identify', label: '4. Concave or convex?' },
  { id: 'compare', label: '5. Compare image sizes' },
  { id: 'positions', label: '6. Test all object positions' },
  { id: 'construct', label: '7. Construct a ray diagram' },
  { id: 'predict', label: '8. Predict, then reveal' },
  { id: 'quiz', label: '★ Quick quiz' },
  { id: 'sandbox', label: '⚒ Free lab bench' },
];

function computeExperiment(p: Params): Computed {
  const exp = str(p, 'exp', 'focal');
  const kind = (str(p, 'xkind', 'concave') as MirrorKind) || 'concave';
  const focal = num(p, 'xfocal', 15);
  const reveal = bool(p, 'revealed', false);
  const params: Params = {
    kind,
    focal,
    u: num(p, 'xu', 45),
    ho: num(p, 'xho', 4),
    atInfinity: exp === 'focal' || bool(p, 'xinf', false),
    r1: true,
    r2: true,
    r3: true,
    r4: false,
    fan: exp === 'capture' || exp === 'focal' || exp === 'sandbox' ? 5 : 0,
    aperture: 12,
  };
  const b = benchFromParams(params, kind);
  const base = computeBenchLike(b, kind);
  const hideAnswers = (exp === 'imagepos' || exp === 'construct' || exp === 'predict' || exp === 'compare') && !reveal;
  if (hideAnswers) {
    base.model.arrows = base.model.arrows.filter((a) => a.kind === 'object');
    base.model.measures = base.model.measures.filter((m) => m.id !== 'v');
    if (exp !== 'construct') base.model.rays = [];
  }
  if (exp === 'construct' && !reveal) {
    const shown = rulesFrom(p);
    base.model.rays = base.model.rays.filter((r) => r.rule && shown.includes(r.rule));
  }
  if (exp === 'focal' && !reveal) {
    base.model.points = base.model.points.filter((pt) => pt.kind === 'pole');
    base.model.measures = [];
    base.model.arrows = [];
  }
  if (exp === 'identify') {
    base.model.points = base.model.points.filter((pt) => pt.kind === 'pole' || reveal);
    base.model.measures = base.model.measures.filter((m) => m.id === 'u');
  }
  if (exp === 'focal' || exp === 'capture' || exp === 'sandbox') {
    base.screen = screenInfo(b, num(p, 'xscreen', 30), 12);
  }
  base.extra = { ...base.extra, exp, hideAnswers };
  return base;
}

export function rayCountLabel(rays: TracedRay[]) {
  return rays.length;
}
