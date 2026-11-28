export interface QuizQ {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export const QUIZ: QuizQ[] = [
  {
    q: 'A ray hits a plane mirror at an angle of incidence of 35°. What is the angle of reflection?',
    options: ['55°', '35°', '70°', '90°'],
    answer: 1,
    why: 'First law of reflection: ∠i = ∠r, so r = 35°.',
  },
  {
    q: 'Angles of incidence and reflection are measured from…',
    options: ['the mirror surface', 'the normal', 'the principal axis', 'the incident ray'],
    answer: 1,
    why: 'Both angles are measured from the normal — the line at 90° to the mirror.',
  },
  {
    q: 'A concave mirror has a radius of curvature of 30 cm. Its focal length is…',
    options: ['60 cm', '30 cm', '15 cm', '7.5 cm'],
    answer: 2,
    why: 'R = 2f, so f = R/2 = 15 cm.',
  },
  {
    q: 'Which mirror ALWAYS gives a virtual, erect, diminished image?',
    options: ['Concave', 'Convex', 'Plane', 'None of these'],
    answer: 1,
    why: 'A convex mirror always forms a virtual, erect, diminished image between P and F.',
  },
  {
    q: 'An object is placed at C of a concave mirror. The image is…',
    options: ['At F, diminished', 'At C, same size, inverted', 'Behind the mirror, erect', 'At infinity'],
    answer: 1,
    why: 'Object at C → image at C, real, inverted and the same size (m = −1).',
  },
  {
    q: 'Which image can be caught on a screen?',
    options: ['Virtual image', 'Real image', 'Both', 'Neither'],
    answer: 1,
    why: 'Only real images are formed by rays that actually meet, so only they appear on a screen.',
  },
  {
    q: 'Magnification m = −2 means the image is…',
    options: ['erect and 2× bigger', 'inverted and 2× bigger', 'inverted and half size', 'erect and half size'],
    answer: 1,
    why: 'Negative m → inverted (real). |m| = 2 → twice as big.',
  },
  {
    q: 'Using 1/v + 1/u = 1/f with u = −30 cm and f = −10 cm, v equals…',
    options: ['−15 cm', '+15 cm', '−7.5 cm', '−20 cm'],
    answer: 0,
    why: '1/v = 1/f − 1/u = −1/10 + 1/30 = −2/30, so v = −15 cm (real, in front).',
  },
  {
    q: 'Why are convex mirrors used as rear-view mirrors?',
    options: ['They magnify', 'They give a wide field of view with erect images', 'They form real images', 'They are cheaper'],
    answer: 1,
    why: 'A convex mirror shows a large area in a small, upright image.',
  },
  {
    q: 'Where should the bulb of a torch be placed in its concave reflector?',
    options: ['At C', 'At P', 'At F', 'Beyond C'],
    answer: 2,
    why: 'A source at F produces a parallel beam after reflection.',
  },
  {
    q: 'A ray passing through the centre of curvature C of a concave mirror reflects…',
    options: ['parallel to the axis', 'through F', 'back along its own path', 'at 90°'],
    answer: 2,
    why: 'It travels along a normal (∠i = 0°), so it returns along itself.',
  },
  {
    q: 'In a plane mirror, an object is 12 cm in front. The distance between object and image is…',
    options: ['12 cm', '6 cm', '24 cm', '0 cm'],
    answer: 2,
    why: 'The image is 12 cm behind the mirror, so object-to-image distance is 24 cm.',
  },
];
