/**
 * Renders a physics OpticalModel in 3D: animated rays with direction arrows,
 * construction lines, key points, image/object arrows, angle arcs and measurements.
 */
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { OpticalModel, AngleMark, ArrowMark, MarkPoint, Measure } from '../physics/models';
import type { RaySeg, TracedRay } from '../physics/raytrace';
import { Vec2, add, norm, scale, sub, v2, perp } from '../physics/vec';
import { COLORS, Glow, Label, Mapper, PHASE_WINDOW, getRayT, useStepInfo, S } from './common';

const segColor = (k: RaySeg['kind']) =>
  k === 'incident' ? COLORS.incident : k === 'reflected' ? COLORS.reflected : k === 'virtual' ? COLORS.virtual : k === 'normal' ? COLORS.normal : COLORS.normal;

/* ------------------------------------------------------------------ one animated segment */
/** A world-space line segment revealed according to the global ray clock. */
export function AnimatedLine3D({
  a,
  b,
  kind,
  phase,
  width = 2.6,
  dim = false,
}: {
  a: THREE.Vector3;
  b: THREE.Vector3;
  kind: RaySeg['kind'];
  phase: 0 | 1 | 2;
  width?: number;
  dim?: boolean;
}) {
  const lineRef = useRef<any>(null);
  const headRef = useRef<THREE.Group>(null);
  const arrowRef = useRef<THREE.Mesh>(null);
  const last = useRef(-1);
  const dir = useMemo(() => b.clone().sub(a), [a, b]);
  const pts = useMemo(() => [a, b], [a, b]);
  const length = dir.length();
  const quat = useMemo(() => {
    const q = new THREE.Quaternion();
    if (length > 1e-6) q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return q;
  }, [dir, length]);
  const color = segColor(kind);
  const dashed = kind === 'virtual' || kind === 'normal' || kind === 'guide';
  const [t0, t1] = PHASE_WINDOW[phase];
  const showArrow = (kind === 'incident' || kind === 'reflected') && length > 0.35;

  useFrame(() => {
    const T = getRayT();
    const f = Math.max(0, Math.min(1, (T - t0) / (t1 - t0)));
    const line = lineRef.current;
    if (!line) return;
    if (Math.abs(f - last.current) < 1e-4) return;
    last.current = f;
    line.visible = f > 0.001 && length > 1e-6;
    if (line.visible) {
      const end = a.clone().addScaledVector(dir, f);
      line.geometry.setPositions([a.x, a.y, a.z, end.x, end.y, end.z]);
      if (dashed) line.computeLineDistances();
      if (headRef.current) {
        headRef.current.visible = f > 0.001 && f < 0.999 && !dashed;
        headRef.current.position.copy(end);
      }
    } else if (headRef.current) headRef.current.visible = false;
    if (arrowRef.current) arrowRef.current.visible = showArrow && f > 0.58;
  });

  if (length < 1e-6) return null;
  const mid = a.clone().addScaledVector(dir, 0.5);
  return (
    <group>
      <Line
        ref={lineRef}
        points={pts}
        color={color}
        lineWidth={dashed ? width * 0.75 : width}
        dashed={dashed}
        dashSize={0.09}
        gapSize={0.07}
        transparent
        opacity={dim ? 0.3 : 1}
        toneMapped={false}
      />
      {showArrow && (
        <mesh ref={arrowRef} position={mid} quaternion={quat} visible={false}>
          <coneGeometry args={[0.045, 0.16, 12]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={dim ? 0.3 : 1} />
        </mesh>
      )}
      <group ref={headRef} visible={false}>
        <mesh>
          <sphereGeometry args={[0.03, 12, 12]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <Glow color={color} size={0.35} />
      </group>
    </group>
  );
}

function AnimatedSeg({ seg, map, width = 2.6, dim = false }: { seg: RaySeg; map: Mapper; width?: number; dim?: boolean }) {
  const a = useMemo(() => new THREE.Vector3(...map(seg.a)), [seg.a, map]);
  const b = useMemo(() => new THREE.Vector3(...map(seg.b)), [seg.b, map]);
  return <AnimatedLine3D a={a} b={b} kind={seg.kind} phase={seg.phase} width={width} dim={dim} />;
}

export function RayView({ rays, map, highlightRule }: { rays: TracedRay[]; map: Mapper; highlightRule?: number }) {
  return (
    <group>
      {rays.map((r) =>
        r.segs.map((s, i) => (
          <AnimatedSeg key={`${r.id}-${i}-${s.a.x.toFixed(3)}-${s.a.y.toFixed(3)}-${s.b.x.toFixed(3)}-${s.b.y.toFixed(3)}`} seg={s} map={map} dim={highlightRule !== undefined && r.rule !== highlightRule} />
        )),
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ key points */
const pointColor = (k: MarkPoint['kind']) =>
  k === 'focus' ? COLORS.focus : k === 'center' ? COLORS.center : k === 'image' ? COLORS.focus : k === 'pole' ? COLORS.pole : k === 'source' ? '#ffe3a3' : '#ffffff';

function PointMark({ pt, map }: { pt: MarkPoint; map: Mapper }) {
  const focus = useStepInfo((s) => s.focus);
  const hl = focus.includes(pt.id);
  const pos = map(pt.p);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      const k = hl ? 1 + 0.35 * Math.sin(clock.elapsedTime * 5) : 1;
      ref.current.scale.setScalar(k);
    }
  });
  const color = pointColor(pt.kind);
  if (pt.kind === 'eye' || pt.kind === 'object') {
    return (
      <Label position={[pos[0], pos[1] + 0.22, pos[2]]} tone={pt.kind === 'eye' ? 'neutral' : 'object'} small highlight={hl}>
        {pt.label}
      </Label>
    );
  }
  return (
    <group position={pos}>
      <group ref={ref}>
        <mesh>
          <sphereGeometry args={[pt.kind === 'pole' ? 0.035 : 0.05, 16, 16]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        <Glow color={color} size={pt.kind === 'focus' || pt.kind === 'image' ? 0.75 : 0.45} opacity={pt.kind === 'focus' ? 1 : 0.8} />
      </group>
      <Label position={[0, -0.28, 0]} tone={pt.kind === 'focus' || pt.kind === 'image' ? 'focus' : pt.kind === 'center' ? 'axis' : 'neutral'} highlight={hl}>
        {pt.label}
      </Label>
    </group>
  );
}

export function PointsView({ points, map }: { points: MarkPoint[]; map: Mapper }) {
  return (
    <group>
      {points.map((p) => (
        <PointMark key={p.id} pt={p} map={map} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ arrows (object / images) */
export function ArrowShape({ base, tip, kind, map, opacity = 1 }: { base: Vec2; tip: Vec2; kind: ArrowMark['kind']; map: Mapper; opacity?: number }) {
  const a = new THREE.Vector3(...map(base));
  const b = new THREE.Vector3(...map(tip));
  const d = b.clone().sub(a);
  const L = d.length();
  if (L < 1e-4) {
    // point-sized image
    return (
      <group position={a}>
        <mesh>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshBasicMaterial color={kind === 'virtual' ? COLORS.virtual : COLORS.real} toneMapped={false} />
        </mesh>
      </group>
    );
  }
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  const head = Math.min(0.16, L * 0.4);
  const shaft = L - head;
  const color = kind === 'object' ? '#ffffff' : kind === 'real' ? COLORS.real : COLORS.virtual;
  const emissive = kind === 'object' ? '#ffcf7a' : color;
  return (
    <group position={a} quaternion={q}>
      <mesh position={[0, shaft / 2, 0]}>
        <cylinderGeometry args={[0.022, 0.022, shaft, 12]} />
        <meshStandardMaterial
          color={color}
          emissive={emissive}
          emissiveIntensity={kind === 'object' ? 0.6 : 0.9}
          transparent={kind !== 'object'}
          opacity={(kind === 'virtual' ? 0.55 : kind === 'real' ? 0.85 : 1) * opacity}
          depthWrite={kind === 'object'}
        />
      </mesh>
      <mesh position={[0, shaft + head / 2, 0]}>
        <coneGeometry args={[0.07, head, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={emissive}
          emissiveIntensity={kind === 'object' ? 0.6 : 0.9}
          transparent={kind !== 'object'}
          opacity={(kind === 'virtual' ? 0.55 : kind === 'real' ? 0.85 : 1) * opacity}
          depthWrite={kind === 'object'}
        />
      </mesh>
      {kind === 'virtual' && (
        <mesh position={[0, L / 2, 0]}>
          <cylinderGeometry args={[0.06, 0.06, L, 12, 1, true]} />
          <meshBasicMaterial color={COLORS.virtual} wireframe transparent opacity={0.25 * opacity} />
        </mesh>
      )}
    </group>
  );
}

/** Image arrows fade in once the reflected rays have arrived. */
export function ImageArrows({ arrows, map, render }: { arrows: ArrowMark[]; map: Mapper; render?: (a: ArrowMark) => React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = getRayT() >= 0.84 || useStepInfo.getState().rays === 'hide';
  });
  const images = arrows.filter((a) => a.kind !== 'object');
  return (
    <group ref={ref}>
      {images.map((a) => (
        <group key={a.id}>
          {render ? render(a) : <ArrowShape base={a.base} tip={a.tip} kind={a.kind} map={map} />}
          <Label position={(() => {
            const p = map(a.tip);
            return [p[0], p[1] + (a.tip.y >= a.base.y ? 0.25 : -0.25), p[2]] as [number, number, number];
          })()} tone={a.kind === 'real' ? 'real' : 'virtual'} small>
            {a.label}
          </Label>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ angle arcs */
export function AngleView({ angles, map }: { angles: AngleMark[]; map: Mapper }) {
  const focus = useStepInfo((s) => s.focus);
  return (
    <group>
      {angles.map((g) => {
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= 32; i++) {
          const t = g.a1 + ((g.a2 - g.a1) * i) / 32;
          pts.push(map(add(g.at, v2(Math.cos(t) * g.r, Math.sin(t) * g.r))));
        }
        const mid = (g.a1 + g.a2) / 2;
        const lp = map(add(g.at, v2(Math.cos(mid) * (g.r + 7), Math.sin(mid) * (g.r + 7))));
        const color = g.role === 'incident' ? COLORS.incident : COLORS.reflected;
        return (
          <group key={g.id}>
            {pts.length > 1 && g.a2 - g.a1 > 0.002 && <Line points={pts} color={color} lineWidth={2} toneMapped={false} />}
            <Label position={lp} tone={g.role === 'incident' ? 'incident' : 'reflected'} small highlight={focus.includes('angles')}>
              {g.label}
            </Label>
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ measurements */
export function MeasureView({ measures, map }: { measures: Measure[]; map: Mapper }) {
  return (
    <group>
      {measures.map((m) => {
        const d = norm(sub(m.b, m.a));
        const n = perp(d);
        const a = add(m.a, scale(n, m.offset));
        const b = add(m.b, scale(n, m.offset));
        const tick = 1.2;
        const mid = add(scale(add(a, b), 0.5), scale(n, Math.sign(m.offset || 1) * 2.6));
        return (
          <group key={m.id}>
            <Line points={[map(a), map(b)]} color={COLORS.axis} lineWidth={1.4} transparent opacity={0.85} toneMapped={false} />
            <Line points={[map(add(a, scale(n, tick))), map(add(a, scale(n, -tick)))]} color={COLORS.axis} lineWidth={1.4} toneMapped={false} />
            <Line points={[map(add(b, scale(n, tick))), map(add(b, scale(n, -tick)))]} color={COLORS.axis} lineWidth={1.4} toneMapped={false} />
            <Label position={map(mid)} tone="axis" small>
              {m.label}
            </Label>
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ principal axis */
export function AxisView({ from, to }: { from: number; to: number }) {
  const focus = useStepInfo((s) => s.focus);
  return (
    <group>
      <Line points={[[from * S, 0, 0], [to * S, 0, 0]]} color={COLORS.axis} lineWidth={1.6} transparent opacity={0.9} toneMapped={false} />
      <Label position={[from * S + 0.9, 0.16, 0]} tone="axis" small highlight={focus.includes('axis')}>
        Principal axis
      </Label>
    </group>
  );
}

export function GuideView({ guides, map }: { guides: RaySeg[]; map: Mapper }) {
  return (
    <group>
      {guides.map((g, i) => (
        <AnimatedSeg key={`g${i}-${g.a.x.toFixed(2)}-${g.b.y.toFixed(2)}`} seg={g} map={map} width={1.8} />
      ))}
    </group>
  );
}

/** Convenience: everything except mirrors/equipment. */
export function ModelView({ model, map, axis = true, arrows = true, objectArrow = true }: { model: OpticalModel; map: Mapper; axis?: boolean; arrows?: boolean; objectArrow?: boolean }) {
  return (
    <group>
      {axis && model.axis && <AxisView from={model.bounds.xmin} to={model.bounds.xmax} />}
      <GuideView guides={model.guides} map={map} />
      <RayView rays={model.rays} map={map} />
      <PointsView points={model.points} map={map} />
      <AngleView angles={model.angles} map={map} />
      <MeasureView measures={model.measures} map={map} />
      {arrows && objectArrow &&
        model.arrows
          .filter((a) => a.kind === 'object')
          .map((a) => <ArrowShape key={a.id} base={a.base} tip={a.tip} kind="object" map={map} />)}
      {arrows && <ImageArrows arrows={model.arrows} map={map} />}
    </group>
  );
}
