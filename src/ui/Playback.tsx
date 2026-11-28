import { PHASES, type Step } from '../data/types';
import { useLab } from '../store/lab';

const PHASE_SHORT: Record<string, string> = {
  INTRODUCE: 'Introduce',
  REVEAL: 'Reveal',
  EXPLAIN: 'Explain',
  DEMONSTRATE: 'Demonstrate',
  EXPERIMENT: 'Experiment',
  OBSERVE: 'Observe',
  REMEMBER: 'Remember',
};

export function PhaseChips({ steps }: { steps: Step[] }) {
  const stepIndex = useLab((s) => s.stepIndex);
  const goStep = useLab((s) => s.goStep);
  const cur = steps[Math.min(stepIndex, steps.length - 1)];
  const present = PHASES.filter((p) => steps.some((s) => s.phase === p));
  return (
    <div className="phases">
      {present.map((p) => {
        const first = steps.findIndex((s) => s.phase === p);
        const passed = steps.findIndex((s) => s.phase === p) < stepIndex && cur.phase !== p;
        return (
          <button type="button" key={p} className={`phase ${cur.phase === p ? 'on' : ''} ${passed ? 'passed' : ''}`} onClick={() => goStep(first)}>
            {PHASE_SHORT[p]}
          </button>
        );
      })}
    </div>
  );
}

function StepProgress({ duration }: { duration: number }) {
  const t = useLab((s) => s.stepTime);
  return (
    <div className="step-progress">
      <i style={{ width: `${Math.min(100, (t / duration) * 100)}%` }} />
    </div>
  );
}

export function PlaybackBar({ steps }: { steps: Step[] }) {
  const s = useLab();
  const idx = Math.min(s.stepIndex, steps.length - 1);
  const step = steps[idx];
  return (
    <div className="playbar">
      <StepProgress duration={step.duration} />
      <div className="playbar-row">
        <div className="pb-group">
          <button type="button" className="icon" title="Previous step (←)" onClick={() => s.goStep(idx - 1)} disabled={idx === 0}>
            ⏮
          </button>
          <button type="button" className="icon big" title="Play / pause (space)" onClick={() => (s.playing ? s.pause() : idx >= steps.length - 1 && s.stepTime >= step.duration ? s.replay() : s.play())}>
            {s.playing ? '❚❚' : '▶'}
          </button>
          <button type="button" className="icon" title="Next step (→)" onClick={() => s.goStep(Math.min(steps.length - 1, idx + 1))} disabled={idx >= steps.length - 1}>
            ⏭
          </button>
          <button type="button" className="icon" title="Replay from the start" onClick={() => s.replay()}>
            ↺
          </button>
          <span className="step-count">
            Step {idx + 1}/{steps.length}
          </span>
        </div>
        <div className="pb-group">
          <span className="pb-label">Speed</span>
          {[0.25, 0.5, 1, 2].map((v) => (
            <button type="button" key={v} className={`pill ${s.speed === v ? 'on' : ''}`} onClick={() => s.setSpeed(v)} title={v < 1 ? 'Slow motion' : ''}>
              {v === 0.25 ? '¼×' : v === 0.5 ? '½×' : `${v}×`}
            </button>
          ))}
          <button type="button" className={`pill ${s.stepMode ? 'on' : ''}`} onClick={() => s.toggle('stepMode')} title="Stop after every step and wait for you">
            Step-by-step
          </button>
        </div>
        <div className="pb-group">
          <button type="button" className={`pill ${s.showLabels ? 'on' : ''}`} onClick={() => s.toggle('showLabels')}>
            Labels
          </button>
          <button type="button" className={`pill ${s.showRays ? 'on' : ''}`} onClick={() => s.toggle('showRays')}>
            Rays
          </button>
          <button type="button" className="pill" onClick={() => s.resetCamera()} title="Return the camera to the lesson view">
            ⌖ Camera
          </button>
        </div>
      </div>
    </div>
  );
}
