import { Label } from '../three/common';
import {
  Candle,
  DentistMirror,
  LEDSource,
  MeasuringRuler,
  MirrorStand,
  OpticalBench,
  ProjectionScreen,
  Protractor,
  RayBox,
  RearViewMirror,
  ShavingMirror,
  SphericalMirror,
  SteelSpoon,
  Torch,
  ArrowObject,
} from '../three/equipment';
import { CameraRig, FLOOR_Y, Spin } from '../three/Lab';
import { EQUIPMENT } from '../data/equipment';

function Item({ id }: { id: string }) {
  switch (id) {
    case 'concave-mirror':
      return <SphericalMirror f={-12} aperture={10} showStand={false} />;
    case 'convex-mirror':
      return <SphericalMirror f={12} aperture={10} showStand={false} />;
    case 'plane-mirror':
      return (
        <group>
          <SphericalMirror f={Infinity} aperture={10} showStand={false} />
          <group position={[0.03, -1.6, 0]}>
            <MirrorStand height={0.6} />
          </group>
        </group>
      );
    case 'optical-bench':
      return (
        <group scale={0.55}>
          <OpticalBench from={-50} to={50} y={0} />
        </group>
      );
    case 'ray-box':
      return (
        <group scale={1.8}>
          <RayBox />
        </group>
      );
    case 'torch':
      return (
        <group scale={1.8}>
          <Torch />
        </group>
      );
    case 'candle':
      return (
        <group position={[0, -0.6, 0]}>
          <Candle height={12} />
        </group>
      );
    case 'led':
      return (
        <group position={[0, -0.4, 0]}>
          <ArrowObject height={8} />
          <group position={[0, -0.12, 0]} scale={1}>
            <LEDSource />
          </group>
        </group>
      );
    case 'screen':
      return <ProjectionScreen width={16} height={16} />;
    case 'stand':
      return (
        <group position={[0, -0.6, 0]}>
          <MirrorStand height={1.2} />
        </group>
      );
    case 'ruler':
      return (
        <group rotation={[0.5, 0, 0]}>
          <MeasuringRuler length={15} />
        </group>
      );
    case 'protractor':
      return (
        <group rotation={[0.9, 0, 0]}>
          <Protractor radius={9} />
        </group>
      );
    case 'spoon':
      return (
        <group rotation={[0.5, 0, 0]} scale={1.3}>
          <SteelSpoon />
        </group>
      );
    case 'dentist':
      return (
        <group scale={1.8}>
          <DentistMirror />
        </group>
      );
    case 'shaving':
      return (
        <group scale={0.6} position={[0, 0.3, 0]}>
          <ShavingMirror />
        </group>
      );
    case 'rearview':
      return (
        <group scale={0.8}>
          <RearViewMirror />
        </group>
      );
    default:
      return null;
  }
}

export function LibraryScene({ id }: { id: string }) {
  const info = EQUIPMENT.find((e) => e.id === id);
  return (
    <group>
      <CameraRig shots={{ overview: { pos: [2.2, 1.4, 4.8], target: [-0.7, -0.15, 0] } }} sceneKey={`lib-${id}`} />
      <spotLight position={[3, 5, 4]} angle={0.6} penumbra={0.7} intensity={90} color="#ffffff" />
      <pointLight position={[-3, 1, 2]} intensity={6} color="#9cc2ff" />
      {/* pedestal */}
      <mesh position={[0, -1.25, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[1.5, 1.6, 0.2, 64]} />
        <meshStandardMaterial color="#141b25" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, -1.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.42, 1.48, 64]} />
        <meshBasicMaterial color="#3f8cff" toneMapped={false} />
      </mesh>
      <mesh position={[0, (FLOOR_Y - 1.35) / 2, 0]}>
        <cylinderGeometry args={[0.4, 0.6, -FLOOR_Y - 1.3, 24]} />
        <meshStandardMaterial color="#0e141c" />
      </mesh>
      <Spin speed={0.35}>
        <Item id={id} />
      </Spin>
      <Label position={[0, 1.35, 0]} tone="axis">
        {info?.name ?? ''}
      </Label>
    </group>
  );
}
