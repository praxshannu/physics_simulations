# physics_simulations

it my contribution to my dads teaching work , he teaches physics

## Optics Lab — Light, Reflection & Mirrors

An interactive 3D physics laboratory that teaches light, reflection, plane mirrors, concave and convex mirrors, ray diagrams and image formation to complete beginners.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # physics validation tests
npm run build    # type-check + production build
```

## How it is organised

```
src/
  physics/        Pure TypeScript physics (no rendering)
    vec.ts          2D/3D vectors, law of reflection r = d − 2(d·n)n, clipping
    mirror.ts       Cartesian sign convention, 1/v + 1/u = 1/f, m = −v/u, case tables
    raytrace.ts     Ray–mirror intersection, ideal (paraxial) and exact reflection,
                    principal rays, fans, parallel bundles
    models.ts       Scenario builders → OpticalModel (rays, points, arrows, angles, measures)
    physics.test.ts 22 tests: formula, six concave cases, ray intersections = image,
                    R = 2f, i = r, 3D coplanarity, plane-mirror image, shadows, blur
  scenes/
    compute.ts      Topic params → physics model + live readouts, observations, captions
    *Scene.tsx      3D scenes (bench, light, reflection/laws, plane mirror, sphere,
                    focus, applications, equipment library)
  three/            Three.js / R3F building blocks: lab room, equipment models,
                    animated rays, camera rig (GSAP), DOM label overlay
  diagram/          2D textbook ray-diagram renderer (SVG) of the same OpticalModel
  data/             Topics, teaching steps, controls, presets, quiz, equipment info
  store/lab.ts      Zustand store (persisted progress + experiment settings)
  ui/               Sidebar, right panel, controls, playback bar, experiments
```

Both the 3D lab and the 2D diagram render the **same** `OpticalModel`, produced from the same physics calls, so they can never disagree.

## Physics notes

- Sign convention: pole P at the origin, light travels +x. Objects have u < 0. Concave f < 0, convex f > 0.
- Spherical mirrors use the **ideal (paraxial) mirror**, as all textbook ray diagrams do: rays strike the real curved surface and leave towards (real) or away from (virtual) the image point given by the mirror formula. Real images therefore form exactly where reflected rays cross; virtual images where the purple backward extensions cross.
- The **Principal Focus** topic has an *Exact sphere* toggle that uses the true law of reflection about the sphere's normal, which shows spherical aberration.
- Plane-mirror, reflection and laws scenes use the exact law of reflection (including a full 3D ray for the second law).
