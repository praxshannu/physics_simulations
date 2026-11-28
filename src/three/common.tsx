import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { Vec2 } from '../physics/vec';
import { create } from 'zustand';
import { useLab } from '../store/lab';
import type { Step } from '../data/types';

/** world units per centimetre */
export const S = 0.1;

export const COLORS = {
  incident: '#ff4d5e',
  reflected: '#3ce68f',
  axis: '#4da3ff',
  focus: '#ffd23f',
  virtual: '#b57cff',
  normal: '#c9d6e6',
  object: '#f4f7fb',
  real: '#ff9a3c',
  center: '#4da3ff',
  pole: '#e8eef6',
  blocked: '#ff4d5e',
};

export type Mapper = (p: Vec2) => [number, number, number];
export const verticalMap: Mapper = (p) => [p.x * S, p.y * S, 0];
export const tableMap =
  (y: number): Mapper =>
  (p) => [p.x * S, y, -p.y * S];

/* ------------------------------------------------------------------ step / animation info */
interface StepInfo {
  rays: Step['rays'];
  duration: number;
  focus: string[];
  labels: boolean;
  shot: string;
  phase: Step['phase'];
}
export const useStepInfo = create<StepInfo & { set: (s: Partial<StepInfo>) => void }>((set) => ({
  rays: 'show',
  duration: 6,
  focus: [],
  labels: true,
  shot: 'overview',
  phase: 'INTRODUCE',
  set: (s) => set(s),
}));

/** Global ray reveal 0…1 for the current step (read inside useFrame – no re-render). */
export function getRayT(): number {
  const lab = useLab.getState();
  if (!lab.showRays) return 0;
  const st = useStepInfo.getState();
  if (st.rays === 'hide') return 0;
  if (st.rays === 'show') return 1;
  const animDur = Math.min(st.duration * 0.8, 7);
  return Math.min(1, lab.stepTime / animDur);
}

/** Reactive version for DOM/SVG consumers; quantised so it only re-renders while animating. */
export function useRayT(): number {
  const showRays = useLab((s) => s.showRays);
  const rays = useStepInfo((s) => s.rays);
  const duration = useStepInfo((s) => s.duration);
  const t = useLab((s) => {
    if (rays !== 'animate') return 1;
    return Math.round(Math.min(1, s.stepTime / Math.min(duration * 0.8, 7)) * 120) / 120;
  });
  if (!showRays || rays === 'hide') return 0;
  return t;
}

/** Reveal windows (fraction of the global ray clock) per ray phase. */
export const PHASE_WINDOW: Record<0 | 1 | 2, [number, number]> = {
  0: [0, 0.44],
  1: [0.5, 0.84],
  2: [0.86, 1],
};

/* ------------------------------------------------------------------ glow sprite texture */
let _glow: THREE.Texture | null = null;
export function glowTexture(): THREE.Texture {
  if (_glow) return _glow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  _glow = new THREE.CanvasTexture(c);
  return _glow;
}

export function Glow({ color, size = 0.4, opacity = 1, position }: { color: string; size?: number; opacity?: number; position?: [number, number, number] }) {
  const tex = useMemo(() => glowTexture(), []);
  return (
    <sprite position={position} scale={[size, size, size]} renderOrder={10}>
      <spriteMaterial map={tex} color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </sprite>
  );
}

/* ------------------------------------------------------------------ floating labels
 * Labels are plain DOM elements in an overlay next to the canvas. Each <Label> inside the
 * 3D scene registers an anchor object; <LabelProjector> moves the DOM nodes every frame.
 * (No extra React roots, so scenes can mount/unmount freely.)
 */
interface LabelEntry {
  anchor: THREE.Object3D | null;
  content: ReactNode;
  cls: string;
  visible: boolean;
  el: HTMLDivElement | null;
}
const labelRegistry = new Map<number, LabelEntry>();
let labelSeq = 0;
export const useLabelVersion = create<{ v: number; bump: () => void }>((set) => ({ v: 0, bump: () => set((s) => ({ v: s.v + 1 })) }));
let bumpQueued = false;
const queueBump = () => {
  if (bumpQueued) return;
  bumpQueued = true;
  queueMicrotask(() => {
    bumpQueued = false;
    useLabelVersion.getState().bump();
  });
};

export function Label({
  position,
  children,
  tone = 'neutral',
  show = true,
  small = false,
  highlight = false,
}: {
  position: [number, number, number];
  children: ReactNode;
  tone?: string;
  show?: boolean;
  small?: boolean;
  highlight?: boolean;
}) {
  const showLabels = useLab((s) => s.showLabels);
  const stepLabels = useStepInfo((s) => s.labels);
  const visible = show && showLabels && stepLabels;
  const ref = useRef<THREE.Group>(null);
  const id = useMemo(() => ++labelSeq, []);
  const cls = `lbl lbl-${tone}${small ? ' lbl-sm' : ''}${highlight ? ' lbl-hl' : ''}`;
  useLayoutEffect(() => {
    const prev = labelRegistry.get(id);
    labelRegistry.set(id, { anchor: ref.current, content: children, cls, visible, el: prev?.el ?? null });
    queueBump();
  });
  useEffect(
    () => () => {
      labelRegistry.delete(id);
      queueBump();
    },
    [id],
  );
  return <group ref={ref} position={position} />;
}

/** DOM overlay that holds every label (place it next to the <Canvas>). */
export function LabelOverlay() {
  useLabelVersion((s) => s.v);
  const entries = [...labelRegistry.entries()];
  return (
    <div className="label-layer">
      {entries.map(([id, e]) => (
        <div
          key={id}
          className="label-anchor"
          ref={(el) => {
            const cur = labelRegistry.get(id);
            if (cur) cur.el = el;
          }}
          style={{ display: e.visible ? undefined : 'none' }}
        >
          <div className={e.cls}>{e.content}</div>
        </div>
      ))}
    </div>
  );
}

/** Inside the <Canvas>: project every label anchor to screen space each frame. */
export function LabelProjector() {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    for (const e of labelRegistry.values()) {
      if (!e.el || !e.anchor) continue;
      if (!e.visible) continue;
      e.anchor.getWorldPosition(v);
      v.project(camera);
      const behind = v.z > 1 || v.z < -1;
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      e.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      e.el.style.opacity = behind ? '0' : '1';
    }
  });
  return null;
}

/* ------------------------------------------------------------------ canvas textures */
export function makeCanvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
