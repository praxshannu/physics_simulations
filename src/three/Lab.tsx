import * as THREE from 'three';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';

// keep camera moves in real time even if the tab was briefly throttled
gsap.ticker.lagSmoothing(0);
import { useLab } from '../store/lab';
import { makeCanvasTexture, useStepInfo } from './common';

export const BENCH_Y = -1.6; // world y of the optical bench rail top
export const TABLE_Y = -1.86; // world y of the table top
export const FLOOR_Y = -9.2;

export interface Shot {
  pos: [number, number, number];
  target: [number, number, number];
}
export type Shots = Record<string, Shot>;

/* ------------------------------------------------------------------ the room */
export function LabRoom({ tableWidth = 26, tableDepth = 8, tableZ = 0 }: { tableWidth?: number; tableDepth?: number; tableZ?: number }) {
  const floorTex = useMemo(
    () =>
      makeCanvasTexture(512, 512, (g) => {
        g.fillStyle = '#0b1018';
        g.fillRect(0, 0, 512, 512);
        g.strokeStyle = 'rgba(90,120,160,0.13)';
        g.lineWidth = 2;
        for (let i = 0; i <= 512; i += 64) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i, 512);
          g.stroke();
          g.beginPath();
          g.moveTo(0, i);
          g.lineTo(512, i);
          g.stroke();
        }
      }),
    [],
  );
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(14, 14);
  const topTex = useMemo(
    () =>
      makeCanvasTexture(1024, 256, (g) => {
        const grd = g.createLinearGradient(0, 0, 0, 256);
        grd.addColorStop(0, '#1c232e');
        grd.addColorStop(1, '#151b24');
        g.fillStyle = grd;
        g.fillRect(0, 0, 1024, 256);
        for (let i = 0; i < 1400; i++) {
          g.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
          g.fillRect(Math.random() * 1024, Math.random() * 256, 2, 2);
        }
      }),
    [],
  );
  const legX = tableWidth / 2 - 0.5;
  const legZ = tableDepth / 2 - 0.4;
  const legH = TABLE_Y - FLOOR_Y - 0.12;
  return (
    <group>
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
        <planeGeometry args={[140, 140]} />
        <meshStandardMaterial map={floorTex} roughness={0.85} metalness={0.1} />
      </mesh>
      {/* back wall with soft panels */}
      <mesh position={[0, 3, -16]} receiveShadow>
        <planeGeometry args={[140, 40]} />
        <meshStandardMaterial color="#0d131c" roughness={0.95} />
      </mesh>
      {[-24, -12, 0, 12, 24].map((x) => (
        <mesh key={x} position={[x, 2.5, -15.9]}>
          <planeGeometry args={[10, 9]} />
          <meshStandardMaterial color="#111a26" roughness={0.8} />
        </mesh>
      ))}
      {/* lab table */}
      <group position={[0, 0, tableZ]}>
        <mesh position={[0, TABLE_Y - 0.07, 0]} castShadow receiveShadow>
          <boxGeometry args={[tableWidth, 0.14, tableDepth]} />
          <meshStandardMaterial map={topTex} roughness={0.55} metalness={0.15} />
        </mesh>
        <mesh position={[0, TABLE_Y - 0.14, tableDepth / 2 - 0.02]}>
          <boxGeometry args={[tableWidth, 0.04, 0.04]} />
          <meshStandardMaterial color="#4d7cb8" emissive="#2a5c9a" emissiveIntensity={0.6} />
        </mesh>
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}${sz}`} position={[sx * legX, TABLE_Y - 0.14 - legH / 2, sz * legZ]} castShadow>
              <boxGeometry args={[0.18, legH, 0.18]} />
              <meshStandardMaterial color="#2b323d" metalness={0.7} roughness={0.35} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ lighting + reflections */
export function LabLighting() {
  return (
    <>
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#9cc2ff', '#1a1208', 0.35]} />
      <directionalLight
        position={[6, 10, 7]}
        intensity={1.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0004}
      />
      <spotLight position={[-8, 9, 4]} angle={0.5} penumbra={0.8} intensity={60} color="#bcd4ff" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 6, -2]} scale={[12, 2, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.4} position={[-8, 2, 3]} scale={[4, 6, 1]} rotation-y={Math.PI / 2} color="#cfe0ff" />
        <Lightformer form="rect" intensity={1.2} position={[8, 2, 3]} scale={[4, 6, 1]} rotation-y={-Math.PI / 2} color="#ffe6cc" />
        <Lightformer form="ring" intensity={1.5} position={[0, 1, 9]} scale={3} color="#ffffff" />
        <Lightformer form="rect" intensity={0.6} position={[0, -4, 0]} scale={[20, 20, 1]} rotation-x={-Math.PI / 2} color="#203048" />
      </Environment>
    </>
  );
}

export function TableShadows({ y = TABLE_Y + 0.002 }: { y?: number }) {
  return <ContactShadows position={[0, y, 0]} opacity={0.55} scale={30} blur={2.4} far={4} resolution={512} frames={1} />;
}

/* ------------------------------------------------------------------ camera rig */
export function CameraRig({ shots, sceneKey }: { shots: Shots; sceneKey: string }) {
  const { camera, controls, size } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: any; size: { width: number; height: number } };
  const shot = useStepInfo((s) => s.shot);
  // shots are framed for a 1.6:1 viewport; pull the camera back on narrower screens
  const aspect = size.width / Math.max(1, size.height);
  const k = Math.max(1, 1.6 / aspect);
  const nonce = useLab((s) => s.cameraNonce);
  const userCamera = useLab((s) => s.userCamera);
  const shotsRef = useRef(shots);
  shotsRef.current = shots;

  useEffect(() => {
    if (!controls || userCamera) return;
    const s = shotsRef.current[shot] ?? shotsRef.current.side ?? shotsRef.current.overview ?? Object.values(shotsRef.current)[0];
    if (!s) return;
    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
    const dur = 1.6;
    const pos = [0, 1, 2].map((i) => s.target[i] + (s.pos[i] - s.target[i]) * k);
    gsap.to(camera.position, { x: pos[0], y: pos[1], z: pos[2], duration: dur, ease: 'power2.inOut', onUpdate: () => controls.update() });
    gsap.to(controls.target, { x: s.target[0], y: s.target[1], z: s.target[2], duration: dur, ease: 'power2.inOut', onUpdate: () => controls.update() });
  }, [shot, nonce, sceneKey, controls, camera, userCamera, Math.round(k * 10)]);
  return null;
}

export function Controls() {
  const setUserCamera = useLab((s) => s.setUserCamera);
  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={0.6}
      maxDistance={40}
      maxPolarAngle={Math.PI * 0.62}
      onStart={(e: any) => {
        // only a real user drag (not GSAP updates) marks the camera as user-controlled
        if (e?.target?.domElement) {
          gsap.killTweensOf(e.target.object.position);
          gsap.killTweensOf(e.target.target);
          setUserCamera(true);
        }
      }}
    />
  );
}

/* ------------------------------------------------------------------ dragging things along the bench */
export function useAxisDrag(onX: (worldX: number) => void, plane: 'xy' | 'xz' = 'xy', planeConst = 0) {
  const { camera, gl, controls } = useThree() as unknown as { camera: THREE.Camera; gl: THREE.WebGLRenderer; controls: any };
  const dragging = useRef(false);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const onXRef = useRef(onX);
  onXRef.current = onX;
  useEffect(() => {
    const el = gl.domElement;
    const move = (ev: PointerEvent) => {
      if (!dragging.current) return;
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const pl =
        plane === 'xy' ? new THREE.Plane(new THREE.Vector3(0, 0, 1), -planeConst) : new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeConst);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(pl, hit)) onXRef.current(plane === 'xy' ? hit.x : hit.x);
    };
    const up = () => {
      if (!dragging.current) return;
      dragging.current = false;
      if (controls) controls.enabled = true;
      el.style.cursor = '';
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [camera, gl, controls, ray, plane, planeConst]);
  return {
    onPointerDown: (e: any) => {
      e.stopPropagation();
      dragging.current = true;
      if (controls) controls.enabled = false;
      gl.domElement.style.cursor = 'grabbing';
    },
    onPointerOver: () => {
      if (!dragging.current) gl.domElement.style.cursor = 'grab';
    },
    onPointerOut: () => {
      if (!dragging.current) gl.domElement.style.cursor = '';
    },
  };
}

/** Gentle idle motion for turntables. */
export function Spin({ children, speed = 0.4 }: { children: React.ReactNode; speed?: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * speed;
  });
  return <group ref={ref}>{children}</group>;
}
