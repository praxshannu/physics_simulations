/**
 * Scenes for: light basics, reflection & laws (table top), plane mirror,
 * parts / radius of curvature, principal focus.
 */
import * as THREE from 'three';
import { useEffect, useMemo } from 'react';
import { Line, MeshReflectorMaterial } from '@react-three/drei';
import type { Params } from '../store/lab';
import type { Computed } from './compute';
import { num, str, bool } from './compute';
import { COLORS, Glow, Label, S, makeCanvasTexture, tableMap, useStepInfo, verticalMap } from '../three/common';
import { AnimatedLine3D, AngleView, GuideView, ModelView, PointsView, RayView } from '../three/ModelView';
import { Candle, Eye, LEDSource, LetterCard, OpticalBench, PostOnBench, ProjectionScreen, Protractor, RayBox, SphericalMirror, SunDisc, Torch } from '../three/equipment';
import { BENCH_Y, CameraRig, TABLE_Y } from '../three/Lab';
import type { LightResult, ReflectionResult, PlaneMirrorResult, FocusResult } from '../physics/models';
import { v2 } from '../physics/vec';

interface SceneProps {
  comp: Computed;
  params: Params;
  setParam: (k: string, v: number | string | boolean) => void;
  sceneKey: string;
}

/* ================================================================== LIGHT TRAVELS IN STRAIGHT LINES */
export function LightScene({ comp, params, sceneKey }: SceneProps) {
  const r = comp.extra.light as LightResult;
  const off = -5.5;
  const screenDist = num(params, 'screenDist', 110);
  const obstacle = bool(params, 'obstacle', true);
  const oDist = num(params, 'obstacleDist', 40);
  const oSize = num(params, 'obstacleSize', 10);
  const source = str(params, 'source', 'torch');
  const map = useMemo(() => (p: { x: number; y: number }) => [p.x * S + off, p.y * S, 0] as [number, number, number], []);
  const tex = useMemo(() => {
    const W = 256;
    const cm = 84;
    return makeCanvasTexture(W, W, (g) => {
      const px = W / cm;
      g.fillStyle = '#23272e';
      g.fillRect(0, 0, W, W);
      const R = (r.lit[1] - r.lit[0]) / 2;
      const grd = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, R * px);
      grd.addColorStop(0, 'rgba(255,240,200,1)');
      grd.addColorStop(0.85, 'rgba(255,225,170,0.85)');
      grd.addColorStop(1, 'rgba(255,225,170,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(W / 2, W / 2, R * px, 0, Math.PI * 2);
      g.fill();
      if (r.shadow) {
        const s = (r.shadow[1] - r.shadow[0]) * px;
        g.fillStyle = '#15181d';
        g.fillRect(W / 2 - s / 2, W / 2 - s / 2, s, s);
      }
    });
  }, [r]);
  const litR = (r.lit[1] - r.lit[0]) / 2;
  const shots = {
    overview: { pos: [-2.5, 3.4, 13] as [number, number, number], target: [1.0, -0.4, 0] as [number, number, number] },
    source: { pos: [-4.2, 0.7, 2.4] as [number, number, number], target: [off + 0.3, 0, 0] as [number, number, number] },
    side: { pos: [-1.2, 1.3, 12.5] as [number, number, number], target: [1.3, 0, 0] as [number, number, number] },
  };
  return (
    <group>
      <CameraRig shots={shots} sceneKey={sceneKey} />
      <group position={[off, 0, 0]}>
        <OpticalBench from={-10} to={128} y={BENCH_Y} />
      </group>
      {/* source */}
      <group position={[off, 0, 0]}>
        {source === 'torch' && (
          <group position={[-0.15, 0, 0]}>
            <Torch />
          </group>
        )}
        {source === 'led' && <LEDSource />}
        {source === 'candle' && (
          <group position={[0, -0.62, 0]}>
            <Candle height={7.5} />
          </group>
        )}
        <PostOnBench x={0} top={source === 'candle' ? -0.62 : -0.1} bench={BENCH_Y} />
        <Label position={[0, 0.42, 0]} tone="object" small highlight={useStepInfo.getState().focus.includes('source')}>
          {source === 'torch' ? 'Torch' : source === 'led' ? 'LED' : 'Candle'}
        </Label>
      </group>
      {/* soft beam volume */}
      <mesh position={[off + (screenDist * S) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[litR * S, screenDist * S, 48, 1, true]} />
        <meshBasicMaterial color="#ffe7b0" transparent opacity={0.045} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </mesh>
      {/* obstacle */}
      {obstacle && oDist < screenDist && (
        <group position={[off + oDist * S, 0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.2, oSize * S, oSize * S]} />
            <meshStandardMaterial color="#6b4f3a" roughness={0.8} />
          </mesh>
          <PostOnBench x={0} top={(-oSize * S) / 2} bench={BENCH_Y} />
          <Label position={[0, (oSize * S) / 2 + 0.22, 0]} small tone="neutral">
            Opaque block
          </Label>
        </group>
      )}
      {/* screen */}
      <group position={[off + screenDist * S, 0, 0]} rotation={[0, Math.PI, 0]}>
        <ProjectionScreen width={84} height={84} texture={tex} />
      </group>
      <Label position={[off + screenDist * S, 4.5, 0]} tone="neutral" small>
        Screen
      </Label>
      <ModelView model={comp.model} map={map} axis={false} />
    </group>
  );
}

/* ================================================================== REFLECTION & LAWS (table top) */
export function ReflectionScene({ comp, params, sceneKey, laws }: SceneProps & { laws?: boolean }) {
  const r = comp.extra.reflection as ReflectionResult;
  const paperTex = useMemo(
    () =>
      makeCanvasTexture(1100, 700, (g) => {
        g.fillStyle = '#1b2532';
        g.fillRect(0, 0, 1100, 700);
        for (let x = 0; x <= 1100; x += 10) {
          g.fillStyle = x % 50 === 0 ? 'rgba(120,170,230,0.28)' : 'rgba(120,170,230,0.1)';
          g.fillRect(x, 0, 1, 700);
        }
        for (let y = 0; y <= 700; y += 10) {
          g.fillStyle = y % 50 === 0 ? 'rgba(120,170,230,0.28)' : 'rgba(120,170,230,0.1)';
          g.fillRect(0, y, 1100, 1);
        }
      }),
    [],
  );
  const Yr = TABLE_Y + 0.11;
  const z0 = 2.2;
  const map = useMemo(() => {
    const m = tableMap(Yr);
    return (p: { x: number; y: number }) => {
      const w = m(p);
      return [w[0], w[1], w[2] + z0] as [number, number, number];
    };
  }, [Yr]);
  const rot = (num(params, 'mirrorRot', 0) * Math.PI) / 180;
  const mirror = comp.model.shapes.find((s) => s.kind === 'planeMirror') as any;
  const src = comp.model.shapes.find((s) => s.kind === 'source') as any;
  const rough = !laws && str(params, 'surface', 'smooth') === 'rough';
  const hit = comp.model.rays[Math.floor((comp.model.rays.length - 1) / 2)]?.hit ?? v2(0, 0);
  // ---------- 3D law-of-reflection construction
  const law = comp.laws;
  // when the ray is tilted, strike the mirror higher up so the (downward) reflected ray
  // stays visible until it lands on the table
  const elev = laws ? (num(params, 'elevation', 0) * Math.PI) / 180 : 0;
  const Lr = 3.2;
  const lift = laws ? Lr * Math.sin(elev) : 0;
  const H = new THREE.Vector3(...map(hit)).add(new THREE.Vector3(0, lift, 0));
  const reflLen = elev > 0.001 ? (lift + 0.1) / Math.sin(elev) : 6.2;
  const mirrorH = laws ? 2.3 : 0.9;
  const w = (v: { x: number; y: number; z: number }) => new THREE.Vector3(v.x, v.y, -v.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
  const L = 6.2;
  const d3 = law ? w(law.incidentDir) : null;
  const r3 = law ? w(law.reflectedDir) : null;
  const n3 = law ? w(law.normal) : null;
  const showPlane = laws && bool(params, 'showPlane', true);
  const planeGeo = useMemo(() => {
    if (!d3 || !n3) return null;
    const u = d3.clone().sub(n3.clone().multiplyScalar(d3.dot(n3))).normalize();
    const pts = [H.clone().add(u.clone().multiplyScalar(-4)), H.clone().add(u.clone().multiplyScalar(4)), H.clone().add(u.clone().multiplyScalar(4)).add(n3.clone().multiplyScalar(4.2)), H.clone().add(u.clone().multiplyScalar(-4)).add(n3.clone().multiplyScalar(4.2))];
    const g = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]]);
    return { g, pts };
  }, [d3?.x, d3?.y, d3?.z, n3?.x, n3?.z, H.x, H.y, H.z]);
  const arc = (from: THREE.Vector3, to: THREE.Vector3, rad: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const v = from.clone().lerp(to, i / 24).normalize().multiplyScalar(rad);
      pts.push(H.clone().add(v));
    }
    return pts;
  };
  const boxQuat = useMemo(() => {
    if (!d3) return null;
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d3.clone().normalize());
  }, [d3?.x, d3?.y, d3?.z]);

  const shots = {
    overview: { pos: [3.2, 2.8, -4.6] as [number, number, number], target: [0, TABLE_Y + 0.3, -0.6] as [number, number, number] },
    mirror: { pos: [1.4, TABLE_Y + 1.1, -1.0] as [number, number, number], target: [0, TABLE_Y + 0.4, z0] as [number, number, number] },
    top: { pos: [0, 7.4, z0 - 2.4 + 0.01] as [number, number, number], target: [0, TABLE_Y, z0 - 2.4] as [number, number, number] },
    orbit: { pos: [5.5, 3.2, -2.5] as [number, number, number], target: [0, TABLE_Y + 0.8, z0 - 1] as [number, number, number] },
  };
  const srcPos = src ? new THREE.Vector3(...map(src.p)) : new THREE.Vector3();
  const srcRot = src ? Math.atan2(src.dir.y, src.dir.x) : 0;
  const len = 6;
  return (
    <group>
      <CameraRig shots={shots} sceneKey={sceneKey} />
      {/* graph-paper sheet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TABLE_Y + 0.003, z0 - 2.6]} receiveShadow>
        <planeGeometry args={[11, 7]} />
        <meshStandardMaterial map={paperTex} roughness={0.95} />
      </mesh>
      {/* mirror strip */}
      {mirror && (
        <group position={[0, TABLE_Y, z0]} rotation={[0, rot, 0]}>
          <mesh position={[0, mirrorH / 2, 0.02]} castShadow>
            <boxGeometry args={[len, mirrorH, 0.04]} />
            <meshStandardMaterial color="#1f242c" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, mirrorH / 2, -0.001]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[len - 0.04, mirrorH - 0.04]} />
            {rough ? (
              <meshStandardMaterial color="#b9a88a" roughness={1} metalness={0} />
            ) : (
              <meshPhysicalMaterial color="#eef3f8" metalness={1} roughness={0.03} clearcoat={1} envMapIntensity={1.5} />
            )}
          </mesh>
          {[-2.6, 2.6].map((x) => (
            <mesh key={x} position={[x, 0.04, 0.06]}>
              <boxGeometry args={[0.25, 0.08, 0.3]} />
              <meshStandardMaterial color="#2b313b" />
            </mesh>
          ))}
          <Label position={[len / 2 - 0.4, mirrorH + 0.2, 0]} small tone="neutral">
            {rough ? 'Rough surface' : 'Plane mirror'}
          </Label>
        </group>
      )}
      {/* protractor centred on the point of incidence */}
      <group position={[H.x, TABLE_Y + 0.006, H.z]} rotation={[0, rot, 0]}>
        <Protractor radius={20} />
      </group>
      {/* ray box */}
      {!laws && src && (
        <group position={[srcPos.x, TABLE_Y + 0.11, srcPos.z]} rotation={[0, srcRot, 0]}>
          <group position={[-0.25, 0, 0]}>
            <RayBox />
          </group>
          <Label position={[-0.25, 0.32, 0]} small tone="object">
            Ray box
          </Label>
        </group>
      )}
      {laws && d3 && boxQuat && (
        <group position={H.clone().add(d3.clone().multiplyScalar(-L - 0.3))} quaternion={boxQuat}>
          <RayBox />
        </group>
      )}

      {!laws && <ModelView model={comp.model} map={map} axis={false} />}
      {laws && law && d3 && r3 && n3 && (
        <group>
          {bool(params, 'showNormal', true) && <AnimatedLine3D a={H.clone()} b={H.clone().add(n3.clone().multiplyScalar(2.8))} kind="normal" phase={0} width={2} />}
          <AnimatedLine3D a={H.clone().add(d3.clone().multiplyScalar(-L))} b={H.clone()} kind="incident" phase={0} />
          <AnimatedLine3D a={H.clone()} b={H.clone().add(r3.clone().multiplyScalar(reflLen))} kind="reflected" phase={1} />
          <Line points={arc(d3.clone().negate(), n3, 1.1)} color={COLORS.incident} lineWidth={2.2} />
          <Line points={arc(r3, n3, 1.35)} color={COLORS.reflected} lineWidth={2.2} />
          <Label position={H.clone().add(d3.clone().negate().add(n3).normalize().multiplyScalar(1.6)).toArray() as [number, number, number]} tone="incident" small>
            i = {law.i.toFixed(1)}°
          </Label>
          <Label position={H.clone().add(r3.clone().add(n3).normalize().multiplyScalar(1.85)).toArray() as [number, number, number]} tone="reflected" small>
            r = {law.r.toFixed(1)}°
          </Label>
          {bool(params, 'showNormal', true) && (
            <Label position={H.clone().add(n3.clone().multiplyScalar(3.0)).toArray() as [number, number, number]} small tone="neutral" highlight={useStepInfo.getState().focus.includes('normal')}>
              Normal
            </Label>
          )}
          {showPlane && planeGeo && (
            <group>
              <mesh geometry={planeGeo.g}>
                <meshBasicMaterial color="#5ad1ff" transparent opacity={0.13} side={THREE.DoubleSide} depthWrite={false} />
              </mesh>
              <Line points={[...planeGeo.pts, planeGeo.pts[0]]} color="#5ad1ff" lineWidth={1.2} transparent opacity={0.6} />
              <Label position={planeGeo.pts[3].toArray() as [number, number, number]} small tone="axis">
                Plane of incidence
              </Label>
            </group>
          )}
          <Label position={[H.x, H.y - 0.25, H.z]} small tone="neutral">
            Point of incidence
          </Label>
          <mesh position={H}>
            <sphereGeometry args={[0.04, 16, 16]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* ================================================================== PLANE MIRROR */
export function PlaneMirrorScene({ comp, params, sceneKey }: SceneProps) {
  const r = comp.extra.plane as PlaneMirrorResult;
  const h = num(params, 'objHeight', 10);
  const rayH = TABLE_Y + h * S * 0.92;
  const map = useMemo(() => tableMap(rayH), [rayH]);
  const rot = (num(params, 'mirrorAngle', 0) * Math.PI) / 180;
  const raysMode = useStepInfo((s) => s.rays);
  const obj = new THREE.Vector3(...tableMap(TABLE_Y)(r.object));
  const img = new THREE.Vector3(...tableMap(TABLE_Y)(r.image));
  const eye = new THREE.Vector3(...map(r.eye));
  const objectKind = str(params, 'object', 'candle');
  const W = 6;
  const Hm = 3.0;
  const eyeYaw = Math.atan2(-(img.z - eye.z), img.x - eye.x);
  const shots = {
    overview: { pos: [-6.2, 1.6, 5.2] as [number, number, number], target: [-0.6, TABLE_Y + 0.7, 0] as [number, number, number] },
    eye: { pos: [eye.x - 0.6, rayH + 0.25, eye.z + 0.35] as [number, number, number], target: [img.x, rayH, img.z] as [number, number, number] },
    top: { pos: [0, 8.2, 0.01] as [number, number, number], target: [0, TABLE_Y, 0] as [number, number, number] },
  };
  return (
    <group>
      <CameraRig shots={shots} sceneKey={sceneKey} />
      {/* mirror on the table */}
      <group position={[0, TABLE_Y, 0]} rotation={[0, rot, 0]}>
        <mesh position={[0.001, Hm / 2 + 0.05, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[W, Hm]} />
          <MeshReflectorMaterial
            mirror={1}
            resolution={1024}
            mixBlur={0}
            mixStrength={1.2}
            blur={[0, 0]}
            color="#d9e2ec"
            metalness={0.6}
            roughness={0.05}
            transparent
            opacity={raysMode === 'hide' ? 1 : 0.55}
            depthWrite={raysMode === 'hide'}
          />
        </mesh>
        <mesh position={[0.04, Hm / 2 + 0.05, 0]}>
          <boxGeometry args={[0.06, Hm + 0.12, W + 0.12]} />
          <meshStandardMaterial color="#1c2129" metalness={0.5} roughness={0.4} transparent opacity={raysMode === 'hide' ? 1 : 0.4} />
        </mesh>
        <mesh position={[0.15, 0.03, 0]}>
          <boxGeometry args={[0.5, 0.06, W * 0.6]} />
          <meshStandardMaterial color="#232830" />
        </mesh>
        {/* silvered top edge so the mirror line is visible from above */}
        <Line points={[[-0.005, Hm + 0.12, -W / 2], [-0.005, Hm + 0.12, W / 2]]} color="#dfe9f5" lineWidth={3} />
        <Label position={[0, Hm + 0.35, W / 2 - 0.5]} small tone="neutral">
          Plane mirror
        </Label>
      </group>
      {/* object */}
      <group position={obj}>
        {objectKind === 'candle' ? <Candle height={h} /> : <LetterCard letter="R" height={h} />}
        <Label position={[0, h * S + 0.35, 0]} tone="object" small highlight={useStepInfo.getState().focus.includes('object')}>
          Object
        </Label>
      </group>
      {/* virtual image (ghost) */}
      <group position={img} rotation={[0, 2 * rot, 0]} scale={[-1, 1, 1]}>
        {raysMode !== 'hide' && (objectKind === 'candle' ? <Candle height={h} light={false} ghost="virtual" /> : <LetterCard letter="R" height={h} ghost="virtual" />)}
      </group>
      {raysMode !== 'hide' && (
        <Label position={[img.x, TABLE_Y + h * S + 0.35, img.z]} tone="virtual" small highlight={useStepInfo.getState().focus.includes('image')}>
          Virtual image
        </Label>
      )}
      {/* eye */}
      <group position={eye} rotation={[0, eyeYaw, 0]}>
        <Eye />
      </group>
      <Label position={[eye.x, eye.y + 0.3, eye.z]} small tone="neutral">
        Eye {r.eyeSeesImage ? '👁 sees the image' : '— cannot see the image'}
      </Label>
      <RayView rays={comp.model.rays} map={map} />
      <GuideView guides={comp.model.guides} map={map} />
      <MeasureLines comp={comp} y={TABLE_Y + 0.01} />
    </group>
  );
}

function MeasureLines({ comp, y }: { comp: Computed; y: number }) {
  const map = tableMap(y);
  return (
    <group>
      {comp.model.measures.map((m) => (
        <group key={m.id}>
          <Line points={[map(m.a), map(m.b)]} color={COLORS.axis} lineWidth={2} />
          <Label position={(() => {
            const a = map(m.a);
            const b = map(m.b);
            return [(a[0] + b[0]) / 2, y + 0.12, (a[2] + b[2]) / 2 + 0.25] as [number, number, number];
          })()} tone="axis" small>
            {m.label}
          </Label>
        </group>
      ))}
    </group>
  );
}

/* ================================================================== PARTS / RADIUS — mirror as part of a sphere */
export function SphereScene({ comp, params, sceneKey }: SceneProps) {
  const kind = str(params, 'kind', 'concave');
  const R = (kind === 'concave' ? -1 : 1) * num(params, 'R', 30);
  const mirror = comp.model.shapes.find((s) => s.kind === 'sphericalMirror') as any;
  const showSphere = bool(params, 'showSphere', true);
  const focus = useStepInfo((s) => s.focus);
  const Cx = R * S;
  const shots = {
    sphere: { pos: [Cx - 1, 2.6, Math.abs(Cx) * 3 + 4] as [number, number, number], target: [Cx, 0, 0] as [number, number, number] },
    mirror: { pos: [kind === 'concave' ? -2.2 : -2.4, 0.8, 2.6] as [number, number, number], target: [0, 0, 0] as [number, number, number] },
    side: { pos: [Cx / 2, 0.3, Math.max(6.5, Math.abs(Cx) * 1.9 + 2)] as [number, number, number], target: [Cx / 2, 0, 0] as [number, number, number] },
  };
  return (
    <group>
      <CameraRig shots={shots} sceneKey={sceneKey} />
      {showSphere && (
        <group position={[Cx, 0, 0]}>
          <mesh>
            <sphereGeometry args={[Math.abs(R) * S, 64, 48]} />
            <meshPhysicalMaterial color="#9fd4ff" transparent opacity={focus.includes('sphere') ? 0.16 : 0.08} roughness={0.05} metalness={0.1} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh>
            <sphereGeometry args={[Math.abs(R) * S, 24, 16]} />
            <meshBasicMaterial color="#6fb6ff" wireframe transparent opacity={0.12} />
          </mesh>
          <Label position={[0, Math.abs(R) * S + 0.25, 0]} small tone="axis" highlight={focus.includes('sphere')}>
            Hollow sphere (radius R)
          </Label>
        </group>
      )}
      {mirror && <SphericalMirror f={mirror.f} aperture={mirror.aperture} extendTo={mirror.extendTo} showStand={false} />}
      <Label position={[0.25, mirror.aperture * S + 0.3, 0]} small tone="neutral" highlight={focus.includes('mirror')}>
        {kind === 'concave' ? 'Concave mirror (inside reflects)' : 'Convex mirror (outside reflects)'}
      </Label>
      <ModelView model={comp.model} map={verticalMap} />
    </group>
  );
}

/* ================================================================== PRINCIPAL FOCUS */
export function FocusScene({ comp, params, sceneKey }: SceneProps) {
  const r = comp.extra.focus as FocusResult;
  const mirror = comp.model.shapes.find((s) => s.kind === 'sphericalMirror') as any;
  const fp = comp.model.shapes.find((s) => s.kind === 'focalPlane') as any;
  const ang = (num(params, 'angle', 0) * Math.PI) / 180;
  const fx = r.f * S;
  const shots = {
    overview: { pos: [-3.4, 1.8, 8.2] as [number, number, number], target: [-2.2, -0.3, 0] as [number, number, number] },
    side: { pos: [-2.2, 0.2, 7.4] as [number, number, number], target: [-2.2, -0.05, 0] as [number, number, number] },
    focus: { pos: [fx - 0.9, 0.45, 3.0] as [number, number, number], target: [fx * 0.7, 0, 0] as [number, number, number] },
  };
  return (
    <group>
      <CameraRig shots={shots} sceneKey={sceneKey} />
      <OpticalBench from={-112} to={28} y={BENCH_Y} />
      {mirror && <SphericalMirror f={mirror.f} aperture={mirror.aperture} extendTo={mirror.extendTo} standTo={BENCH_Y} />}
      <group position={[-16 * Math.cos(ang), -16 * Math.sin(ang), -2]}>
        <SunDisc />
      </group>
      {fp && (
        <group position={[fp.x * S, 0, 0]}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[fp.h * S * 1.6, fp.h * S * 2]} />
            <meshBasicMaterial color={COLORS.focus} transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <Line points={[[0, -fp.h * S, 0], [0, fp.h * S, 0]]} color={COLORS.focus} lineWidth={1.2} dashed dashSize={0.05} gapSize={0.05} transparent opacity={0.7} />
          <Label position={[0, fp.h * S + 0.2, 0]} small tone="focus">
            Focal plane
          </Label>
        </group>
      )}
      <Glow color={COLORS.focus} size={1.2} position={[r.focusPoint.x * S, r.focusPoint.y * S, 0]} opacity={0.8} />
      <ModelView model={comp.model} map={verticalMap} />
    </group>
  );
}

export function useNoop() {
  useEffect(() => {}, []);
}
export { AngleView };
