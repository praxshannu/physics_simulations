/**
 * Optical-bench scene: concave / convex / plane mirror, object, image, optional screen.
 * Used by most spherical-mirror topics, the real-vs-virtual screen topic and the experiments.
 */
import * as THREE from 'three';
import { useEffect, useMemo } from 'react';
import { Line } from '@react-three/drei';
import type { Params } from '../store/lab';
import type { Computed } from './compute';
import { num, str, bool } from './compute';
import { COLORS, Label, S, verticalMap } from '../three/common';
import { ArrowShape, ImageArrows, ModelView } from '../three/ModelView';
import { ArrowObject, Candle, OpticalBench, PostOnBench, ProjectionScreen, SphericalMirror, SteelSpoon, SunDisc } from '../three/equipment';
import { BENCH_Y, CameraRig, Shots, TABLE_Y, useAxisDrag } from '../three/Lab';
import { SCREEN_CM, drawScreen } from '../three/screenTexture';

export interface BenchKeys {
  u: string;
  ho: string;
  screen: string;
  objectType: string;
  atInfinity: string;
}
const DEFAULT_KEYS: BenchKeys = { u: 'u', ho: 'ho', screen: 'screen', objectType: 'objectType', atInfinity: 'atInfinity' };

export function benchShots(c: Computed, screenX?: number): Shots {
  const f = c.bench?.f ?? -15;
  const fx = Number.isFinite(f) ? f * S : -1.5;
  return {
    overview: { pos: [-3.6, 1.9, 8.6], target: [-2.4, -0.35, 0] },
    side: { pos: [-2.4, 0.2, 7.4], target: [-2.4, -0.05, 0] },
    wide: { pos: [-4.6, 1.0, 11.5], target: [-4.6, -0.3, 0] },
    mirror: { pos: [-2.0, 0.55, 2.3], target: [0, 0, 0] },
    spoon: { pos: [-4.4, -0.75, 4.6], target: [-5, TABLE_Y + 0.05, 2.6] },
    focus: { pos: [fx - 0.8, 0.35, 3.2], target: [fx * 0.6, 0, 0] },
    screen: { pos: [(screenX ?? -3) + 1.6, 0.45, 2.4], target: [screenX ?? -3, 0, 0] },
    top: { pos: [-2.6, 8.5, 0.6], target: [-2.6, 0, 0] },
    orbit: { pos: [-5, 3.2, 6.2], target: [-2.2, -0.2, 0] },
  };
}

export function BenchScene({
  comp,
  params,
  setParam,
  keys = DEFAULT_KEYS,
  showScreen = false,
  showSpoon = false,
  sceneKey,
  mystery = false,
  guess,
}: {
  comp: Computed;
  params: Params;
  setParam: (k: string, v: number | string | boolean) => void;
  keys?: BenchKeys;
  showScreen?: boolean;
  showSpoon?: boolean;
  sceneKey: string;
  mystery?: boolean;
  guess?: { x: number; y: number } | null;
}) {
  const b = comp.bench!;
  const model = comp.model;
  const mirrorShape = model.shapes.find((s) => s.kind === 'sphericalMirror') as Extract<(typeof model.shapes)[number], { kind: 'sphericalMirror' }>;
  const atInf = bool(params, keys.atInfinity, false) && str(params, 'kind', 'concave') !== 'plane';
  const u = num(params, keys.u, 45);
  const ho = num(params, keys.ho, 4);
  const objectType = str(params, keys.objectType, 'arrow');
  const objX = -u * S;
  const aperture = mirrorShape?.aperture ?? 12;

  const drag = useAxisDrag((x) => {
    const val = Math.round(Math.min(95, Math.max(2, -x / S)) * 2) / 2;
    setParam(keys.u, val);
  });
  const screenX = comp.screen ? comp.screen.x * S : -3;
  const dragScreen = useAxisDrag((x) => {
    const val = Math.round(Math.min(100, Math.max(2, -x / S)) * 2) / 2;
    setParam(keys.screen, val);
  });

  // dynamic screen picture
  const screenCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    return c;
  }, []);
  const screenTex = useMemo(() => {
    const t = new THREE.CanvasTexture(screenCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [screenCanvas]);
  useEffect(() => {
    if (!showScreen || !comp.screen) return;
    const g = screenCanvas.getContext('2d')!;
    drawScreen(g, 256, 256, comp.screen, b, objectType, aperture);
    // the texture is viewed from the mirror side: flip horizontally so left/right are true
    screenTex.needsUpdate = true;
  }, [showScreen, comp.screen, b, objectType, aperture, screenCanvas, screenTex]);

  const shots = useMemo(() => benchShots(comp, screenX), [comp, screenX]);
  const benchFrom = -112;
  const benchTo = 28;
  const objectIsCandle = objectType === 'candle';
  return (
    <group>
      <CameraRig shots={shots} sceneKey={sceneKey} />
      <OpticalBench from={benchFrom} to={benchTo} y={BENCH_Y} />

      {/* mirror */}
      {mirrorShape && <SphericalMirror f={mirrorShape.f} aperture={mirrorShape.aperture} extendTo={mirrorShape.extendTo} standTo={BENCH_Y} />}
      {mystery && (
        <group>
          <mesh position={[0.05, 0, 0]}>
            <boxGeometry args={[0.5, aperture * S * 2 + 0.25, aperture * S * 2 + 0.25]} />
            <meshStandardMaterial color="#1e2633" metalness={0.4} roughness={0.5} transparent opacity={0.96} />
          </mesh>
          <Label position={[-0.35, aperture * S + 0.35, 0]} tone="focus">
            Mystery mirror ?
          </Label>
        </group>
      )}

      {/* object */}
      {!atInf && (
        <group position={[objX, 0, 0]} {...drag}>
          {objectIsCandle ? (
            <group>
              <mesh position={[0, -0.012, 0]}>
                <cylinderGeometry args={[0.13, 0.13, 0.024, 24]} />
                <meshStandardMaterial color="#2a313b" metalness={0.6} roughness={0.4} />
              </mesh>
              <Candle height={ho} />
            </group>
          ) : (
            <ArrowObject height={ho} />
          )}
          {/* generous invisible grab handle */}
          <mesh position={[0, (ho * S) / 2, 0]} visible={false}>
            <boxGeometry args={[0.5, Math.max(0.5, ho * S + 0.3), 0.5]} />
            <meshBasicMaterial />
          </mesh>
          <PostOnBench x={0} top={-0.025} bench={BENCH_Y} />
          <Label position={[0, ho * S + 0.28, 0]} tone="object" small>
            Object ⇆ drag
          </Label>
        </group>
      )}
      {atInf && (
        <group position={[-16, 16 * Math.tan((3.2 * Math.PI) / 180), -2]}>
          <SunDisc />
          <Label position={[0, -0.9, 0]} tone="focus">
            Very distant object
          </Label>
        </group>
      )}

      <ModelView model={model} map={verticalMap} arrows={false} />
      {/* image: arrow or ghost candle */}
      <ImageArrows
        arrows={model.arrows}
        map={verticalMap}
        render={(a) =>
          objectIsCandle && !atInf ? (
            <group position={[a.base.x * S, 0, 0]} scale={[1, Math.abs(b.sol.m) < 1e-6 ? 1e-3 : b.sol.m, 1]}>
              <Candle height={ho} light={false} ghost={a.kind === 'real' ? 'real' : 'virtual'} />
            </group>
          ) : (
            <ArrowShape base={a.base} tip={a.tip} kind={a.kind} map={verticalMap} />
          )
        }
      />
      {objectIsCandle === false && null}

      {/* screen */}
      {showScreen && comp.screen && (
        <group position={[screenX, 0, 0]}>
          <group {...dragScreen} rotation={[0, -0.6, 0]}>
            <ProjectionScreen width={SCREEN_CM} height={SCREEN_CM} texture={screenTex} bench={BENCH_Y} />
            <mesh visible={false}>
              <boxGeometry args={[0.4, SCREEN_CM * S, SCREEN_CM * S]} />
              <meshBasicMaterial />
            </mesh>
          </group>
          <Label position={[0, (SCREEN_CM * S) / 2 + 0.25, 0]} tone={comp.screen.imageOnScreen ? 'good' : 'neutral'} small>
            {comp.screen.imageOnScreen ? 'Screen: sharp image ✓' : comp.screen.canFormImage ? `Screen ⇆ ${Math.round(comp.screen.sharpness * 100)}% sharp` : 'Screen: no image'}
          </Label>
        </group>
      )}

      {/* guess marker for prediction experiments */}
      {guess && (
        <group position={[guess.x * S, guess.y * S, 0.01]}>
          <Line points={[[-0.18, 0, 0], [0.18, 0, 0]]} color={COLORS.focus} lineWidth={2} />
          <Line points={[[0, -0.18, 0], [0, 0.18, 0]]} color={COLORS.focus} lineWidth={2} />
          <mesh>
            <ringGeometry args={[0.1, 0.12, 32]} />
            <meshBasicMaterial color={COLORS.focus} toneMapped={false} />
          </mesh>
          <Label position={[0, 0.3, 0]} tone="focus" small>
            Your guess
          </Label>
        </group>
      )}

      {showSpoon && (
        <group position={[-5, TABLE_Y + 0.06, 2.6]} rotation={[0, 0.5, 0]}>
          <SteelSpoon inside={str(params, 'kind', 'concave') !== 'convex'} />
          <Label position={[0, 0.5, 0]} tone="neutral" small highlight>
            {str(params, 'kind', 'concave') === 'convex' ? 'Back of a spoon = convex' : 'Inside of a spoon = concave'}
          </Label>
        </group>
      )}
    </group>
  );
}
