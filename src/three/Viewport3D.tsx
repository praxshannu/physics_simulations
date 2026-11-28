import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import * as THREE from 'three';
import { Controls, LabLighting, TableShadows } from './Lab';
import { LabelOverlay, LabelProjector } from './common';

export function Viewport3D({ children }: { children: React.ReactNode }) {
  return (
    <div className="canvas-wrap">
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 40, position: [-3.6, 1.9, 8.6], near: 0.05, far: 200 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05, preserveDrawingBuffer: false }}
    >
      <color attach="background" args={['#05080d']} />
      <fog attach="fog" args={['#05080d', 22, 60]} />
      <LabLighting />
      <Suspense fallback={null}>
        {children}
        <TableShadows />
      </Suspense>
      <Controls />
      <LabelProjector />
    </Canvas>
    <LabelOverlay />
    </div>
  );
}
