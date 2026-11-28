import type { Params } from '../store/lab';
import type { Chapter, ControlDef, Preset, Step, TopicDef } from './types';
import { compute, num, str, bool, APPS, EXPERIMENTS } from '../scenes/compute';
import { fmt } from '../physics/mirror';

export const CHAPTERS: Chapter[] = [
  { id: 'light', title: 'Light & Reflection' },
  { id: 'plane', title: 'Plane Mirrors' },
  { id: 'spherical', title: 'Spherical Mirrors' },
  { id: 'images', title: 'Ray Diagrams & Images' },
  { id: 'practice', title: 'Applications & Practice' },
];

/* ---------------- control helpers ---------------- */
const slider = (key: string, label: string, min: number, max: number, step: number, unit = '', extra: Partial<ControlDef> = {}): ControlDef => ({
  key,
  label,
  type: 'slider',
  min,
  max,
  step,
  unit,
  ...extra,
});
const toggle = (key: string, label: string, extra: Partial<ControlDef> = {}): ControlDef => ({ key, label, type: 'toggle', ...extra });
const select = (key: string, label: string, options: [string | number | boolean, string][], extra: Partial<ControlDef> = {}): ControlDef => ({
  key,
  label,
  type: options.length <= 3 ? 'segmented' : 'select',
  options: options.map(([value, l]) => ({ value, label: l })),
  ...extra,
});
const S = (
  phase: Step['phase'],
  title: string,
  text: string[],
  shot: string,
  rays: Step['rays'],
  duration = 7,
  extra: Partial<Step> = {},
): Step => ({ phase, title, text, shot, rays, duration, ...extra });

const focalControls = (min = 6, max = 25): ControlDef[] => [
  slider('focal', 'Focal length |f|', min, max, 0.5, 'cm', { link: (v) => ({ R: Number(v) * 2 }), help: 'Distance from P to F.' }),
  slider('R', 'Radius of curvature |R|', min * 2, max * 2, 1, 'cm', {
    link: (v) => ({ focal: Number(v) / 2 }),
    help: 'Changing curvature changes f, because R = 2f.',
  }),
];
const ruleControls = (adv = true): ControlDef[] => [
  toggle('r1', 'Ray 1 · parallel to axis', { advanced: adv }),
  toggle('r2', 'Ray 2 · through / towards F', { advanced: adv }),
  toggle('r3', 'Ray 3 · through / towards C', { advanced: adv }),
  toggle('r4', 'Ray 4 · to the pole P', { advanced: adv }),
];
const objectControls = (uMax = 95): ControlDef[] => [
  slider('u', 'Object distance |u|', 2, uMax, 0.5, 'cm', { help: 'Distance of the object from the pole P. Drag the object in 3D too.', visibleIf: (p) => !p.atInfinity }),
  slider('ho', 'Object height', 1, 8, 0.5, 'cm'),
];
const benchDefaults = (kind: string, extra: Params = {}): Params => ({
  kind,
  focal: 15,
  R: 30,
  u: kind === 'convex' ? 30 : 45,
  ho: 4,
  atInfinity: false,
  r1: true,
  r2: true,
  r3: true,
  r4: false,
  fan: 0,
  aperture: 12,
  objectType: 'arrow',
  showVirtual: true,
  showAxis: true,
  showPoints: true,
  showImage: true,
  ...extra,
});
const commonAdvanced: ControlDef[] = [
  slider('aperture', 'Mirror size (half-aperture)', 6, 18, 0.5, 'cm', { advanced: true }),
  select('objectType', 'Object', [
    ['arrow', 'Arrow'],
    ['candle', 'Candle'],
  ], { advanced: true }),
];

export const concavePresets = (p: Params): Preset[] => {
  const f = num(p, 'focal', 15);
  const r = (x: number) => Math.round(x * 2) / 2;
  return [
    { label: 'At infinity', hint: 'Image at F', params: { atInfinity: true } },
    { label: 'Beyond C', hint: 'Image between F and C', params: { atInfinity: false, u: r(f * 2.9) } },
    { label: 'At C', hint: 'Image at C', params: { atInfinity: false, u: r(2 * f) } },
    { label: 'Between C & F', hint: 'Image beyond C', params: { atInfinity: false, u: r(1.5 * f) } },
    { label: 'At F', hint: 'Image at infinity', params: { atInfinity: false, u: r(f) } },
    { label: 'Between F & P', hint: 'Virtual image', params: { atInfinity: false, u: r(0.55 * f) } },
  ];
};
const convexPresets = (p: Params): Preset[] => {
  const f = num(p, 'focal', 15);
  return [
    { label: 'Very far', hint: 'Image at F, tiny', params: { atInfinity: true } },
    { label: 'Far away', hint: 'Small image near F', params: { atInfinity: false, u: Math.round(f * 5) } },
    { label: 'Medium', hint: 'Between P and F', params: { atInfinity: false, u: Math.round(f * 2) } },
    { label: 'Close', hint: 'Bigger, near P', params: { atInfinity: false, u: Math.round(f * 0.5) } },
  ];
};

const observeStep = (topicId: string, scene: TopicDef['scene'], title = 'What do you notice?') => (p: Params) =>
  S('OBSERVE', title, compute(scene, p, topicId).observations.slice(0, 4), 'side', 'show', 9);

/* ======================================================================== TOPICS */
export const TOPICS: TopicDef[] = [
  /* ----------------------------------------------------------- 1 */
  {
    id: 'intro-light',
    chapter: 'light',
    title: 'Introduction to Light',
    icon: '💡',
    intro: 'Light is what lets us see. It comes from sources like the Sun, a torch or a candle, and it travels in straight lines.',
    scene: 'light',
    defaults: { source: 'torch', rays: 9, spread: 30, obstacle: true, obstacleDist: 40, obstacleSize: 10, screenDist: 110 },
    controls: [
      select('source', 'Light source', [
        ['torch', 'Torch'],
        ['candle', 'Candle'],
        ['led', 'LED'],
      ]),
      slider('rays', 'Number of rays', 1, 25, 1),
      toggle('obstacle', 'Block in the way'),
      slider('obstacleDist', 'Block distance from light', 15, 95, 1, 'cm', { visibleIf: (p) => !!p.obstacle }),
      slider('obstacleSize', 'Block height', 2, 20, 0.5, 'cm', { visibleIf: (p) => !!p.obstacle }),
      slider('spread', 'Beam angle', 4, 70, 1, '°', { advanced: true }),
      slider('screenDist', 'Screen distance', 60, 125, 1, 'cm', { advanced: true }),
    ],
    steps: (p) => [
      S('INTRODUCE', 'Switch on the light', ['This is a dark laboratory.', 'We switch on a light source.', 'Without light, we could see nothing at all.'], 'overview', 'hide', 6),
      S('REVEAL', 'Look at the beam', ['Zoom in on the light source.', 'Light pours out of it towards the screen.'], 'source', 'animate', 7),
      S('EXPLAIN', 'Rays and beams', ['We draw light as straight lines with arrows.', 'One line = one RAY.', 'Many rays together = a BEAM.', 'The arrow shows which way light travels.'], 'side', 'show', 9, { focus: ['source'] }),
      S('DEMONSTRATE', 'Light travels in straight lines', ['Watch each ray travel.', 'It never bends by itself.', 'Rays that hit the block stop there.', 'Behind the block: a dark shadow.'], 'side', 'animate', 9),
      S('EXPERIMENT', 'Your turn', ['Move the block closer to the light.', 'Make the block taller.', 'Change the number of rays.'], 'side', 'show', 10),
      observeStep('intro-light', 'light')(p),
      S('REMEMBER', 'Remember', ['Light travels in straight lines.', 'We draw it as rays with arrows.'], 'overview', 'show', 8),
    ],
    takeaway: () => 'Light travels in straight lines. We draw it as RAYS with arrows. Straight-line travel is why shadows form.',
    definitions: [
      { term: 'Light', text: 'A form of energy that lets us see objects.' },
      { term: 'Ray', text: 'A straight line with an arrow showing the path of light.' },
      { term: 'Beam', text: 'A bundle of many rays.' },
      { term: 'Luminous source', text: 'An object that makes its own light (Sun, candle, LED).' },
      { term: 'Shadow', text: 'A dark area where light is blocked by an opaque object.' },
    ],
    formulas: ['Shadow height = block height × (screen distance ÷ block distance)'],
  },
  /* ----------------------------------------------------------- 2 */
  {
    id: 'reflection',
    chapter: 'light',
    title: 'Reflection of Light',
    icon: '↩️',
    intro: 'When light hits a shiny surface it bounces back. This bouncing is called reflection.',
    scene: 'reflection',
    defaults: { incidence: 40, mirrorRot: 0, count: 1, fromRight: false, surface: 'smooth', spacing: 6 },
    controls: [
      slider('incidence', 'Incident angle', 0, 89, 1, '°', { help: 'Angle between the ray and the normal of the un-rotated mirror.' }),
      slider('mirrorRot', 'Mirror rotation', -30, 30, 1, '°'),
      slider('count', 'Number of incident rays', 1, 7, 1),
      select('fromRight', 'Ray direction', [
        [false, 'From left'],
        [true, 'From right'],
      ]),
      select('surface', 'Surface', [
        ['smooth', 'Smooth mirror'],
        ['rough', 'Rough surface'],
      ], { advanced: true }),
      slider('spacing', 'Gap between rays', 2, 12, 0.5, 'cm', { advanced: true, visibleIf: (p) => num(p, 'count', 1) > 1 }),
    ],
    steps: (p) => [
      S('INTRODUCE', 'Why can we see ourselves in a mirror?', ['A mirror sits on the lab table.', 'A ray box shines a thin ray of light.', 'Where will the light go?'], 'overview', 'hide', 6),
      S('REVEAL', 'Zoom in on the mirror', ['The mirror is very smooth and shiny.', 'Behind the glass is a thin silver coating.'], 'mirror', 'hide', 6, { focus: ['mirror'] }),
      S('EXPLAIN', 'Names of the parts', ['Incident ray (red): the ray coming in.', 'Point of incidence: where it hits.', 'Normal (dashed): a line at 90° to the mirror.', 'Reflected ray (green): the ray going out.'], 'top', 'show', 10, { focus: ['normal'] }),
      S('DEMONSTRATE', 'Watch the light bounce', ['The ray travels to the mirror…', '…hits it…', '…and bounces away.'], 'top', 'animate', 8),
      S('EXPERIMENT', 'Try it', ['Change the incident angle.', 'Rotate the mirror.', 'Add more rays, or try a rough surface.'], 'top', 'show', 10),
      observeStep('reflection', 'reflection')(p),
      S('REMEMBER', 'Remember', ['Light bounces off smooth surfaces in a predictable way.'], 'overview', 'show', 7),
    ],
    takeaway: () => 'Reflection is light bouncing off a surface. Smooth surfaces give regular reflection (clear images); rough surfaces scatter light (diffuse reflection).',
    definitions: [
      { term: 'Reflection', text: 'Bouncing back of light from a surface.' },
      { term: 'Incident ray', text: 'The ray that falls on the mirror.' },
      { term: 'Reflected ray', text: 'The ray that bounces off the mirror.' },
      { term: 'Normal', text: 'An imaginary line at 90° to the mirror at the point of incidence.' },
      { term: 'Diffuse reflection', text: 'Reflection from a rough surface: rays scatter in many directions.' },
    ],
    formulas: ['Angles are always measured from the NORMAL, not the mirror.'],
  },
  /* ----------------------------------------------------------- 3 */
  {
    id: 'laws',
    chapter: 'light',
    title: 'Laws of Reflection',
    icon: '📐',
    intro: 'Reflection always follows two simple laws. They work for every mirror — flat or curved.',
    scene: 'laws',
    defaults: { incidence: 35, elevation: 0, showNormal: true, showPlane: true, fromRight: false, mirrorRot: 0 },
    controls: [
      slider('incidence', 'Incident angle', 0, 85, 1, '°'),
      slider('elevation', 'Tilt ray out of the table', 0, 40, 1, '°', { help: 'Makes the ray 3D to test the 2nd law.' }),
      toggle('showNormal', 'Show the normal'),
      toggle('showPlane', 'Show plane of incidence'),
      select('fromRight', 'Ray direction', [
        [false, 'From left'],
        [true, 'From right'],
      ], { advanced: true }),
      slider('mirrorRot', 'Mirror rotation', -20, 20, 1, '°', { advanced: true }),
    ],
    steps: (p) => [
      S('INTRODUCE', 'A protractor experiment', ['A mirror stands on a protractor.', 'We will measure angles very carefully.'], 'overview', 'hide', 6),
      S('REVEAL', 'The normal', ['Draw a line at 90° to the mirror where the ray hits.', 'This is the NORMAL. All angles are measured from it.'], 'top', 'show', 8, { focus: ['normal'] }),
      S('EXPLAIN', 'First law', ['Angle of incidence ∠i: between incident ray and normal.', 'Angle of reflection ∠r: between reflected ray and normal.', 'First law: ∠i = ∠r.'], 'top', 'show', 9, { focus: ['angles'] }),
      S('DEMONSTRATE', 'Watch the angles', ['The ray arrives at angle i…', '…and leaves at exactly the same angle r.'], 'top', 'animate', 8),
      S('EXPERIMENT', 'Second law in 3D', ['Tilt the ray out of the table.', 'The incident ray, the normal and the reflected ray stay in ONE flat plane (the glowing sheet).', 'Rotate the camera to check.'], 'orbit', 'show', 11, { params: { elevation: 22 } }),
      observeStep('laws', 'laws')(p),
      S('REMEMBER', 'The two laws', ['1. ∠i = ∠r', '2. Incident ray, normal and reflected ray lie in the same plane.'], 'top', 'show', 8),
    ],
    takeaway: () => '1st law: angle of incidence = angle of reflection. 2nd law: the incident ray, the normal and the reflected ray all lie in the same plane.',
    definitions: [
      { term: 'Angle of incidence (∠i)', text: 'Angle between the incident ray and the normal.' },
      { term: 'Angle of reflection (∠r)', text: 'Angle between the reflected ray and the normal.' },
      { term: 'Plane of incidence', text: 'The flat sheet containing the incident ray and the normal.' },
    ],
    formulas: ['∠i = ∠r', 'r⃗ = d⃗ − 2(d⃗·n̂)n̂  (vector form)'],
  },
  /* ----------------------------------------------------------- 4 */
  {
    id: 'plane-mirror',
    chapter: 'plane',
    title: 'Plane Mirrors',
    icon: '🪞',
    intro: 'A plane mirror is a flat mirror. It makes an image that seems to be behind the mirror.',
    scene: 'plane',
    defaults: { objDist: 25, objHeight: 10, lateral: 0, mirrorAngle: 0, eyeX: 40, eyeY: -18, rays: 3, object: 'candle' },
    controls: [
      slider('objDist', 'Object distance', 5, 50, 0.5, 'cm'),
      slider('objHeight', 'Object height', 4, 16, 0.5, 'cm'),
      slider('lateral', 'Object position (sideways)', -20, 20, 0.5, 'cm'),
      slider('mirrorAngle', 'Mirror orientation', -30, 30, 1, '°'),
      slider('rays', 'Number of rays', 1, 7, 1),
      select('object', 'Object', [
        ['candle', 'Candle'],
        ['letter', 'Letter card “R”'],
      ]),
      slider('eyeX', 'Eye distance from mirror', 15, 60, 1, 'cm', { advanced: true }),
      slider('eyeY', 'Eye sideways position', -35, 35, 1, 'cm', { advanced: true }),
    ],
    steps: (p) => [
      S('INTRODUCE', 'A candle and a mirror', ['A lit candle stands in front of a flat mirror.', 'You can see a second candle "inside" the mirror.'], 'overview', 'hide', 7),
      S('REVEAL', 'Look into the mirror', ['The image looks real — but nothing is behind the glass.', 'Where does it come from?'], 'eye', 'hide', 7, { focus: ['image'] }),
      S('EXPLAIN', 'Object and image', ['Object: the real candle.', 'Image: what we see in the mirror.', 'Eye: where we look from.'], 'top', 'show', 8, { focus: ['image', 'object'] }),
      S('DEMONSTRATE', 'Follow the light', ['Rays leave the flame and hit the mirror.', 'They reflect with ∠i = ∠r.', 'One enters your eye.', 'Your brain traces it straight back — behind the mirror.'], 'top', 'animate', 10),
      S('EXPERIMENT', 'Move things around', ['Move the candle closer or further.', 'Rotate the mirror.', 'Try the letter card to see left–right swap.'], 'overview', 'show', 10),
      observeStep('plane-mirror', 'plane')(p),
      S('REMEMBER', 'Remember', ['Image distance = object distance.', 'Same size, erect, virtual, laterally inverted.'], 'overview', 'show', 8),
    ],
    takeaway: () => 'A plane mirror forms a VIRTUAL, ERECT, SAME-SIZE image, as far behind the mirror as the object is in front, with left and right swapped.',
    definitions: [
      { term: 'Plane mirror', text: 'A flat, smooth reflecting surface.' },
      { term: 'Virtual image', text: 'An image where rays only SEEM to meet. It cannot be caught on a screen.' },
      { term: 'Lateral inversion', text: 'Left appears as right in a mirror image.' },
    ],
    formulas: ['Image distance = object distance', 'm = +1'],
  },
  /* ----------------------------------------------------------- 5 */
  {
    id: 'concave-mirror',
    chapter: 'spherical',
    title: 'Concave Mirrors',
    icon: '🥄',
    intro: 'A concave mirror curves inwards, like the inside of a spoon. It brings rays of light together.',
    scene: 'bench',
    defaults: benchDefaults('concave', { fan: 3 }),
    controls: [...objectControls(), ...focalControls(), slider('fan', 'Number of light rays', 0, 9, 1), toggle('atInfinity', 'Object very far away (∞)'), ...ruleControls(), ...commonAdvanced],
    presets: concavePresets,
    steps: (p) => [
      S('INTRODUCE', 'The inside of a spoon', ['Look into the inside of a steel spoon.', 'Your face looks upside down!', 'The surface curves inwards, like a cave: CON-CAVE.'], 'spoon', 'hide', 7, { focus: ['spoon'] }),
      S('REVEAL', 'A piece of a hollow sphere', ['Lab concave mirrors are cut from a hollow shiny sphere.', 'The shiny side faces the inside of the sphere.'], 'mirror', 'hide', 7, { focus: ['mirror'] }),
      S('EXPLAIN', 'Important points', ['P – pole, the centre of the mirror.', 'F – principal focus (yellow).', 'C – centre of curvature.', 'Blue line – principal axis.'], 'side', 'hide', 9, { focus: ['P', 'F', 'C'] }),
      S('DEMONSTRATE', 'Rays from the object', ['Light leaves the tip of the arrow.', 'The mirror turns each ray inwards.', 'They converge and meet: an image forms.'], 'side', 'animate', 9),
      S('EXPERIMENT', 'Move the object', ['Drag the object or use the slider.', 'Try the six preset positions.', 'Change the focal length.'], 'side', 'show', 12),
      observeStep('concave-mirror', 'bench')(p),
      S('REMEMBER', 'Remember', ['Concave = converging mirror.'], 'side', 'show', 8),
    ],
    takeaway: () => 'A concave mirror is a CONVERGING mirror. It can make real, inverted images — or a magnified virtual image when the object is very close (inside F).',
    definitions: [
      { term: 'Concave mirror', text: 'Spherical mirror whose reflecting surface curves inwards (towards C).' },
      { term: 'Converging', text: 'Bending rays so that they come together.' },
      { term: 'Pole (P)', text: 'Centre of the mirror surface.' },
      { term: 'Principal focus (F)', text: 'Point where rays parallel to the axis meet after reflection.' },
    ],
    formulas: ['1/v + 1/u = 1/f', 'm = hᵢ/hₒ = −v/u', 'f < 0 for concave (Cartesian convention)'],
  },
  /* ----------------------------------------------------------- 6 */
  {
    id: 'convex-mirror',
    chapter: 'spherical',
    title: 'Convex Mirrors',
    icon: '🔵',
    intro: 'A convex mirror bulges outwards, like the back of a spoon. It spreads rays of light apart.',
    scene: 'bench',
    defaults: benchDefaults('convex', { fan: 3 }),
    controls: [...objectControls(), ...focalControls(), slider('fan', 'Ray count', 0, 9, 1), toggle('atInfinity', 'Object very far away (∞)'), ...ruleControls(), ...commonAdvanced],
    presets: convexPresets,
    steps: (p) => [
      S('INTRODUCE', 'The back of a spoon', ['Turn the spoon around.', 'Your face is upright, but small.', 'This surface bulges outwards: CONVEX.'], 'spoon', 'hide', 7, { focus: ['spoon'] }),
      S('REVEAL', 'Outside of a sphere', ['A convex mirror is cut from a sphere too…', '…but the shiny side is on the OUTSIDE.'], 'mirror', 'hide', 7, { focus: ['mirror'] }),
      S('EXPLAIN', 'F and C are behind', ['P – pole.', 'F and C are BEHIND the mirror.', 'So f is positive in our sign convention.'], 'side', 'hide', 8, { focus: ['P', 'F', 'C'] }),
      S('DEMONSTRATE', 'Rays spread out', ['Rays from the object hit the bulging surface.', 'They are turned outwards: they diverge.', 'Traced back, they meet behind the mirror.'], 'side', 'animate', 9),
      S('EXPERIMENT', 'Move the object', ['Bring the object closer: the image grows.', 'Move it far away: the image shrinks towards F.'], 'side', 'show', 12),
      observeStep('convex-mirror', 'bench')(p),
      S('REMEMBER', 'Remember', ['Convex = diverging mirror.'], 'side', 'show', 8),
    ],
    takeaway: () => 'A convex mirror is a DIVERGING mirror. It ALWAYS forms a virtual, erect, diminished image between P and F — and it shows a wide view.',
    definitions: [
      { term: 'Convex mirror', text: 'Spherical mirror whose reflecting surface bulges outwards.' },
      { term: 'Diverging', text: 'Spreading rays apart.' },
      { term: 'Virtual focus', text: 'The point behind the mirror from which reflected rays seem to come.' },
    ],
    formulas: ['1/v + 1/u = 1/f', 'f > 0 for convex', 'm = −v/u (always between 0 and 1)'],
  },
  /* ----------------------------------------------------------- 7 */
  {
    id: 'parts',
    chapter: 'spherical',
    title: 'Parts of Spherical Mirrors',
    icon: '🧩',
    intro: 'Every spherical mirror has the same named parts: pole, centre of curvature, radius, principal axis, aperture and focus.',
    scene: 'parts',
    defaults: { kind: 'concave', R: 30, aperture: 12, showSphere: true, showNormals: false },
    controls: [
      select('kind', 'Mirror', [
        ['concave', 'Concave'],
        ['convex', 'Convex'],
      ]),
      slider('R', 'Radius of the sphere', 20, 60, 1, 'cm'),
      slider('aperture', 'Half-aperture (mirror size)', 4, 18, 0.5, 'cm'),
      toggle('showSphere', 'Show the whole sphere'),
      toggle('showNormals', 'Show normals through C', { advanced: true }),
    ],
    steps: (p) => [
      S('INTRODUCE', 'A hollow glass sphere', ['Imagine a hollow, shiny glass ball.', 'Cut a small piece from it…'], 'sphere', 'hide', 7, { focus: ['sphere'] }),
      S('REVEAL', 'The cut piece is the mirror', ['That piece is a spherical mirror.', str(p, 'kind', 'concave') === 'concave' ? 'Silver the outside → the inside reflects → concave.' : 'Silver the inside → the outside reflects → convex.'], 'mirror', 'hide', 8, { focus: ['mirror'] }),
      S('EXPLAIN', 'Name the parts', ['P – Pole: centre of the mirror.', 'C – Centre of curvature: centre of the sphere.', 'R – Radius of curvature.', 'Principal axis – line through P and C.', 'Aperture – width of the mirror.'], 'side', 'hide', 11, { focus: ['P', 'C', 'axis'] }),
      S('DEMONSTRATE', 'Where is F?', ['Halfway between P and C lies F, the focus.', 'We will meet it in the next topic.'], 'side', 'show', 7, { focus: ['F'] }),
      S('EXPERIMENT', 'Change the sphere', ['Make the sphere bigger: R grows, the mirror flattens.', 'Change the aperture.', 'Switch between concave and convex.'], 'side', 'show', 10),
      observeStep('parts', 'parts')(p),
      S('REMEMBER', 'Remember', ['P, C, R, F, principal axis, aperture.'], 'side', 'show', 8),
    ],
    takeaway: () => 'A spherical mirror is part of a sphere. Its pole P, centre of curvature C, radius R and principal axis define where every ray goes.',
    definitions: [
      { term: 'Pole (P)', text: 'Centre of the reflecting surface.' },
      { term: 'Centre of curvature (C)', text: 'Centre of the sphere the mirror is part of.' },
      { term: 'Radius of curvature (R)', text: 'Radius of that sphere = distance PC.' },
      { term: 'Principal axis', text: 'Straight line through P and C.' },
      { term: 'Aperture', text: 'Diameter of the reflecting surface.' },
    ],
    formulas: ['R = PC', 'f = R/2'],
  },
  /* ----------------------------------------------------------- 8 */
  {
    id: 'focus',
    chapter: 'spherical',
    title: 'Principal Focus & Focal Length',
    icon: '🎯',
    intro: 'Rays arriving parallel to the axis all meet (or seem to meet) at one point: the principal focus F.',
    scene: 'focus',
    defaults: { kind: 'concave', focal: 15, R: 30, count: 7, angle: 0, exact: false, aperture: 12 },
    controls: [
      select('kind', 'Mirror', [
        ['concave', 'Concave'],
        ['convex', 'Convex'],
      ]),
      ...focalControls(),
      slider('count', 'Number of parallel rays', 1, 13, 1),
      slider('angle', 'Ray direction (tilt)', -12, 12, 0.5, '°'),
      toggle('exact', 'Exact sphere (show aberration)', { advanced: true }),
      slider('aperture', 'Mirror size (half-aperture)', 4, 18, 0.5, 'cm', { advanced: true }),
    ],
    steps: (p) => [
      S('INTRODUCE', 'Sunlight on a mirror', ['The Sun is very far away.', 'Its rays reach us parallel to each other.'], 'overview', 'hide', 6),
      S('REVEAL', 'Parallel rays', ['A bundle of rays, all parallel to the principal axis.'], 'side', 'animate', 7),
      S('EXPLAIN', 'Principal focus', [str(p, 'kind', 'concave') === 'concave' ? 'After reflection they all pass through ONE point: F.' : 'After reflection they spread out, as if coming from ONE point behind: F.', 'Focal length f = distance PF.'], 'side', 'show', 9, { focus: ['F'] }),
      S('DEMONSTRATE', 'Watch them focus', ['Each ray hits the mirror…', '…and heads to F.'], 'focus', 'animate', 8),
      S('EXPERIMENT', 'Change f, R and tilt', ['Change f — R changes too (R = 2f).', 'Tilt the rays: they focus on the focal plane.', 'Advanced: try the exact sphere.'], 'side', 'show', 12),
      observeStep('focus', 'focus')(p),
      S('REMEMBER', 'Remember', ['Parallel rays → F.', 'R = 2f.'], 'side', 'show', 7),
    ],
    takeaway: () => 'Rays parallel to the principal axis meet at (concave) or appear to diverge from (convex) the principal focus F. Focal length f = PF = R/2.',
    definitions: [
      { term: 'Principal focus (F)', text: 'Point where rays parallel to the axis meet, or appear to come from, after reflection.' },
      { term: 'Focal length (f)', text: 'Distance between the pole P and the focus F.' },
      { term: 'Focal plane', text: 'Plane through F, perpendicular to the axis, where tilted parallel rays focus.' },
      { term: 'Spherical aberration', text: 'Rays far from the axis focus slightly closer to the mirror.' },
    ],
    formulas: ['f = R / 2', 'R = 2f'],
  },
  /* ----------------------------------------------------------- 9 */
  {
    id: 'radius',
    chapter: 'spherical',
    title: 'Radius of Curvature',
    icon: '⭕',
    intro: 'The radius of curvature R is the radius of the sphere the mirror came from. Every normal to the mirror passes through C.',
    scene: 'radius',
    defaults: { kind: 'concave', R: 30, count: 5, aperture: 12, showSphere: true },
    controls: [
      select('kind', 'Mirror', [
        ['concave', 'Concave'],
        ['convex', 'Convex'],
      ]),
      slider('R', 'Radius of curvature |R|', 16, 60, 1, 'cm'),
      slider('count', 'Number of rays along normals', 1, 11, 1),
      toggle('showSphere', 'Show the sphere'),
      slider('aperture', 'Half-aperture', 4, 18, 0.5, 'cm', { advanced: true }),
    ],
    steps: (p) => [
      S('INTRODUCE', 'The sphere behind the mirror', ['Every spherical mirror belongs to a sphere.'], 'sphere', 'hide', 6, { focus: ['sphere'] }),
      S('REVEAL', 'Its centre is C', ['The centre of that sphere is C.', 'Its radius is R.'], 'side', 'hide', 7, { focus: ['C'] }),
      S('EXPLAIN', 'Normals point to C', ['A radius always meets a sphere at 90°.', 'So the line from C to any point on the mirror is the NORMAL there.'], 'side', 'show', 9),
      S('DEMONSTRATE', 'Rays through C bounce straight back', ['A ray along a normal has ∠i = 0°.', 'So ∠r = 0°: it returns along itself.'], 'side', 'animate', 9),
      S('EXPERIMENT', 'Try it', ['Change R — the mirror gets flatter or more curved.', 'Add more rays.'], 'side', 'show', 10),
      observeStep('radius', 'radius')(p),
      S('REMEMBER', 'Remember', ['All normals pass through C.', 'R = 2f'], 'side', 'show', 7),
    ],
    takeaway: () => 'R is the radius of the mirror’s sphere. Every normal passes through C, so a ray through C reflects straight back. R = 2f.',
    definitions: [
      { term: 'Radius of curvature (R)', text: 'Distance from P to C.' },
      { term: 'Normal at a point', text: 'For a spherical mirror it is the line joining that point to C.' },
    ],
    formulas: ['R = 2f', 'Bigger R → flatter mirror → longer f'],
  },
  /* ----------------------------------------------------------- 10 */
  {
    id: 'ray-rules',
    chapter: 'images',
    title: 'Rules of Ray Diagrams',
    icon: '✏️',
    intro: 'To find an image we only need two rays from the top of the object. Four special rays are easy to draw.',
    scene: 'bench',
    defaults: benchDefaults('concave', { r1: true, r2: false, r3: false, r4: false, u: 40 }),
    controls: [
      select('kind', 'Mirror', [
        ['concave', 'Concave'],
        ['convex', 'Convex'],
        ['plane', 'Plane'],
      ]),
      ...objectControls(),
      ...ruleControls(false),
      toggle('showAxis', 'Show principal axis'),
      toggle('showPoints', 'Show C, F and P'),
      toggle('showVirtual', 'Show virtual extensions'),
      toggle('showImage', 'Show the image'),
      ...focalControls().map((c) => ({ ...c, advanced: true })),
      ...commonAdvanced,
    ],
    steps: (p) => [
      S('INTRODUCE', 'Drawing on paper', ['Scientists find images with a few simple rays.'], 'side', 'hide', 5),
      S('DEMONSTRATE', 'Rule 1', ['A ray parallel to the axis…', '…reflects through F (concave) or as if from F (convex).'], 'side', 'animate', 9, { params: { r1: true, r2: false, r3: false, r4: false } }),
      S('DEMONSTRATE', 'Rule 2', ['A ray through F (or aimed at F)…', '…reflects parallel to the axis.'], 'side', 'animate', 9, { params: { r1: false, r2: true, r3: false, r4: false } }),
      S('DEMONSTRATE', 'Rule 3', ['A ray through C (or aimed at C)…', '…hits the mirror along a normal and comes straight back.'], 'side', 'animate', 9, { params: { r1: false, r2: false, r3: true, r4: false } }),
      S('DEMONSTRATE', 'Rule 4', ['A ray striking the pole P…', '…reflects at an equal angle on the other side of the axis.'], 'side', 'animate', 9, { params: { r1: false, r2: false, r3: false, r4: true } }),
      S('EXPLAIN', 'Two rays are enough', ['Where any two reflected rays meet is the image of the tip.', 'If they spread apart, extend them backwards (purple).'], 'side', 'animate', 9, { params: { r1: true, r2: true, r3: true, r4: true } }),
      S('EXPERIMENT', 'Build your own', ['Switch rays on and off.', 'Change the mirror and move the object.'], 'side', 'show', 12),
      observeStep('ray-rules', 'bench')(p),
      S('REMEMBER', 'Remember', ['Parallel → F · F → parallel · C → back · P → equal angle.'], 'side', 'show', 8),
    ],
    takeaway: () => 'Parallel → through F. Through F → parallel. Through C → straight back. At P → equal angles. Any two of these locate the image.',
    definitions: [
      { term: 'Principal rays', text: 'The four special rays whose reflected paths we know without measuring.' },
      { term: 'Virtual extension', text: 'A dashed backward continuation of a reflected ray.' },
    ],
    formulas: ['Image = intersection of any two reflected rays (or their extensions)'],
  },
  /* ----------------------------------------------------------- 11 */
  {
    id: 'concave-images',
    chapter: 'images',
    title: 'Concave Mirror Image Formation',
    icon: '🔍',
    intro: 'Where the image forms — and what it looks like — depends on where the object is. There are six standard cases.',
    scene: 'bench',
    defaults: benchDefaults('concave'),
    controls: [...objectControls(), ...focalControls(), toggle('atInfinity', 'Object at infinity'), slider('fan', 'Extra light rays', 0, 9, 1, '', { advanced: true }), ...ruleControls(), ...commonAdvanced],
    presets: concavePresets,
    steps: (p) => {
      const pre = concavePresets(p);
      const tour = pre.map((pr, i) =>
        S('DEMONSTRATE', `Case ${i + 1}: object ${pr.label.charAt(0).toLowerCase() + pr.label.slice(1)}`, caseText(i), i === 0 || i === 4 ? 'wide' : 'side', 'animate', 9, { params: pr.params }),
      );
      return [
        S('INTRODUCE', 'Six object positions', ['We will move an object along the bench.', 'Watch the image move, grow, shrink and flip.'], 'wide', 'hide', 6),
        S('EXPLAIN', 'Landmarks: C and F', ['C is at 2f. F is at f.', 'They split the bench into zones.'], 'side', 'hide', 7, { focus: ['F', 'C'] }),
        ...tour,
        S('EXPERIMENT', 'Explore freely', ['Use the six preset buttons.', 'Or drag the object slowly from far to near.'], 'side', 'show', 12),
        observeStep('concave-images', 'bench', 'Live result')(p),
        S('REMEMBER', 'The big pattern', ['Object moves towards F → real image moves away and grows.', 'Inside F → virtual, erect, magnified.'], 'side', 'show', 9),
      ];
    },
    takeaway: () => 'Beyond F: real & inverted (bigger as the object nears F). At F: image at infinity. Inside F: virtual, erect & magnified.',
    definitions: [
      { term: 'Real image', text: 'Formed where reflected rays actually meet. Can be caught on a screen. Always inverted.' },
      { term: 'Virtual image', text: 'Formed where rays only appear to meet. Cannot be caught on a screen. Erect.' },
    ],
    formulas: ['1/v + 1/u = 1/f', 'm = −v/u'],
  },
  /* ----------------------------------------------------------- 12 */
  {
    id: 'convex-images',
    chapter: 'images',
    title: 'Convex Mirror Image Formation',
    icon: '🔭',
    intro: 'A convex mirror has only two cases — and the image is always virtual, erect and smaller.',
    scene: 'bench',
    defaults: benchDefaults('convex'),
    controls: [...objectControls(), ...focalControls(), toggle('atInfinity', 'Object at infinity'), slider('fan', 'Ray count', 0, 9, 1), ...ruleControls(), ...commonAdvanced],
    presets: convexPresets,
    steps: (p) => [
      S('INTRODUCE', 'Two cases only', ['Object at infinity, or anywhere in front of the mirror.'], 'wide', 'hide', 6),
      S('DEMONSTRATE', 'Object at infinity', ['Parallel rays spread out after reflection.', 'They appear to come from F.', 'Image: at F, point-sized, virtual, erect.'], 'side', 'animate', 9, { params: { atInfinity: true } }),
      S('DEMONSTRATE', 'Object far away', ['Image is small and close to F.'], 'side', 'animate', 9, { params: { atInfinity: false, u: Math.round(num(p, 'focal', 15) * 5) } }),
      S('DEMONSTRATE', 'Object close', ['Image grows and moves towards P.', 'It never becomes bigger than the object.'], 'side', 'animate', 9, { params: { atInfinity: false, u: Math.round(num(p, 'focal', 15) * 0.6) } }),
      S('EXPERIMENT', 'Explore', ['Move the object.', 'Change f.'], 'side', 'show', 12),
      observeStep('convex-images', 'bench', 'Live result')(p),
      S('REMEMBER', 'Remember', ['Convex: always virtual, erect, diminished, between P and F.'], 'side', 'show', 8),
    ],
    takeaway: () => 'Convex mirror: image is ALWAYS virtual, erect, diminished and between P and F — wherever the object is.',
    definitions: [{ term: 'Diminished', text: 'Smaller than the object (|m| < 1).' }],
    formulas: ['1/v + 1/u = 1/f  (f > 0)', '0 < m < 1'],
  },
  /* ----------------------------------------------------------- 13 */
  {
    id: 'real-virtual',
    chapter: 'images',
    title: 'Real and Virtual Images',
    icon: '🎞️',
    intro: 'A real image can be caught on a screen. A virtual image cannot — you can only see it by looking into the mirror.',
    scene: 'screen',
    defaults: benchDefaults('concave', { screen: 30, u: 45, fan: 5, objectType: 'candle', r1: true, r2: true, r3: false }),
    controls: [
      select('kind', 'Mirror', [
        ['concave', 'Concave'],
        ['convex', 'Convex'],
        ['plane', 'Plane'],
      ]),
      ...objectControls(),
      slider('screen', 'Screen distance', 2, 100, 0.5, 'cm', { help: 'Drag the screen in 3D too.' }),
      ...focalControls().map((c) => ({ ...c, advanced: true })),
      slider('fan', 'Light rays', 0, 9, 1, '', { advanced: true }),
      ...commonAdvanced,
    ],
    steps: (p) => [
      S('INTRODUCE', 'Candle, mirror, screen', ['A candle, a concave mirror and a white screen on an optical bench.'], 'wide', 'hide', 6),
      S('REVEAL', 'Look at the screen', ['A patch of light falls on it.', 'Is it a sharp picture of the candle?'], 'screen', 'show', 7, { focus: ['screen'] }),
      S('EXPLAIN', 'Real images need real rays', ['A screen shows an image only where rays REALLY meet.'], 'side', 'show', 8),
      S('DEMONSTRATE', 'Find the sharp position', ['The screen slides to where the rays cross…', '…and a sharp, upside-down candle appears.'], 'side', 'animate', 10, { params: { screen: Math.round(Math.abs(compute('screen', p, 'real-virtual').bench?.sol.v ?? 30) * 2) / 2 } }),
      S('EXPERIMENT', 'Try a virtual image', ['Move the candle inside F, or choose the convex mirror.', 'Slide the screen anywhere: no image!'], 'side', 'show', 12),
      observeStep('real-virtual', 'screen')(p),
      S('REMEMBER', 'Remember', ['Real: rays meet, screen works, inverted.', 'Virtual: rays only seem to meet, no screen image, erect.'], 'side', 'show', 9),
    ],
    takeaway: () => 'Real image: reflected rays truly meet → can be caught on a screen → inverted. Virtual image: rays only seem to meet → cannot be caught on a screen → erect.',
    definitions: [
      { term: 'Real image', text: 'Formed by actual intersection of reflected rays.' },
      { term: 'Virtual image', text: 'Formed by the backward extensions of reflected rays.' },
      { term: 'Optical bench', text: 'A rail with a scale for placing optical parts accurately.' },
    ],
    formulas: ['v < 0 → real (in front)', 'v > 0 → virtual (behind)'],
  },
  /* ----------------------------------------------------------- 14 */
  {
    id: 'magnification',
    chapter: 'images',
    title: 'Magnification',
    icon: '🔎',
    intro: 'Magnification m tells us how many times bigger the image is — and whether it is upside down.',
    scene: 'bench',
    defaults: benchDefaults('concave', { u: 22 }),
    controls: [
      select('kind', 'Mirror', [
        ['concave', 'Concave'],
        ['convex', 'Convex'],
        ['plane', 'Plane'],
      ]),
      ...objectControls(),
      ...focalControls(),
      ...ruleControls(),
      ...commonAdvanced,
    ],
    presets: concavePresets,
    steps: (p) => [
      S('INTRODUCE', 'Bigger or smaller?', ['Images can be bigger, smaller or the same size as the object.'], 'side', 'hide', 6),
      S('EXPLAIN', 'Measure the heights', ['hₒ = object height (blue).', 'hᵢ = image height.', 'm = hᵢ / hₒ'], 'side', 'show', 9, { focus: ['heights'] }),
      S('DEMONSTRATE', 'The sign tells the orientation', ['m negative → inverted (real).', 'm positive → erect (virtual).', '|m| > 1 → magnified. |m| < 1 → diminished.'], 'side', 'animate', 9),
      S('EXPERIMENT', 'Watch the graph', ['Move the object and follow the dot on the m–u graph.'], 'side', 'show', 12),
      observeStep('magnification', 'bench')(p),
      S('REMEMBER', 'Remember', ['m = hᵢ/hₒ = −v/u'], 'side', 'show', 8),
    ],
    takeaway: () => 'm = hᵢ/hₒ = −v/u. Negative m → real & inverted. Positive m → virtual & erect. |m| > 1 magnified, |m| < 1 diminished.',
    definitions: [
      { term: 'Magnification (m)', text: 'Ratio of image height to object height.' },
      { term: 'hₒ / hᵢ', text: 'Object height / image height (positive upwards).' },
    ],
    formulas: ['m = hᵢ / hₒ', 'm = −v / u'],
  },
  /* ----------------------------------------------------------- 15 */
  {
    id: 'applications',
    chapter: 'practice',
    title: 'Practical Applications',
    icon: '🚗',
    intro: 'Mirrors are everywhere: in bathrooms, clinics, cars, shops, torches and even solar cookers.',
    scene: 'apps',
    defaults: { app: 'shaving', faceDist: 15, toothDist: 3.5, carDist: 60, personDist: 50, compare: 'convex', showFov: true, bulbOffset: 0, beam: 'high', sunAngle: 0, rays: 9 },
    controls: [
      { key: 'app', label: 'Application', type: 'select', options: APPS.map((a) => ({ value: a.id, label: a.label })) },
      slider('faceDist', 'Face distance from mirror', 5, 45, 0.5, 'cm', { visibleIf: (p) => p.app === 'shaving' }),
      slider('toothDist', 'Tooth distance from mirror', 1, 10, 0.1, 'cm', { visibleIf: (p) => p.app === 'dentist' }),
      slider('carDist', 'Car behind you', 15, 100, 1, 'cm (model)', { visibleIf: (p) => p.app === 'rearview' }),
      slider('personDist', 'Person in the aisle', 15, 100, 1, 'cm (model)', { visibleIf: (p) => p.app === 'security' }),
      select('compare', 'Mirror used', [
        ['convex', 'Convex'],
        ['plane', 'Plane (compare)'],
      ], { visibleIf: (p) => p.app === 'rearview' || p.app === 'security' }),
      toggle('showFov', 'Show field of view', { visibleIf: (p) => p.app === 'rearview' || p.app === 'security' }),
      slider('bulbOffset', 'Bulb position from F', -2.5, 2.5, 0.1, 'cm', { visibleIf: (p) => p.app === 'torch' }),
      select('beam', 'Beam', [
        ['high', 'High beam'],
        ['low', 'Low (dipped)'],
      ], { visibleIf: (p) => p.app === 'headlight' }),
      slider('sunAngle', 'Sun direction', -12, 12, 0.5, '°', { visibleIf: (p) => p.app === 'solar' }),
      slider('rays', 'Number of rays', 3, 15, 1, '', { visibleIf: (p) => ['torch', 'headlight', 'solar'].includes(String(p.app)) }),
    ],
    steps: (p) => {
      const a = appText(str(p, 'app', 'shaving'));
      return [
        S('INTRODUCE', a.title, a.intro, 'app', 'hide', 7, { focus: ['app'] }),
        S('REVEAL', 'Which mirror?', a.which, 'appmirror', 'hide', 7, { focus: ['mirror'] }),
        S('EXPLAIN', 'Zoom into the mirror', a.zoom, 'side', 'hide', 7, { focus: ['mirror', 'F'] }),
        S('DEMONSTRATE', 'Reveal the rays', a.rays, 'side', 'animate', 9),
        S('EXPERIMENT', 'Try it', a.try, 'side', 'show', 11),
        observeStep('applications', 'apps')(p),
        S('REMEMBER', 'Why this mirror?', a.why, 'app', 'show', 9),
      ];
    },
    takeaway: (p) => appText(str(p, 'app', 'shaving')).why.join(' '),
    definitions: [
      { term: 'Field of view', text: 'How much of the surroundings you can see in the mirror.' },
      { term: 'Reflector', text: 'A concave mirror behind a lamp that sends light forward as a beam.' },
    ],
    formulas: ['Source at F → parallel beam', 'Object inside F of a concave mirror → magnified erect image'],
  },
  /* ----------------------------------------------------------- 16 */
  {
    id: 'experiments',
    chapter: 'practice',
    title: 'Experiments and Challenges',
    icon: '🧪',
    intro: 'Put it all together. Do real lab experiments, predict before you look, and test yourself.',
    scene: 'experiments',
    defaults: { exp: 'focal', xkind: 'concave', xfocal: 15, xu: 45, xho: 4, xscreen: 30, xinf: false, revealed: false, r1: true, r2: false, r3: false, r4: false, xsource: 'candle', xscreenOn: true },
    controls: [{ key: 'exp', label: 'Choose an experiment', type: 'select', options: EXPERIMENTS.map((e) => ({ value: e.id, label: e.label })) }],
    steps: () => [
      S('INTRODUCE', 'Your lab bench', ['Choose an experiment from the list.', 'Each one has a task and a check.'], 'wide', 'show', 6),
      S('EXPERIMENT', 'Do the experiment', ['Follow the task in the panel.', 'Drag equipment along the bench.', 'Press “Check” when you are ready.'], 'side', 'show', 600),
      S('DEMONSTRATE', 'The answer, with real rays', ['Watch the rays leave the object…', '…reflect from the mirror…', '…and form the image.'], 'side', 'animate', 600),
    ],
    takeaway: () => 'Scientists predict, test and measure. Use the mirror formula to predict — then check with real rays.',
    definitions: [
      { term: 'Focal length by distant object', text: 'A sharp image of a far-away object forms at F, so screen distance = f.' },
    ],
    formulas: ['1/v + 1/u = 1/f', 'm = −v/u'],
  },
];

function caseText(i: number): string[] {
  return [
    ['Rays from a very distant object arrive parallel.', 'They meet at F.', 'Image: at F, tiny, real, inverted.'],
    ['Object beyond C.', 'Image forms between F and C.', 'Real, inverted, diminished.'],
    ['Object at C.', 'Image forms at C too.', 'Real, inverted, same size.'],
    ['Object between C and F.', 'Image forms beyond C.', 'Real, inverted, magnified.'],
    ['Object at F.', 'Reflected rays come out parallel.', 'Image at infinity, highly magnified.'],
    ['Object between F and P.', 'Reflected rays diverge.', 'Virtual, erect, magnified — behind the mirror.'],
  ][i];
}

export function appText(app: string) {
  const t: Record<string, { title: string; intro: string[]; which: string[]; zoom: string[]; rays: string[]; try: string[]; why: string[] }> = {
    shaving: {
      title: 'A shaving / make-up mirror',
      intro: ['A small round mirror on a stand.', 'Bring your face close and it looks BIGGER.'],
      which: ['It is a CONCAVE mirror with a long focal length.'],
      zoom: ['Your face sits between P and F.'],
      rays: ['Rays from the face spread out after reflection.', 'Traced back, they meet behind the mirror: a big, upright image.'],
      try: ['Move your face away from the mirror.', 'Go past F and the image flips!'],
      why: ['Concave mirror + face inside F → an enlarged, erect image, so you can see fine details.'],
    },
    dentist: {
      title: "A dentist's mirror",
      intro: ['A tiny mirror on a long handle.', 'Dentists use it to look at the backs of teeth.'],
      which: ['It is a small CONCAVE mirror.'],
      zoom: ['The tooth is very close — inside F.'],
      rays: ['Reflected rays diverge.', 'Their extensions form an enlarged, erect image of the tooth.'],
      try: ['Move the tooth closer and further.'],
      why: ['Concave mirror with the tooth inside F → a magnified, upright view of hard-to-see places.'],
    },
    rearview: {
      title: 'A car rear-view (side) mirror',
      intro: ['Drivers need to see the traffic behind them.'],
      which: ['Side mirrors are CONVEX mirrors.'],
      zoom: ['The glass bulges outwards slightly.'],
      rays: ['Rays from the car behind diverge after reflection.', 'The image is upright and smaller.', 'The two edge rays show how wide the view is.'],
      try: ['Switch to a plane mirror and compare the field of view.', 'Move the car closer.'],
      why: ['Convex mirrors always give an erect image and a much wider field of view — “Objects in mirror are closer than they appear”.'],
    },
    security: {
      title: 'A shop security mirror',
      intro: ['A big dome mirror high on the wall of a shop.'],
      which: ['It is a large CONVEX mirror.'],
      zoom: ['Its strong curve lets it “see” round corners.'],
      rays: ['Rays from a whole aisle reach the shopkeeper’s eye.'],
      try: ['Compare with a plane mirror of the same size.'],
      why: ['Convex mirrors cover a very wide area in one small, upright image.'],
    },
    torch: {
      title: 'A torch',
      intro: ['Unscrew a torch: behind the bulb is a shiny bowl.'],
      which: ['The bowl is a CONCAVE reflector.'],
      zoom: ['The bulb sits at the focus F.'],
      rays: ['Rays from the bulb hit the reflector…', '…and come out parallel: a strong beam.'],
      try: ['Move the bulb off F and watch the beam change.'],
      why: ['A source at F of a concave mirror gives a parallel beam that travels far.'],
    },
    headlight: {
      title: 'Car headlights',
      intro: ['Headlights must light up the road far ahead.'],
      which: ['Each lamp has a CONCAVE reflector.'],
      zoom: ['The main filament is at F.'],
      rays: ['Rays leave parallel: a long-reaching high beam.'],
      try: ['Switch to low beam: the filament sits just above F, so the beam dips down.'],
      why: ['Concave reflectors turn a small lamp into a powerful parallel beam; moving the lamp slightly off F aims it.'],
    },
    solar: {
      title: 'A solar cooker',
      intro: ['A large shiny dish pointing at the Sun.'],
      which: ['It is a big CONCAVE mirror.'],
      zoom: ['The cooking pot is placed at F.'],
      rays: ['Parallel sunlight reflects to one hot spot: F.'],
      try: ['Change the Sun’s direction — the hot spot moves off the pot!'],
      why: ['A concave mirror collects sunlight over a large area and concentrates it at F to make heat.'],
    },
  };
  return t[app] ?? t.shaving;
}

export const topicById = (id: string) => TOPICS.find((t) => t.id === id) ?? TOPICS[0];
export const topicIndex = (id: string) => TOPICS.findIndex((t) => t.id === id);
export const paramsFor = (t: TopicDef, stored?: Params): Params => ({ ...t.defaults, ...(stored ?? {}) });

export { fmt, bool };
