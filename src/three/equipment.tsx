/**
 * Procedural 3D laboratory equipment. Everything is built from lathes, extrusions and
 * canvas textures so the app runs fully offline.
 * Convention: objects stand along +y; light travels along +x towards a mirror at x = 0.
 */
import * as THREE from 'three';
import { Line, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { ReactNode, useMemo, useRef } from 'react';
import { surfaceX } from '../physics/mirror';
import { COLORS, Glow, S, makeCanvasTexture, useStepInfo } from './common';

/* ------------------------------------------------------------------ materials */
export const mat = {
  chrome: () => new THREE.MeshPhysicalMaterial({ color: '#e9eef4', metalness: 1, roughness: 0.05, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.03 }),
  steel: () => new THREE.MeshStandardMaterial({ color: '#c3cad3', metalness: 1, roughness: 0.22, envMapIntensity: 1.1 }),
  alu: () => new THREE.MeshStandardMaterial({ color: '#9aa4b0', metalness: 0.85, roughness: 0.35 }),
  black: () => new THREE.MeshStandardMaterial({ color: '#1b1f26', metalness: 0.3, roughness: 0.55 }),
  paint: (c: string) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.2, roughness: 0.5 }),
  plastic: (c: string) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.05, roughness: 0.4 }),
};

function useMat<T extends THREE.Material>(f: () => T, deps: unknown[] = []) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(f, deps);
}

const lathe = (pts: [number, number][], seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Pulsing emissive when a part is the current teaching focus. */
function useFocusPulse(id: string, matRef: React.MutableRefObject<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | null>, color = '#4da3ff') {
  const focus = useStepInfo((s) => s.focus);
  const on = focus.includes(id);
  useFrame(({ clock }) => {
    const m = matRef.current;
    if (!m) return;
    m.emissive.set(color);
    m.emissiveIntensity = on ? 0.18 + 0.18 * Math.sin(clock.elapsedTime * 4) : 0;
  });
}

/* ================================================================== SPHERICAL / PLANE MIRROR ON A STAND */
export function SphericalMirror({
  f,
  aperture,
  extendTo = 0,
  standTo,
  showStand = true,
  focusId = 'mirror',
}: {
  f: number; // cm, signed (Infinity = plane)
  aperture: number; // cm
  extendTo?: number;
  standTo?: number; // world y of the bench top
  showStand?: boolean;
  focusId?: string;
}) {
  const R = Number.isFinite(f) ? 2 * f : Infinity;
  const a = aperture * S;
  const front = useRef<THREE.MeshPhysicalMaterial>(null);
  useFocusPulse(focusId, front);
  const geo = useMemo(() => {
    if (!Number.isFinite(R)) return new THREE.CircleGeometry(a, 64);
    const Rw = Math.abs(R * S);
    const theta = Math.asin(Math.min(0.98, a / Rw));
    return new THREE.SphereGeometry(Rw, 72, 24, 0, Math.PI * 2, 0, theta);
  }, [R, a]);
  const concave = Number.isFinite(R) && R < 0;
  const sag = surfaceX(aperture, R) * S;
  const ext = useMemo(() => {
    if (!(extendTo > aperture + 0.01) || !Number.isFinite(R)) {
      if (extendTo > aperture + 0.01) {
        return [
          [
            [0, a, 0],
            [0, extendTo * S, 0],
          ],
          [
            [0, -a, 0],
            [0, -extendTo * S, 0],
          ],
        ] as [number, number, number][][];
      }
      return [];
    }
    const mk = (sgn: number) => {
      const pts: [number, number, number][] = [];
      const lim = Math.min(extendTo, Math.abs(R) * 0.98);
      for (let i = 0; i <= 24; i++) {
        const y = aperture + ((lim - aperture) * i) / 24;
        pts.push([surfaceX(y, R) * S, sgn * y * S, 0]);
      }
      return pts;
    };
    return [mk(1), mk(-1)];
  }, [extendTo, aperture, R, a]);

  const mirrorMesh = Number.isFinite(R) ? (
    <group position={[R * S, 0, 0]} rotation={[0, 0, concave ? -Math.PI / 2 : Math.PI / 2]}>
      <mesh geometry={geo} castShadow>
        <meshPhysicalMaterial ref={front} color="#eef3f8" metalness={1} roughness={0.04} envMapIntensity={1.5} clearcoat={1} clearcoatRoughness={0.02} side={concave ? THREE.BackSide : THREE.FrontSide} />
      </mesh>
      <mesh geometry={geo}>
        <meshStandardMaterial color="#2a2f38" metalness={0.4} roughness={0.6} side={concave ? THREE.FrontSide : THREE.BackSide} />
      </mesh>
    </group>
  ) : (
    <group>
      <mesh geometry={geo} rotation={[0, -Math.PI / 2, 0]} position={[-0.002, 0, 0]} castShadow>
        <meshPhysicalMaterial ref={front} color="#eef3f8" metalness={1} roughness={0.04} envMapIntensity={1.5} clearcoat={1} />
      </mesh>
      <mesh geometry={geo} rotation={[0, Math.PI / 2, 0]} position={[0.004, 0, 0]}>
        <meshStandardMaterial color="#2a2f38" />
      </mesh>
    </group>
  );
  const rimX = Number.isFinite(R) ? sag : 0;
  return (
    <group>
      {mirrorMesh}
      {/* rim */}
      <mesh position={[rimX, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[a + 0.012, 0.022, 12, 72]} />
        <meshStandardMaterial color="#1d222b" metalness={0.7} roughness={0.35} />
      </mesh>
      {/* imaginary extension of the surface for rays outside the real mirror */}
      {ext.map((pts, i) => (
        <Line key={i} points={pts} color="#d8e2ee" lineWidth={1.2} dashed dashSize={0.04} gapSize={0.05} transparent opacity={0.55} />
      ))}
      {showStand && standTo !== undefined && (
        <group position={[rimX + 0.02, 0, 0]}>
          <mesh position={[0, (-a + standTo) / 2 - 0.01, 0]}>
            <cylinderGeometry args={[0.022, 0.022, Math.max(0.01, -a - standTo), 16]} />
            <meshStandardMaterial color="#aeb7c2" metalness={0.9} roughness={0.25} />
          </mesh>
          <mesh position={[0, -a - 0.03, 0]}>
            <boxGeometry args={[0.07, 0.07, 0.09]} />
            <meshStandardMaterial color="#20252d" metalness={0.5} roughness={0.4} />
          </mesh>
          <Rider y={standTo} />
        </group>
      )}
    </group>
  );
}

/* ================================================================== OPTICAL BENCH */
export function OpticalBench({ from, to, y, zeroAt = 0 }: { from: number; to: number; y: number; zeroAt?: number }) {
  const L = to - from; // cm
  const tex = useMemo(
    () =>
      makeCanvasTexture(Math.round(L * 10), 64, (g) => {
        g.fillStyle = '#e9edf2';
        g.fillRect(0, 0, L * 10, 64);
        g.fillStyle = '#1a2230';
        g.font = 'bold 20px Inter, Arial';
        g.textAlign = 'center';
        for (let cm = Math.ceil(from); cm <= to; cm++) {
          const x = (cm - from) * 10;
          const d = Math.abs(cm - zeroAt);
          const big = d % 10 === 0;
          const mid = d % 5 === 0;
          g.fillRect(x - 0.75, 0, 1.5, big ? 30 : mid ? 20 : 11);
          if (big) g.fillText(String(d), x, 54);
        }
      }),
    [L, from, to, zeroAt],
  );
  const cx = ((from + to) / 2) * S;
  return (
    <group position={[cx, y, 0]}>
      {/* rail */}
      <mesh position={[0, -0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[L * S, 0.1, 0.22]} />
        <meshStandardMaterial color="#8d97a3" metalness={0.85} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0.003, 0]}>
        <boxGeometry args={[L * S, 0.006, 0.06]} />
        <meshStandardMaterial color="#5b6470" metalness={0.8} roughness={0.4} />
      </mesh>
      {/* scale */}
      <mesh position={[0, -0.05, 0.111]}>
        <planeGeometry args={[L * S, 0.085]} />
        <meshStandardMaterial map={tex} roughness={0.6} />
      </mesh>
      {/* feet */}
      {[-1, 1].map((s) => (
        <group key={s} position={[(s * L * S) / 2 - s * 0.25, -0.14, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.12, 0.08, 0.5]} />
            <meshStandardMaterial color="#2a3039" metalness={0.5} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Rider({ y, x = 0 }: { y: number; x?: number }) {
  return (
    <group position={[x, y, 0]}>
      <RoundedBox args={[0.22, 0.07, 0.26]} radius={0.015} position={[0, 0.035, 0]} castShadow>
        <meshStandardMaterial color="#2d6cdf" metalness={0.35} roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0.04, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.05, 12]} />
        <meshStandardMaterial color="#111" />
      </mesh>
    </group>
  );
}

/** A stand rod from height `top` down to the bench at `bench`, with a rider. */
export function PostOnBench({ x, top, bench }: { x: number; top: number; bench: number }) {
  const h = top - bench;
  return (
    <group position={[x, 0, 0]}>
      {h > 0.02 && (
        <mesh position={[0, bench + h / 2, 0]}>
          <cylinderGeometry args={[0.018, 0.018, h, 12]} />
          <meshStandardMaterial color="#aeb7c2" metalness={0.9} roughness={0.25} />
        </mesh>
      )}
      <Rider y={bench} />
    </group>
  );
}

/* ================================================================== CANDLE */
export function Flame({ scale = 1, ghost }: { scale?: number; ghost?: 'real' | 'virtual' }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.scale.set(1 + Math.sin(t * 13) * 0.05, 1 + Math.sin(t * 9.3) * 0.08 + Math.sin(t * 21) * 0.03, 1);
    ref.current.rotation.z = Math.sin(t * 7) * 0.05;
  });
  const outer = ghost === 'virtual' ? '#c9a0ff' : '#ffb347';
  return (
    <group scale={scale}>
      <group ref={ref}>
        <mesh position={[0, 0.07, 0]}>
          <sphereGeometry args={[0.035, 16, 16]} />
          <meshBasicMaterial color={outer} transparent opacity={ghost ? 0.6 : 0.95} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.115, 0]} scale={[1, 2.1, 1]}>
          <sphereGeometry args={[0.028, 16, 16]} />
          <meshBasicMaterial color={ghost === 'virtual' ? '#e4d0ff' : '#fff1c4'} transparent opacity={ghost ? 0.6 : 0.95} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <sphereGeometry args={[0.014, 12, 12]} />
          <meshBasicMaterial color="#6fb3ff" transparent opacity={0.7} toneMapped={false} />
        </mesh>
      </group>
      <Glow color={outer} size={0.55} position={[0, 0.1, 0]} opacity={ghost ? 0.5 : 0.9} />
    </group>
  );
}

/** Candle whose total height (wax + flame) is `height` cm. Base at origin. */
export function Candle({ height = 8, light = true, ghost }: { height?: number; light?: boolean; ghost?: 'real' | 'virtual' }) {
  const H = height * S;
  const flameH = Math.min(0.16, H * 0.35);
  const wax = Math.max(0.02, H - flameH);
  const r = Math.min(0.09, Math.max(0.035, H * 0.16));
  const geo = useMemo(
    () =>
      lathe([
        [0, 0],
        [r, 0],
        [r, wax * 0.94],
        [r * 0.92, wax],
        [r * 0.45, wax * 0.985],
        [0, wax * 0.97],
      ]),
    [r, wax],
  );
  const color = ghost === 'real' ? COLORS.real : ghost === 'virtual' ? COLORS.virtual : '#f3ead7';
  return (
    <group>
      <mesh geometry={geo} castShadow={!ghost}>
        <meshPhysicalMaterial
          color={color}
          roughness={0.55}
          transmission={ghost ? 0 : 0.15}
          thickness={0.2}
          emissive={ghost ? color : '#ffcf8a'}
          emissiveIntensity={ghost ? 0.45 : 0.08}
          transparent={!!ghost}
          opacity={ghost === 'virtual' ? 0.45 : ghost === 'real' ? 0.75 : 1}
          depthWrite={!ghost}
        />
      </mesh>
      <mesh position={[0, wax + 0.012, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.03, 6]} />
        <meshBasicMaterial color="#222" />
      </mesh>
      <group position={[0, wax, 0]} scale={flameH / 0.16}>
        <Flame ghost={ghost} />
      </group>
      {light && !ghost && <pointLight position={[0, wax + flameH * 0.6, 0]} color="#ffb766" intensity={0.9} distance={4} decay={2} />}
    </group>
  );
}

/** Light-emitting arrow board used as the "object". Base at origin, height in cm. */
export function ArrowObject({ height = 4 }: { height?: number }) {
  const H = height * S;
  const head = Math.min(0.16, H * 0.4);
  return (
    <group>
      <mesh position={[0, (H - head) / 2, 0]} castShadow>
        <boxGeometry args={[0.04, H - head, 0.02]} />
        <meshStandardMaterial color="#fff" emissive="#ffd28a" emissiveIntensity={0.9} />
      </mesh>
      <mesh position={[0, H - head / 2, 0]} castShadow>
        <coneGeometry args={[0.075, head, 3]} />
        <meshStandardMaterial color="#fff" emissive="#ffd28a" emissiveIntensity={0.9} />
      </mesh>
      <Glow color="#ffd28a" size={0.4} position={[0, H, 0]} opacity={0.7} />
    </group>
  );
}

/* ================================================================== LIGHT SOURCES */
export function Torch({ on = true }: { on?: boolean }) {
  const body = useMemo(
    () =>
      lathe([
        [0, -0.55],
        [0.07, -0.55],
        [0.075, -0.5],
        [0.07, -0.1],
        [0.085, -0.04],
        [0.12, 0.08],
        [0.12, 0.14],
        [0.0, 0.14],
      ]),
    [],
  );
  return (
    <group rotation={[0, 0, -Math.PI / 2]}>
      <mesh geometry={body} castShadow>
        <meshStandardMaterial color="#2b313c" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.142, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.105, 32]} />
        <meshStandardMaterial color="#fffbe8" emissive={on ? '#fff3c4' : '#000'} emissiveIntensity={on ? 2 : 0} toneMapped={false} />
      </mesh>
      <mesh position={[0.075, -0.25, 0]}>
        <boxGeometry args={[0.02, 0.08, 0.04]} />
        <meshStandardMaterial color="#d8463b" />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[0, -0.45 + i * 0.05, 0]}>
          <torusGeometry args={[0.072, 0.004, 6, 32]} />
          <meshStandardMaterial color="#1a1e25" />
        </mesh>
      ))}
      {on && <Glow color="#fff1c0" size={0.9} position={[0, 0.17, 0]} />}
    </group>
  );
}

export function LEDSource({ on = true }: { on?: boolean }) {
  return (
    <group>
      <RoundedBox args={[0.14, 0.14, 0.14]} radius={0.02} castShadow>
        <meshStandardMaterial color="#20252d" metalness={0.5} roughness={0.4} />
      </RoundedBox>
      <mesh position={[0.07, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <sphereGeometry args={[0.04, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#e9f4ff" emissive={on ? '#dff0ff' : '#000'} emissiveIntensity={3} toneMapped={false} />
      </mesh>
      {on && <Glow color="#d8ecff" size={0.7} position={[0.09, 0, 0]} />}
    </group>
  );
}

export function RayBox({ on = true }: { on?: boolean }) {
  return (
    <group>
      <RoundedBox args={[0.5, 0.22, 0.3]} radius={0.02} castShadow>
        <meshStandardMaterial color="#353c48" metalness={0.6} roughness={0.35} />
      </RoundedBox>
      {[-0.12, -0.06, 0, 0.06].map((x) => (
        <mesh key={x} position={[x, 0.111, 0]}>
          <boxGeometry args={[0.03, 0.004, 0.22]} />
          <meshStandardMaterial color="#14171c" />
        </mesh>
      ))}
      <mesh position={[0.251, 0, 0]}>
        <boxGeometry args={[0.004, 0.16, 0.026]} />
        <meshStandardMaterial color="#fff" emissive={on ? '#ff9a8a' : '#000'} emissiveIntensity={3} toneMapped={false} />
      </mesh>
      <mesh position={[-0.2, -0.06, 0.16]}>
        <boxGeometry args={[0.05, 0.03, 0.02]} />
        <meshStandardMaterial color="#c0392b" />
      </mesh>
      {on && <Glow color="#ff8a7a" size={0.5} position={[0.27, 0, 0]} />}
    </group>
  );
}

export function SunDisc() {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.45, 32, 32]} />
        <meshBasicMaterial color="#ffe08a" toneMapped={false} />
      </mesh>
      <Glow color="#ffcf5a" size={3.2} />
    </group>
  );
}

/* ================================================================== SCREEN */
export function ProjectionScreen({ width = 30, height = 30, texture, bench }: { width?: number; height?: number; texture?: THREE.Texture | null; bench?: number }) {
  const w = width * S;
  const h = height * S;
  return (
    <group>
      <mesh rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[w, h]} />
{texture ? (
          <meshBasicMaterial map={texture} side={THREE.DoubleSide} toneMapped={false} />
        ) : (
          <meshStandardMaterial color="#f4f6f8" roughness={0.9} side={THREE.DoubleSide} />
        )}
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]} position={[-0.013, 0, 0]}>
        <boxGeometry args={[w + 0.06, h + 0.06, 0.02]} />
        <meshStandardMaterial color="#232832" metalness={0.4} roughness={0.5} />
      </mesh>
      {bench !== undefined && <PostOnBench x={0.03} top={-h / 2} bench={bench} />}
    </group>
  );
}

/* ================================================================== MEASURING TOOLS */
export function MeasuringRuler({ length = 30 }: { length?: number }) {
  const tex = useMemo(
    () =>
      makeCanvasTexture(length * 20, 80, (g) => {
        g.fillStyle = '#f4d35e';
        g.fillRect(0, 0, length * 20, 80);
        g.fillStyle = '#1b1b1b';
        g.font = 'bold 18px Arial';
        g.textAlign = 'center';
        for (let mm = 0; mm <= length * 10; mm++) {
          const x = mm * 2;
          const big = mm % 10 === 0;
          g.fillRect(x, 0, 1, big ? 30 : mm % 5 === 0 ? 20 : 11);
          if (big && mm > 0 && mm < length * 10) g.fillText(String(mm / 10), x, 52);
        }
      }),
    [length],
  );
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[length * S, 0.012, 0.32]} />
        <meshStandardMaterial color="#e8c24a" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.0065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[length * S, 0.32]} />
        <meshStandardMaterial map={tex} roughness={0.5} />
      </mesh>
    </group>
  );
}

export function Protractor({ radius = 22 }: { radius?: number }) {
  const r = radius * S;
  const tex = useMemo(
    () =>
      makeCanvasTexture(1024, 1024, (g) => {
        g.clearRect(0, 0, 1024, 1024);
        g.translate(512, 512);
        g.strokeStyle = 'rgba(180,220,255,0.9)';
        g.fillStyle = 'rgba(200,230,255,0.95)';
        g.font = 'bold 26px Arial';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (let d = 0; d <= 180; d++) {
          const a = Math.PI + (d * Math.PI) / 180;
          const big = d % 10 === 0;
          const r1 = 500;
          const r0 = big ? 450 : d % 5 === 0 ? 470 : 485;
          g.lineWidth = big ? 3 : 1.5;
          g.beginPath();
          g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
          g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
          g.stroke();
          if (big) {
            const lab = Math.abs(90 - d);
            g.fillText(String(lab), Math.cos(a) * 410, Math.sin(a) * 410);
          }
        }
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -500);
        g.stroke();
      }),
    [],
  );
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r, 64, 0, Math.PI]} />
        <meshPhysicalMaterial color="#cfe8ff" transparent opacity={0.22} roughness={0.1} transmission={0.6} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <planeGeometry args={[2 * r, 2 * r]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ================================================================== EVERYDAY MIRRORS */
export function SteelSpoon({ inside = true }: { inside?: boolean }) {
  // bowl = a scaled spherical cap; handle = tapered extrusion
  const bowl = useMemo(() => {
    const g = new THREE.SphereGeometry(0.3, 48, 24, 0, Math.PI * 2, 0, 0.9);
    g.scale(1, 0.55, 0.72);
    return g;
  }, []);
  const handle = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.035);
    s.lineTo(1.15, -0.06);
    s.quadraticCurveTo(1.25, 0, 1.15, 0.06);
    s.lineTo(0, 0.035);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 3 });
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  return (
    <group rotation={[0, 0, inside ? 0 : Math.PI]}>
      <mesh geometry={bowl} rotation={[Math.PI, 0, 0]} castShadow>
        <meshPhysicalMaterial color="#e6ebf1" metalness={1} roughness={0.08} clearcoat={1} side={THREE.DoubleSide} envMapIntensity={1.4} />
      </mesh>
      <mesh geometry={handle} position={[0.26, 0.0, 0]} rotation={[0, 0, 0.18]} castShadow>
        <meshPhysicalMaterial color="#dfe4ea" metalness={1} roughness={0.12} clearcoat={1} envMapIntensity={1.3} />
      </mesh>
    </group>
  );
}

export function DentistMirror() {
  return (
    <group rotation={[0, 0, 0.2]}>
      <mesh position={[0.6, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.035, 0.03, 1.1, 20]} />
        <meshStandardMaterial color="#b9c2cc" metalness={1} roughness={0.3} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[0.3 + i * 0.05, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.036, 0.004, 6, 20]} />
          <meshStandardMaterial color="#8d959f" metalness={1} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0.02, 0.05, 0]} rotation={[0, 0, -0.9]}>
        <cylinderGeometry args={[0.012, 0.015, 0.25, 12]} />
        <meshStandardMaterial color="#b9c2cc" metalness={1} roughness={0.3} />
      </mesh>
      <group position={[-0.08, 0.13, 0]} rotation={[0, 0, 0.6]}>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <cylinderGeometry args={[0.11, 0.11, 0.025, 32]} />
          <meshStandardMaterial color="#9aa3ad" metalness={1} roughness={0.25} />
        </mesh>
        <mesh position={[-0.0135, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <circleGeometry args={[0.095, 32]} />
          <meshPhysicalMaterial color="#f2f6fa" metalness={1} roughness={0.03} clearcoat={1} />
        </mesh>
      </group>
    </group>
  );
}

export function ShavingMirror() {
  return (
    <group>
      <SphericalMirror f={-25} aperture={11} showStand={false} focusId="appmirror" />
      {/* yoke */}
      <mesh position={[0.06, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.2, 0.025, 10, 48, Math.PI]} />
        <meshStandardMaterial color="#c9a227" metalness={1} roughness={0.25} />
      </mesh>
      <mesh position={[0.06, -1.55, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.7, 12]} />
        <meshStandardMaterial color="#c9a227" metalness={1} roughness={0.25} />
      </mesh>
      <mesh position={[0.06, -1.92, 0]}>
        <cylinderGeometry args={[0.35, 0.4, 0.06, 40]} />
        <meshStandardMaterial color="#c9a227" metalness={1} roughness={0.25} />
      </mesh>
    </group>
  );
}

export function RearViewMirror({ convex = true }: { convex?: boolean }) {
  const housing = useMemo(() => {
    const g = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(0.35, 0.95, 1.3);
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={housing} rotation={[0, 0, -Math.PI / 2]} position={[0.04, 0, 0]} castShadow>
        <meshStandardMaterial color="#1f2a44" metalness={0.6} roughness={0.3} />
      </mesh>
      <group scale={[1, 1, 1.3]}>
        <SphericalMirror f={convex ? 30 : Infinity} aperture={8} showStand={false} focusId="appmirror" />
      </group>
      <mesh position={[0.5, -0.5, 0]} rotation={[0, 0, 0.6]}>
        <boxGeometry args={[0.6, 0.18, 0.25]} />
        <meshStandardMaterial color="#1f2a44" metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

/* ================================================================== PEOPLE & THINGS (applications) */
export function Eye() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.7) * 0.08;
  });
  return (
    <group ref={ref}>
      <mesh castShadow>
        <sphereGeometry args={[0.12, 32, 32]} />
        <meshPhysicalMaterial color="#fbfbfb" roughness={0.15} clearcoat={1} />
      </mesh>
      <mesh position={[0.1, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.055, 32]} />
        <meshStandardMaterial color="#3b7bd6" />
      </mesh>
      <mesh position={[0.103, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.025, 32]} />
        <meshBasicMaterial color="#05070a" />
      </mesh>
    </group>
  );
}

export function Head({ scale = 1, ghost }: { scale?: number; ghost?: 'real' | 'virtual' }) {
  const skin = ghost === 'virtual' ? COLORS.virtual : ghost === 'real' ? COLORS.real : '#e8b796';
  const t = !!ghost;
  const o = ghost === 'virtual' ? 0.45 : 0.8;
  return (
    <group scale={scale}>
      <mesh castShadow={!t}>
        <sphereGeometry args={[0.2, 32, 32]} />
        <meshStandardMaterial color={skin} roughness={0.6} transparent={t} opacity={t ? o : 1} depthWrite={!t} />
      </mesh>
      <mesh position={[0.19, 0.0, 0]}>
        <coneGeometry args={[0.03, 0.08, 12]} />
        <meshStandardMaterial color={skin} transparent={t} opacity={t ? o : 1} />
      </mesh>
      {[-0.07, 0.07].map((z) => (
        <mesh key={z} position={[0.17, 0.06, z]}>
          <sphereGeometry args={[0.022, 12, 12]} />
          <meshStandardMaterial color="#1e1e1e" transparent={t} opacity={t ? o : 1} />
        </mesh>
      ))}
      <mesh position={[-0.02, 0.1, 0]} scale={[1.05, 0.6, 1.05]}>
        <sphereGeometry args={[0.2, 24, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={ghost ? skin : '#3a2a20'} transparent={t} opacity={t ? o : 1} />
      </mesh>
    </group>
  );
}

export function Tooth({ ghost }: { ghost?: 'real' | 'virtual' }) {
  const geo = useMemo(
    () =>
      lathe([
        [0, -0.5],
        [0.18, -0.45],
        [0.28, -0.1],
        [0.42, 0.2],
        [0.45, 0.55],
        [0.3, 0.75],
        [0, 0.7],
      ]),
    [],
  );
  const c = ghost === 'virtual' ? COLORS.virtual : '#f7f3e8';
  return (
    <mesh geometry={geo} scale={0.12} position={[0, 0.06, 0]}>
      <meshPhysicalMaterial color={c} roughness={0.25} clearcoat={0.6} transparent={!!ghost} opacity={ghost ? 0.5 : 1} />
    </mesh>
  );
}

export function ToyCar({ color = '#d64545', ghost }: { color?: string; ghost?: 'real' | 'virtual' }) {
  const c = ghost === 'virtual' ? COLORS.virtual : color;
  const t = !!ghost;
  const o = 0.45;
  return (
    <group>
      <RoundedBox args={[0.9, 0.22, 0.45]} radius={0.06} position={[0, 0.17, 0]} castShadow={!t}>
        <meshStandardMaterial color={c} metalness={0.4} roughness={0.35} transparent={t} opacity={t ? o : 1} />
      </RoundedBox>
      <RoundedBox args={[0.48, 0.18, 0.4]} radius={0.05} position={[-0.05, 0.36, 0]}>
        <meshStandardMaterial color={t ? c : '#9fc3e8'} metalness={0.2} roughness={0.1} transparent={t} opacity={t ? o : 0.9} />
      </RoundedBox>
      {[-0.28, 0.28].map((x) =>
        [-0.23, 0.23].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.08, z]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 0.06, 20]} />
            <meshStandardMaterial color={t ? c : '#111'} transparent={t} opacity={t ? o : 1} />
          </mesh>
        )),
      )}
      {!t && [-0.15, 0.15].map((z) => (
        <mesh key={z} position={[0.45, 0.2, z]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshBasicMaterial color="#fff6cf" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

export function Person({ ghost }: { ghost?: 'real' | 'virtual' }) {
  const c = ghost === 'virtual' ? COLORS.virtual : '#3f7cc4';
  const t = !!ghost;
  return (
    <group>
      <mesh position={[0, 0.3, 0]} castShadow={!t}>
        <capsuleGeometry args={[0.1, 0.32, 8, 16]} />
        <meshStandardMaterial color={c} transparent={t} opacity={t ? 0.45 : 1} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <sphereGeometry args={[0.08, 20, 20]} />
        <meshStandardMaterial color={t ? c : '#e8b796'} transparent={t} opacity={t ? 0.45 : 1} />
      </mesh>
    </group>
  );
}

export function CookingPot() {
  return (
    <group>
      <mesh castShadow>
        <cylinderGeometry args={[0.28, 0.24, 0.32, 32]} />
        <meshStandardMaterial color="#1c1c1c" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.17, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.03, 32]} />
        <meshStandardMaterial color="#2b2b2b" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

export function LetterCard({ letter = 'R', height = 10, ghost }: { letter?: string; height?: number; ghost?: 'virtual' }) {
  const tex = useMemo(
    () =>
      makeCanvasTexture(256, 320, (g) => {
        g.fillStyle = '#fbfbf7';
        g.fillRect(0, 0, 256, 320);
        g.fillStyle = '#d33a3a';
        g.font = 'bold 250px Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(letter, 128, 170);
      }),
    [letter],
  );
  const h = height * S;
  return (
    <group>
      <mesh position={[0, h / 2, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
        <planeGeometry args={[h * 0.8, h]} />
        <meshStandardMaterial map={tex} side={THREE.DoubleSide} transparent={!!ghost} opacity={ghost ? 0.55 : 1} emissive={ghost ? COLORS.virtual : '#000'} emissiveIntensity={ghost ? 0.25 : 0} />
      </mesh>
      {!ghost && (
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[0.12, 0.02, h * 0.5]} />
          <meshStandardMaterial color="#333" />
        </mesh>
      )}
    </group>
  );
}

/** Generic stand used for plane mirrors on a table. */
export function MirrorStand({ height = 0.6 }: { height?: number }) {
  return (
    <group>
      <mesh position={[0, 0.015, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.25, 0.03, 32]} />
        <meshStandardMaterial color="#232830" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.022, 0.022, height, 16]} />
        <meshStandardMaterial color="#b3bcc7" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[0.08, 0.08, 0.12]} />
        <meshStandardMaterial color="#1e232b" />
      </mesh>
    </group>
  );
}

/** Plane mirror panel with a frame. Reflecting side faces local −x. */
export function FramedPlaneMirror({ width, height, children }: { width: number; height: number; children?: ReactNode }) {
  return (
    <group>
      {children}
      <mesh position={[0.012, 0, 0]} castShadow>
        <boxGeometry args={[0.02, height + 0.05, width + 0.05]} />
        <meshStandardMaterial color="#20252d" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}
