import type { TopicDef } from '../data/types';
import type { Params } from '../store/lab';
import type { Computed } from './compute';
import { bool, num, str } from './compute';
import { BenchScene } from './BenchScene';
import { FocusScene, LightScene, PlaneMirrorScene, ReflectionScene, SphereScene } from './OtherScenes';
import { AppsScene } from './AppsScene';
import { LabRoom } from '../three/Lab';

export function SceneHost({ topic, params, comp, setParam }: { topic: TopicDef; params: Params; comp: Computed; setParam: (k: string, v: number | string | boolean) => void }) {
  const k = topic.id;
  const common = { comp, params, setParam, sceneKey: k };
  let scene: React.ReactNode;
  let table = true;
  switch (topic.scene) {
    case 'light':
      scene = <LightScene {...common} />;
      break;
    case 'reflection':
      scene = <ReflectionScene {...common} />;
      break;
    case 'laws':
      scene = <ReflectionScene {...common} laws />;
      break;
    case 'plane':
      scene = <PlaneMirrorScene {...common} />;
      break;
    case 'parts':
    case 'radius':
      table = false;
      scene = <SphereScene {...common} />;
      break;
    case 'focus':
      scene = <FocusScene {...common} />;
      break;
    case 'apps':
      table = str(params, 'app', 'shaving') !== 'solar';
      scene = <AppsScene {...common} />;
      break;
    case 'screen':
      scene = <BenchScene {...common} showScreen />;
      break;
    case 'experiments': {
      const exp = str(params, 'exp', 'focal');
      const showScreen = exp === 'focal' || exp === 'capture' || (exp === 'sandbox' && bool(params, 'xscreenOn', true));
      const guess = (exp === 'construct' || exp === 'imagepos') && bool(params, 'guessOn', false) ? { x: num(params, 'gx', -20), y: num(params, 'gy', 0) } : null;
      scene = (
        <BenchScene
          {...common}
          keys={{ u: 'xu', ho: 'xho', screen: 'xscreen', objectType: 'xsource', atInfinity: 'xinf' }}
          showScreen={showScreen}
          mystery={exp === 'identify' && !bool(params, 'revealed', false)}
          guess={guess}
        />
      );
      break;
    }
    case 'bench':
    default:
      scene = <BenchScene {...common} showSpoon={k === 'concave-mirror' || k === 'convex-mirror'} />;
  }
  return (
    <group>
      <LabRoom tableWidth={table ? 26 : 0.001} tableDepth={table ? 8 : 0.001} />
      {scene}
    </group>
  );
}
