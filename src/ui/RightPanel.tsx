import { useEffect, useRef, useState } from 'react';
import type { Step, TopicDef, Preset } from '../data/types';
import type { Params, ParamValue } from '../store/lab';
import { useLab } from '../store/lab';
import type { Computed } from '../scenes/compute';
import { str } from '../scenes/compute';
import { ControlPanel } from './Controls';
import { ExperimentsPanel } from './Experiments';
import { magnificationCurve } from '../physics/models';
import { useRayT } from '../three/common';
import { drawScreen } from '../three/screenTexture';
import { fmt } from '../physics/mirror';
import { EQUIPMENT } from '../data/equipment';
import { TOPICS } from '../data/topics';

export function liveCaption(comp: Computed, t: number): string | null {
  let c: string | null = null;
  for (const cap of comp.captions) if (t >= cap.at) c = cap.text;
  return c;
}

function NowCard({ step, comp }: { step: Step; comp: Computed }) {
  const t = useRayT();
  const live = step.rays === 'animate' ? liveCaption(comp, t) : null;
  return (
    <section className="card now">
      <div className="now-head">
        <span className={`phase-tag ph-${step.phase.toLowerCase()}`}>{step.phase}</span>
        <h3>{step.title}</h3>
      </div>
      <ul className="steps-text">
        {step.text.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ul>
      {live && (
        <div className="live" key={live}>
          <span className="dot" /> {live}
        </div>
      )}
    </section>
  );
}

function MagGraph({ params, comp }: { params: Params; comp: Computed }) {
  const kind = str(params, 'kind', 'concave') as 'concave' | 'convex' | 'plane';
  const focal = Number(params.focal ?? 15);
  const pts = magnificationCurve(kind, focal, 90);
  const W = 300;
  const H = 170;
  const mMax = 5;
  const X = (u: number) => 28 + (u / 90) * (W - 36);
  const Y = (m: number) => H / 2 - (Math.max(-mMax, Math.min(mMax, m)) / mMax) * (H / 2 - 12);
  const segs: string[] = [];
  let cur: string[] = [];
  let lastM: number | null = null;
  for (const p of pts) {
    if (lastM !== null && Math.sign(lastM) !== Math.sign(p.y) && Math.abs(lastM - p.y) > 2) {
      segs.push(cur.join(' '));
      cur = [];
    }
    cur.push(`${X(p.x)},${Y(p.y)}`);
    lastM = p.y;
  }
  segs.push(cur.join(' '));
  const s = comp.bench?.sol;
  return (
    <section className="card">
      <h4>Magnification vs object distance</h4>
      <svg viewBox={`0 0 ${W} ${H}`} className="graph">
        <rect x={28} y={0} width={W - 36} height={H} fill="#0e1520" />
        {[-4, -2, 0, 2, 4].map((m) => (
          <g key={m}>
            <line x1={28} x2={W - 8} y1={Y(m)} y2={Y(m)} stroke={m === 0 ? '#4da3ff' : '#1f2b3a'} />
            <text x={22} y={Y(m) + 3} fontSize={9} fill="#7f8ea3" textAnchor="end">
              {m}
            </text>
          </g>
        ))}
        {[-1, 1].map((m) => (
          <line key={m} x1={28} x2={W - 8} y1={Y(m)} y2={Y(m)} stroke="#2c3b50" strokeDasharray="3 3" />
        ))}
        {kind !== 'plane' && <line x1={X(focal)} x2={X(focal)} y1={0} y2={H} stroke="#ffd23f" strokeDasharray="4 3" opacity={0.6} />}
        {kind === 'concave' && <line x1={X(2 * focal)} x2={X(2 * focal)} y1={0} y2={H} stroke="#4da3ff" strokeDasharray="4 3" opacity={0.5} />}
        {segs.map((d, i) => (
          <polyline key={i} points={d} fill="none" stroke="#b9c7d8" strokeWidth={1.6} />
        ))}
        {s && Number.isFinite(s.m) && Number.isFinite(s.u) && (
          <circle cx={X(Math.abs(s.u))} cy={Y(s.m)} r={5} fill={s.m < 0 ? '#ff9a3c' : '#b57cff'} stroke="#fff" />
        )}
        <text x={W - 10} y={H - 4} fontSize={9} fill="#7f8ea3" textAnchor="end">
          |u| (cm) →
        </text>
        {kind !== 'plane' && (
          <text x={X(focal) + 3} y={10} fontSize={9} fill="#ffd23f">
            F
          </text>
        )}
        {kind === 'concave' && (
          <text x={X(2 * focal) + 3} y={10} fontSize={9} fill="#4da3ff">
            C
          </text>
        )}
      </svg>
      <p className="muted small">Orange: real &amp; inverted (m &lt; 0). Purple: virtual &amp; erect (m &gt; 0). Dashed lines: m = ±1.</p>
    </section>
  );
}

function ScreenView({ comp, objectType, aperture }: { comp: Computed; objectType: string; aperture: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current || !comp.screen || !comp.bench) return;
    drawScreen(ref.current.getContext('2d')!, 220, 220, comp.screen, comp.bench, objectType, aperture);
  }, [comp, objectType, aperture]);
  if (!comp.screen) return null;
  return (
    <section className="card">
      <h4>What the screen shows</h4>
      <div className="screen-view">
        <canvas ref={ref} width={220} height={220} />
        <div className={`screen-badge ${comp.screen.imageOnScreen ? 'ok' : ''}`}>
          {comp.screen.canFormImage ? (comp.screen.imageOnScreen ? 'Sharp real image' : 'Blurred – move the screen') : 'No image can form'}
        </div>
      </div>
    </section>
  );
}

function Readouts({ comp }: { comp: Computed }) {
  return (
    <section className="card">
      <h4>Live measurements</h4>
      <div className="readouts">
        {comp.readouts.map((r) => (
          <div key={r.label} className={`ro ro-${r.tone ?? 'neutral'}`}>
            <span>{r.label}</span>
            <b>{r.value}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

export function RightPanel({
  topic,
  params,
  comp,
  step,
  onChange,
  onSet,
  onPreset,
  onReset,
}: {
  topic: TopicDef;
  params: Params;
  comp: Computed;
  step: Step;
  onChange: (k: string, v: ParamValue) => void;
  onSet: (p: Params) => void;
  onPreset: (p: Preset) => void;
  onReset: () => void;
}) {
  const goStep = useLab((s) => s.goStep);
  const [defsOpen, setDefsOpen] = useState(false);
  const chapterIdx = TOPICS.findIndex((t) => t.id === topic.id);
  return (
    <aside className="right">
      <header className="topic-head">
        <div className="eyebrow">
          Topic {chapterIdx + 1} · {topic.icon}
        </div>
        <h2>{topic.title}</h2>
        <p className="intro">{topic.intro}</p>
      </header>
      <NowCard step={step} comp={comp} />

      {topic.id === 'experiments' ? (
        <section className="card">
          <h4>Experiments &amp; challenges</h4>
          <ExperimentsPanel params={params} comp={comp} set={onSet} goStep={goStep} />
        </section>
      ) : (
        <section className="card">
          <h4>Try it yourself</h4>
          <ControlPanel controls={topic.controls} params={params} onChange={onChange} presets={topic.presets?.(params)} onPreset={onPreset} onReset={onReset} />
        </section>
      )}

      {(topic.scene === 'screen' || comp.screen) && <ScreenView comp={comp} objectType={str(params, topic.id === 'experiments' ? 'xsource' : 'objectType', 'arrow')} aperture={Number(params.aperture ?? 12)} />}
      {topic.id === 'magnification' && <MagGraph params={params} comp={comp} />}
      {!(topic.id === 'experiments' && comp.extra.hideAnswers) && <Readouts comp={comp} />}

      <section className="card">
        <h4>Observations</h4>
        <ul className="obs">
          {(topic.id === 'experiments' && comp.extra.hideAnswers ? ['Make your prediction first — the results appear after you check.'] : comp.observations).map((o, i) => (
            <li key={i}>{o}</li>
          ))}
        </ul>
      </section>

      {!(topic.id === 'experiments' && comp.extra.hideAnswers) && (
        <section className="card">
          <h4>Formulas</h4>
          <div className="formulas">
            {topic.formulas.map((f) => (
              <code key={f} className="f-main">
                {f}
              </code>
            ))}
            {comp.formulas.map((f) => (
              <code key={f} className="f-live">
                {f}
              </code>
            ))}
          </div>
          <p className="muted small">Cartesian sign convention: distances measured from P; along the incident light = +, against it = −. Heights above the axis = +.</p>
        </section>
      )}

      <section className="card">
        <button type="button" className="defs-toggle" onClick={() => setDefsOpen(!defsOpen)}>
          {defsOpen ? '▾' : '▸'} Definitions ({topic.definitions.length})
        </button>
        {defsOpen && (
          <dl className="defs">
            {topic.definitions.map((d) => (
              <div key={d.term}>
                <dt>{d.term}</dt>
                <dd>{d.text}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <section className="card remember">
        <h4>★ Remember</h4>
        <p>{topic.takeaway(params)}</p>
        {fmt(0) && null}
      </section>
    </aside>
  );
}

export function LibraryPanel({ id, onUse }: { id: string; onUse: (dropParams: Params) => void }) {
  const info = EQUIPMENT.find((e) => e.id === id)!;
  const setTopic = useLab((s) => s.setTopic);
  return (
    <aside className="right">
      <header className="topic-head">
        <div className="eyebrow">Equipment library · {info.kind}</div>
        <h2>{info.name}</h2>
      </header>
      <section className="card">
        <ul className="obs">
          {info.description.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <p className="muted small">Drag to rotate · scroll to zoom · it spins slowly so you can inspect it.</p>
      </section>
      {info.drop && (
        <section className="card">
          <h4>Use it in the lab</h4>
          <p className="muted small">Drag the card from the shelf onto the 3D view, or press the button.</p>
          <button type="button" className="btn" onClick={() => onUse(info.drop!)}>
            Place on the lab bench →
          </button>
        </section>
      )}
      <section className="card">
        <h4>Seen in these topics</h4>
        <div className="used-in">
          {info.usedIn.map((t) => {
            const topic = TOPICS.find((x) => x.id === t);
            return topic ? (
              <button key={t} type="button" className="pill" onClick={() => setTopic(t)}>
                {topic.icon} {topic.title}
              </button>
            ) : null;
          })}
        </div>
      </section>
    </aside>
  );
}
