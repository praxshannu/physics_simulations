import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLab, type Params, type ParamValue } from './store/lab';
import { TOPICS, paramsFor, topicById, topicIndex } from './data/topics';
import type { Preset } from './data/types';
import { compute, str } from './scenes/compute';
import { SceneHost } from './scenes/SceneHost';
import { LibraryScene } from './scenes/LibraryScene';
import { Viewport3D } from './three/Viewport3D';
import { useStepInfo, useRayT } from './three/common';
import { Diagram2D } from './diagram/Diagram2D';
import { Sidebar } from './ui/Sidebar';
import { PhaseChips, PlaybackBar } from './ui/Playback';
import { LibraryPanel, RightPanel, liveCaption } from './ui/RightPanel';
import { EQUIPMENT } from './data/equipment';
import { TRAY } from './ui/Experiments';

export default function App() {
  const topicId = useLab((s) => s.topicId);
  const view = useLab((s) => s.view);
  const mode = useLab((s) => s.mode);
  const stored = useLab((s) => s.params[topicId]);
  const stepIndex = useLab((s) => s.stepIndex);
  const libraryItem = useLab((s) => s.libraryItem);
  const lab = useLab.getState;

  const topic = topicById(topicId);
  const params = useMemo(() => paramsFor(topic, stored), [topic, stored]);
  const comp = useMemo(() => compute(topic.scene, params, topic.id), [topic, params]);
  const steps = useMemo(() => topic.steps(params), [topic, params]);
  const idx = Math.min(stepIndex, steps.length - 1);
  const step = steps[idx];

  /* ---------------- sync current step into the animation store */
  useEffect(() => {
    useStepInfo.getState().set({
      rays: step.rays,
      duration: step.duration,
      focus: step.focus ?? [],
      labels: step.labels ?? true,
      shot: view === 'library' ? 'overview' : step.shot,
      phase: step.phase,
    });
  }, [step, view]);

  /* ---------------- guided-tour steps apply their own parameter presets */
  useEffect(() => {
    if (step.params) lab().setParams(topic.id, step.params);
    if (idx === steps.length - 1 && topic.id !== 'experiments') lab().markComplete(topic.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.id, idx]);

  /* ---------------- playback clock */
  const durations = useRef<number[]>([]);
  durations.current = steps.map((s) => s.duration);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      lab().tick(dt, durations.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- parameter changes from the learner */
  const interact = useCallback(() => {
    const s = lab();
    const cur = steps[Math.min(s.stepIndex, steps.length - 1)];
    if (topic.id !== 'experiments' && (cur.rays === 'hide' || cur.params)) {
      const e = steps.findIndex((x) => x.phase === 'EXPERIMENT');
      if (e >= 0) s.goStep(e);
    }
    if (topic.id !== 'experiments') s.pause();
  }, [steps, topic.id, lab]);

  const setParam = useCallback(
    (k: string, v: ParamValue) => {
      const c = topic.controls.find((x) => x.key === k);
      const linked = c?.link ? c.link(v, params) : {};
      lab().setParams(topic.id, { [k]: v, ...linked });
      interact();
    },
    [topic, params, interact, lab],
  );
  const setMany = useCallback((p: Params) => lab().setParams(topic.id, p), [topic.id, lab]);
  const onPreset = useCallback(
    (p: Preset) => {
      lab().setParams(topic.id, p.params);
      interact();
      // replay the ray animation for the new case
      const s = lab();
      const anim = steps.findIndex((x) => x.phase === 'EXPERIMENT');
      if (anim >= 0) s.goStep(anim);
    },
    [topic.id, interact, steps, lab],
  );

  /* ---------------- keyboard shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const s = lab();
      if (e.code === 'Space') {
        e.preventDefault();
        if (s.playing) s.pause();
        else s.play();
      } else if (e.key === 'ArrowRight') s.goStep(Math.min(durations.current.length - 1, s.stepIndex + 1));
      else if (e.key === 'ArrowLeft') s.goStep(Math.max(0, s.stepIndex - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lab]);

  /* ---------------- equipment drop into the lab bench */
  const placeEquipment = useCallback((drop: Params) => {
    const s = lab();
    const ex = topicById('experiments');
    s.setParams('experiments', { ...paramsFor(ex, s.params.experiments), exp: 'sandbox', revealed: false, xinf: false, ...drop });
    s.setTopic('experiments');
    setTimeout(() => lab().goStep(1), 0);
  }, [lab]);
  const [dropHover, setDropHover] = useState(false);

  const ti = topicIndex(topic.id);
  const prev = TOPICS[ti - 1];
  const next = TOPICS[ti + 1];
  const goNext = () => {
    lab().markComplete(topic.id);
    if (next) lab().setTopic(next.id);
  };

  /* ---------------- 2D-drag hooks */
  const benchKeys = topic.id === 'experiments' ? { u: 'xu', screen: 'xscreen' } : { u: 'u', screen: 'screen' };
  const isBench = ['bench', 'screen', 'experiments'].includes(topic.scene) && !(topic.id === 'experiments' && (str(params, 'exp') === 'quiz'));

  const showTray = view === 'topic' && topic.id === 'experiments' && str(params, 'exp') === 'sandbox';

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">◐</span>
          <div>
            <b>Optics Lab</b>
            <small>Light · Reflection · Mirrors</small>
          </div>
        </div>
        <div className="mode-toggle">
          <button type="button" className={mode === '3d' ? 'on' : ''} onClick={() => lab().setMode('3d')}>
            🧪 3D Laboratory
          </button>
          <button type="button" className={mode === '2d' ? 'on' : ''} onClick={() => lab().setMode('2d')} disabled={view === 'library'}>
            📐 2D Ray Diagram
          </button>
        </div>
        <div className="nav-btns">
          <button type="button" className="btn-ghost" disabled={!prev || view === 'library'} onClick={() => prev && lab().setTopic(prev.id)}>
            ← Previous
          </button>
          <button type="button" className="btn" disabled={!next || view === 'library'} onClick={goNext}>
            Next topic →
          </button>
        </div>
      </header>

      <div className="main">
        <Sidebar />
        <main className="center">
          {view === 'topic' && (
            <div className="center-top">
              <PhaseChips steps={steps} />
            </div>
          )}
          <div
            className={`viewport ${dropHover ? 'drop-hover' : ''}`}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('text/equipment')) {
                e.preventDefault();
                setDropHover(true);
              }
            }}
            onDragLeave={() => setDropHover(false)}
            onDrop={(e) => {
              setDropHover(false);
              const id = e.dataTransfer.getData('text/equipment');
              const item = EQUIPMENT.find((x) => x.id === id);
              if (item?.drop) placeEquipment(item.drop);
            }}
          >
            {view === 'library' ? (
              <>
                <Viewport3D>
                  <LibraryScene id={libraryItem} />
                </Viewport3D>
                <div className="shelf">
                  {EQUIPMENT.map((e) => (
                    <button
                      type="button"
                      key={e.id}
                      className={`shelf-item ${e.id === libraryItem ? 'on' : ''}`}
                      draggable={!!e.drop}
                      onDragStart={(ev) => ev.dataTransfer.setData('text/equipment', e.id)}
                      onClick={() => lab().setLibraryItem(e.id)}
                      title={e.drop ? 'Click to inspect · drag onto the lab to use it' : 'Click to inspect'}
                    >
                      <b>{e.name}</b>
                      <small>{e.kind}</small>
                    </button>
                  ))}
                </div>
              </>
            ) : mode === '3d' ? (
              <Viewport3D>
                <SceneHost topic={topic} params={params} comp={comp} setParam={setParam} />
              </Viewport3D>
            ) : (
              <Diagram2D
                model={comp.model}
                comp={comp}
                onDragObject={isBench && !str(params, 'atInfinity') ? (u) => setParam(benchKeys.u, u) : undefined}
                onDragScreen={isBench ? (d) => setParam(benchKeys.screen, d) : undefined}
                note={topic.scene === 'laws' && Number(params.elevation) > 0 ? 'Ray tilt out of the table is shown in the 3D lab.' : undefined}
              />
            )}
            {view === 'topic' && <CaptionOverlay title={step.title} comp={comp} rays={step.rays} />}
            {view === 'topic' && step.phase === 'REMEMBER' && (
              <div className="takeaway">
                <div className="takeaway-tag">★ Key takeaway</div>
                <p>{topic.takeaway(params)}</p>
                {next ? (
                  <button type="button" className="btn" onClick={goNext}>
                    Next: {next.title} →
                  </button>
                ) : (
                  <span className="muted">You finished the chapter! 🎉</span>
                )}
              </div>
            )}
            {showTray && (
              <div className="tray">
                <span>Equipment tray — drag onto the lab:</span>
                {TRAY.map((e) => (
                  <button
                    type="button"
                    key={e.id}
                    className="tray-item"
                    draggable
                    onDragStart={(ev) => ev.dataTransfer.setData('text/equipment', e.id)}
                    onClick={() => placeEquipment(e.drop!)}
                  >
                    {e.name}
                  </button>
                ))}
              </div>
            )}
            {dropHover && <div className="drop-hint">Drop to place it on the lab bench</div>}
          </div>
          {view === 'topic' && <PlaybackBar steps={steps} />}
        </main>
        {view === 'library' ? (
          <LibraryPanel id={libraryItem} onUse={placeEquipment} />
        ) : (
          <RightPanel
            topic={topic}
            params={params}
            comp={comp}
            step={step}
            onChange={setParam}
            onSet={setMany}
            onPreset={onPreset}
            onReset={() => {
              lab().resetParams(topic.id);
              lab().replay();
            }}
          />
        )}
      </div>
    </div>
  );
}

function CaptionOverlay({ title, comp, rays }: { title: string; comp: ReturnType<typeof compute>; rays: string }) {
  const t = useRayT();
  const live = rays === 'animate' ? liveCaption(comp, t) : null;
  return (
    <div className="caption">
      <b>{title}</b>
      {live && <span key={live}>{live}</span>}
    </div>
  );
}
