/**
 * Practical applications: each shows the real-world object, its mirror, and the
 * ray behaviour computed by the physics engine.
 */
import * as THREE from 'three';
import { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import type { Params } from '../store/lab';
import type { Computed } from './compute';
import { APP_SETUP, num, str } from './compute';
import { Label, S, verticalMap, Glow, useStepInfo } from '../three/common';
import { ImageArrows, ModelView } from '../three/ModelView';
import { CookingPot, DentistMirror, Eye, Head, Person, RearViewMirror, ShavingMirror, SphericalMirror, SunDisc, Tooth, ToyCar } from '../three/equipment';
import { CameraRig, TABLE_Y, useAxisDrag } from '../three/Lab';
import type { Vec2 } from '../physics/vec';

interface Props {
  comp: Computed;
  params: Params;
  setParam: (k: string, v: number | string | boolean) => void;
  sceneKey: string;
}

export function AppsScene({ comp, params, setParam, sceneKey }: Props) {
  const app = str(params, 'app', 'shaving');
  const setup = APP_SETUP[app];
  const focus = useStepInfo((s) => s.focus);
  const b = comp.bench;
  const key = app === 'shaving' ? 'faceDist' : app === 'dentist' ? 'toothDist' : app === 'rearview' ? 'carDist' : app === 'security' ? 'personDist' : '';
  const range: Record<string, [number, number, number]> = {
    faceDist: [5, 45, 0.5],
    toothDist: [1, 10, 0.1],
    carDist: [15, 100, 1],
    personDist: [15, 100, 1],
  };
  const drag = useAxisDrag((x) => {
    if (!key) return;
    const [lo, hi, st] = range[key];
    setParam(key, Math.round(Math.min(hi, Math.max(lo, -x / S)) / st) * st);
  });
  const u = key ? num(params, key, 20) : 0;
  const ox = -u * S;
  const scale = app === 'dentist' ? 0.25 : 1;
  const zoom = app === 'dentist' ? 0.32 : app === 'torch' || app === 'headlight' ? 0.55 : app === 'solar' ? 1.6 : 1;

  // frame both the object and its image in the side view
  const v = b && !b.sol.atInfinity && Math.abs(b.sol.v) < 120 ? b.sol.v : 0;
  const xs = key ? [-u, v, 0] : [-1.6 * setup.focal, 0];
  const lo = Math.min(...xs) * S;
  const hi = Math.max(...xs) * S;
  const cx = (lo + hi) / 2;
  const dist = Math.max(1.2, (hi - lo) * 1.15 + 1.2 * zoom);
  const sideShot = { pos: [cx, 0.15 * zoom, dist] as [number, number, number], target: [cx, 0, 0] as [number, number, number] };
  const shots = useMemo(
    () => ({
      app: { pos: [-3.2 * zoom - 0.5, 1.4 * zoom + 0.3, 5.2 * zoom + 0.8] as [number, number, number], target: [-1.6 * zoom, 0, 0] as [number, number, number] },
      appmirror: { pos: [-1.6 * zoom, 0.6 * zoom, 2.2 * zoom + 0.3] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
      side: sideShot,
    }),
    [zoom, sideShot],
  );

  let scenery: React.ReactNode = null;
  let ghost: ((a: { base: Vec2; tip: Vec2; kind: string }) => React.ReactNode) | undefined;
  const m = b?.sol.m ?? 1;
  switch (app) {
    case 'shaving':
      scenery = (
        <group>
          <ShavingMirror />
          <group position={[ox, 0.2, 0]} {...drag}>
            <Head />
            <Label position={[0, 0.45, 0]} small tone="object">
              Face ⇆ drag
            </Label>
          </group>
        </group>
      );
      ghost = (a) => (
        <group position={[a.base.x * S, (a.tip.y * S) / 2, 0]} scale={[-Math.abs(m), m, Math.abs(m)]}>
          <Head ghost={a.kind === 'real' ? 'real' : 'virtual'} />
        </group>
      );
      break;
    case 'dentist':
      scenery = (
        <group>
          <SphericalMirror f={-setup.focal} aperture={setup.aperture} showStand={false} focusId="appmirror" />
          <group position={[0.02, -0.16, 0]} rotation={[0, 0, -0.5]}>
            <mesh position={[0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.02, 1.0, 16]} />
              <meshStandardMaterial color="#b9c2cc" metalness={1} roughness={0.3} />
            </mesh>
          </group>
          <group position={[ox, 0, 0]} {...drag}>
            <Tooth />
            <Label position={[0, 0.22, 0]} small tone="object">
              Tooth
            </Label>
          </group>
          <group position={[1.2, -0.4, 1.2]} scale={0.6}>
            <DentistMirror />
          </group>
        </group>
      );
      ghost = (a) => (
        <group position={[a.base.x * S, 0, 0]} scale={[Math.abs(m), m, Math.abs(m)]}>
          <Tooth ghost="virtual" />
        </group>
      );
      break;
    case 'rearview':
    case 'security': {
      const eye = comp.extra.eye as Vec2;
      const convex = str(params, 'compare', 'convex') === 'convex';
      scenery = (
        <group>
          {app === 'rearview' ? (
            <RearViewMirror convex={convex} />
          ) : (
            <group>
              <SphericalMirror f={convex ? setup.focal : Infinity} aperture={setup.aperture} showStand={false} focusId="appmirror" />
              <mesh position={[0.35, setup.aperture * S + 0.1, 0]}>
                <boxGeometry args={[0.6, 0.06, 0.1]} />
                <meshStandardMaterial color="#333a44" />
              </mesh>
              <mesh position={[0.65, 0, 0]}>
                <boxGeometry args={[0.04, 5, 6]} />
                <meshStandardMaterial color="#2a313c" />
              </mesh>
            </group>
          )}
          <group position={[ox, 0, 0]} rotation={[0, Math.PI, 0]} {...drag}>
            {app === 'rearview' ? <group scale={1.0}><ToyCar /></group> : <group scale={0.85}><Person /></group>}
          </group>
          <Label position={[ox, 0.85, 0]} small tone="object">
            {app === 'rearview' ? 'Car behind ⇆ drag' : 'Customer ⇆ drag'}
          </Label>
          <group position={[eye.x * S, eye.y * S, 0]} rotation={[0, 0, Math.atan2(-eye.y, -eye.x)]}>
            <Eye />
          </group>
        </group>
      );
      ghost = (a) => (
        <group position={[a.base.x * S, 0, 0]} scale={[Math.abs(m), m, Math.abs(m)]} rotation={[0, 0, 0]}>
          {app === 'rearview' ? <ToyCar ghost="virtual" /> : <group scale={0.85}><Person ghost="virtual" /></group>}
        </group>
      );
      break;
    }
    case 'torch':
    case 'headlight': {
      const src = comp.extra.src as Vec2;
      scenery = (
        <group>
          <SphericalMirror f={-setup.focal} aperture={setup.aperture} showStand={false} focusId="appmirror" />
          {/* housing */}
          <mesh position={[0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[setup.aperture * S + 0.06, setup.aperture * S + 0.03, 0.55, 40, 1, true]} />
            <meshStandardMaterial color={app === 'torch' ? '#2b313c' : '#c6ccd4'} metalness={0.7} roughness={0.3} side={THREE.DoubleSide} />
          </mesh>
          {app === 'torch' ? (
            <mesh position={[0.95, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.26, 0.26, 1.4, 32]} />
              <meshStandardMaterial color="#2b313c" metalness={0.7} roughness={0.35} />
            </mesh>
          ) : (
            <RoundedBox args={[1.4, 1.0, 2.4]} radius={0.15} position={[0.95, -0.1, 0]}>
              <meshStandardMaterial color="#b02a2a" metalness={0.5} roughness={0.3} />
            </RoundedBox>
          )}
          <mesh position={[src.x * S, src.y * S, 0]}>
            <sphereGeometry args={[0.05, 16, 16]} />
            <meshBasicMaterial color="#fff6d0" toneMapped={false} />
          </mesh>
          <Glow color="#ffe9a8" size={0.6} position={[src.x * S, src.y * S, 0]} />
          <pointLight position={[src.x * S - 0.3, src.y * S, 0]} color="#ffe2a6" intensity={3} distance={6} />
          <Label position={[src.x * S, src.y * S + 0.3, 0]} small tone="focus">
            Bulb
          </Label>
        </group>
      );
      break;
    }
    case 'solar': {
      const ang = (num(params, 'sunAngle', 0) * Math.PI) / 180;
      const onPot = comp.extra.onPot as boolean;
      scenery = (
        <group>
          <SphericalMirror f={-setup.focal} aperture={setup.aperture} showStand={false} focusId="appmirror" />
          <mesh position={[0.6, -1.4, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 2.6, 12]} />
            <meshStandardMaterial color="#5b636e" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0.6, -2.7, 0]}>
            <cylinderGeometry args={[0.6, 0.7, 0.08, 32]} />
            <meshStandardMaterial color="#3a4048" />
          </mesh>
          <group position={[-setup.focal * S, -0.16, 0]}>
            <CookingPot />
            <mesh position={[0, -1.25, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 2.2, 8]} />
              <meshStandardMaterial color="#5b636e" />
            </mesh>
            {onPot && <Glow color="#ff7a2a" size={1.6} position={[0, 0.1, 0]} />}
          </group>
          <group position={[-14 * Math.cos(ang), -14 * Math.sin(ang), -1.5]}>
            <SunDisc />
          </group>
        </group>
      );
      break;
    }
  }

  return (
    <group>
      <CameraRig shots={shots} sceneKey={`${sceneKey}-${app}`} />
      {app !== 'solar' && (
        <mesh position={[-2, TABLE_Y - 0.0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[0.01, 0.01]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
      )}
      <group scale={1}>
        {scenery}
        <ModelView model={comp.model} map={verticalMap} arrows={false} />
        {comp.model.arrows.length > 0 && <ImageArrows arrows={comp.model.arrows} map={verticalMap} render={ghost as any} />}
      </group>
      <Label position={[0.2, (setup.aperture * S + 0.35) * (scale > 0.5 ? 1 : 1), 0]} small tone="neutral" highlight={focus.includes('mirror')}>
        {app === 'rearview' || app === 'security' ? (str(params, 'compare', 'convex') === 'convex' ? 'Convex mirror' : 'Plane mirror') : 'Concave mirror'}
      </Label>
    </group>
  );
}
