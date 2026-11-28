/** Equipment library entries. `drop` = what happens when it is dragged into the lab bench. */
export interface EquipmentInfo {
  id: string;
  name: string;
  kind: string;
  description: string[];
  usedIn: string[];
  drop?: Record<string, string | number | boolean>;
}

export const EQUIPMENT: EquipmentInfo[] = [
  {
    id: 'concave-mirror',
    name: 'Concave mirror',
    kind: 'Mirror',
    description: ['A piece of a hollow sphere, silvered on the outside so the INSIDE reflects.', 'Converges light. Focal length is half the radius of curvature.'],
    usedIn: ['concave-mirror', 'concave-images', 'focus'],
    drop: { xkind: 'concave' },
  },
  {
    id: 'convex-mirror',
    name: 'Convex mirror',
    kind: 'Mirror',
    description: ['Silvered on the inside so the OUTSIDE bulging surface reflects.', 'Diverges light; always gives small, upright, virtual images.'],
    usedIn: ['convex-mirror', 'convex-images'],
    drop: { xkind: 'convex' },
  },
  {
    id: 'plane-mirror',
    name: 'Plane mirror',
    kind: 'Mirror',
    description: ['A flat sheet of glass with a thin silver coating behind it.', 'Forms same-size, upright, virtual images.'],
    usedIn: ['plane-mirror', 'reflection', 'laws'],
    drop: { xkind: 'plane' },
  },
  {
    id: 'optical-bench',
    name: 'Optical bench',
    kind: 'Apparatus',
    description: ['A straight metal rail with a centimetre scale.', 'Mirrors, objects and screens slide along it on riders so distances can be read accurately.'],
    usedIn: ['real-virtual', 'experiments'],
  },
  {
    id: 'ray-box',
    name: 'Ray box',
    kind: 'Light source',
    description: ['A lamp in a box with a narrow slit.', 'It produces thin, straight rays — perfect for studying reflection on paper.'],
    usedIn: ['reflection'],
  },
  {
    id: 'torch',
    name: 'Torch',
    kind: 'Light source',
    description: ['A bulb at the focus of a small concave reflector.', 'Sends out a strong, nearly parallel beam.'],
    usedIn: ['intro-light', 'applications'],
  },
  {
    id: 'candle',
    name: 'Candle',
    kind: 'Object / source',
    description: ['A bright, upright object — easy to see whether its image is inverted.', 'Used as the object on an optical bench.'],
    usedIn: ['plane-mirror', 'real-virtual'],
    drop: { xsource: 'candle' },
  },
  {
    id: 'led',
    name: 'LED arrow source',
    kind: 'Object / source',
    description: ['A glowing arrow made of LEDs.', 'The arrow shape makes it obvious when an image is upside down.'],
    usedIn: ['concave-images', 'convex-images'],
    drop: { xsource: 'arrow' },
  },
  {
    id: 'screen',
    name: 'Projection screen',
    kind: 'Apparatus',
    description: ['A white card on a stand.', 'Catches REAL images. A virtual image never appears on it.'],
    usedIn: ['real-virtual', 'experiments'],
    drop: { xscreenOn: true },
  },
  {
    id: 'stand',
    name: 'Mirror stand',
    kind: 'Apparatus',
    description: ['Holds a mirror upright and steady at the right height.'],
    usedIn: ['plane-mirror'],
  },
  {
    id: 'ruler',
    name: 'Measuring ruler',
    kind: 'Measuring tool',
    description: ['Measures object and image distances in centimetres and millimetres.'],
    usedIn: ['plane-mirror', 'experiments'],
  },
  {
    id: 'protractor',
    name: 'Protractor',
    kind: 'Measuring tool',
    description: ['Measures the angles of incidence and reflection from the normal.'],
    usedIn: ['laws', 'reflection'],
  },
  {
    id: 'spoon',
    name: 'Steel spoon',
    kind: 'Everyday mirror',
    description: ['Inside of the bowl = concave mirror (image upside down when far).', 'Back of the bowl = convex mirror (small, upright image).'],
    usedIn: ['concave-mirror', 'convex-mirror'],
  },
  {
    id: 'dentist',
    name: "Dentist's mirror",
    kind: 'Everyday mirror',
    description: ['A tiny concave mirror on a long handle.', 'Shows an enlarged, upright view of teeth.'],
    usedIn: ['applications'],
  },
  {
    id: 'shaving',
    name: 'Shaving mirror',
    kind: 'Everyday mirror',
    description: ['A concave mirror with a long focal length.', 'Your face, inside F, looks bigger and upright.'],
    usedIn: ['applications'],
  },
  {
    id: 'rearview',
    name: 'Vehicle rear-view mirror',
    kind: 'Everyday mirror',
    description: ['A convex mirror: wide field of view, upright images.', '“Objects in mirror are closer than they appear.”'],
    usedIn: ['applications'],
  },
];
