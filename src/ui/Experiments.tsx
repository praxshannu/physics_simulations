/**
 * Experiments & challenges panel – each experiment drives the shared optical bench
 * through the "experiments" topic parameters and checks the learner's answer against the physics engine.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Params, ParamValue } from '../store/lab';
import { useLab } from '../store/lab';
import type { Computed } from '../scenes/compute';
import { EXPERIMENTS, bool, num, str } from '../scenes/compute';
import { CONCAVE_CASE_LABEL, ConcaveCase, classifyConcave, fmt, fmtSigned, signedFocal, solveImage } from '../physics/mirror';
import { Slider } from './Controls';
import { QUIZ } from '../data/quiz';
import { EQUIPMENT } from '../data/equipment';

const rnd = (a: number, b: number, st = 0.5) => Math.round((a + Math.random() * (b - a)) / st) * st;

type Set = (p: Params) => void;

export function ExperimentsPanel({ params, comp, set, goStep }: { params: Params; comp: Computed; set: Set; goStep: (i: number) => void }) {
  const exp = str(params, 'exp', 'focal');
  const done = useLab((s) => s.experimentsDone);
  const choose = (id: string) => {
    const base: Params = { exp: id, revealed: false, guessOn: false, xinf: id === 'focal', xho: 4, xsource: id === 'capture' || id === 'focal' ? 'candle' : 'arrow' };
    if (id === 'focal') Object.assign(base, { xkind: 'concave', xfocal: rnd(9, 22), xscreen: 45 });
    if (id === 'imagepos') Object.assign(base, newImagePos());
    if (id === 'capture') {
      const f = rnd(10, 18);
      const u = rnd(f * 1.3, f * 3);
      const v = Math.abs(solveImage(-u, 4, -f).v);
      // start the screen well away from the sharp position
      Object.assign(base, { xkind: 'concave', xfocal: f, xu: u, xscreen: v > 45 ? 12 : 85 });
    }
    if (id === 'identify') Object.assign(base, { xkind: Math.random() < 0.5 ? 'concave' : 'convex', xfocal: rnd(10, 18), xu: 40 });
    if (id === 'compare') Object.assign(base, newCompare());
    if (id === 'positions') Object.assign(base, { xkind: 'concave', xfocal: 15, xu: 60, visited: '' });
    if (id === 'construct') Object.assign(base, { ...newImagePos(), r1: true, r2: false, r3: false, r4: false, gx: -20, gy: 0, guessOn: true });
    if (id === 'predict') Object.assign(base, newPredict());
    if (id === 'sandbox') Object.assign(base, { xkind: str(params, 'xkind', 'concave'), xfocal: 15, xu: 45, xscreen: 30, xscreenOn: true, xsource: 'candle' });
    set(base);
    goStep(1);
  };
  return (
    <div className="exp">
      <div className="exp-list">
        {EXPERIMENTS.map((e) => (
          <button type="button" key={e.id} className={`exp-item ${exp === e.id ? 'on' : ''} ${done[e.id] ? 'done' : ''}`} onClick={() => choose(e.id)}>
            {done[e.id] ? '✓ ' : ''}
            {e.label}
          </button>
        ))}
      </div>
      <div className="exp-body">
        {exp === 'focal' && <FocalExp params={params} comp={comp} set={set} again={() => choose('focal')} />}
        {exp === 'imagepos' && <ImagePosExp params={params} set={set} again={() => choose('imagepos')} goStep={goStep} />}
        {exp === 'capture' && <CaptureExp params={params} comp={comp} set={set} again={() => choose('capture')} />}
        {exp === 'identify' && <IdentifyExp params={params} comp={comp} set={set} again={() => choose('identify')} />}
        {exp === 'compare' && <CompareExp params={params} set={set} again={() => choose('compare')} goStep={goStep} />}
        {exp === 'positions' && <PositionsExp params={params} set={set} />}
        {exp === 'construct' && <ConstructExp params={params} set={set} again={() => choose('construct')} />}
        {exp === 'predict' && <PredictExp params={params} set={set} again={() => choose('predict')} goStep={goStep} />}
        {exp === 'quiz' && <Quiz />}
        {exp === 'sandbox' && <Sandbox params={params} comp={comp} set={set} />}
      </div>
    </div>
  );
}

function newImagePos(): Params {
  const kind = Math.random() < 0.7 ? 'concave' : 'convex';
  const f = rnd(8, 18, 1);
  let u = rnd(f * 1.2, f * 3.2, 1);
  if (kind === 'concave' && Math.random() < 0.25) u = rnd(f * 0.35, f * 0.8, 1);
  if (Math.abs(u - f) < 1) u += 3;
  return { xkind: kind, xfocal: f, xu: u, xho: 4 };
}
function newCompare(): Params {
  const f = 12;
  const pool = [36, 30, 24, 18, 15.5, 8, 6];
  const a = pool[Math.floor(Math.random() * pool.length)];
  let b = pool[Math.floor(Math.random() * pool.length)];
  while (b === a) b = pool[Math.floor(Math.random() * pool.length)];
  return { xkind: 'concave', xfocal: f, cmpA: a, cmpB: b, xu: a, cmpView: 'A' };
}
function newPredict(): Params {
  const kind = Math.random() < 0.65 ? 'concave' : 'convex';
  const f = 15;
  const us = kind === 'concave' ? [50, 30, 22, 9] : [50, 25, 10];
  return { xkind: kind, xfocal: f, xu: us[Math.floor(Math.random() * us.length)], pNature: '', pOrient: '', pSize: '' };
}

function Task({ children }: { children: React.ReactNode }) {
  return <div className="task">{children}</div>;
}
function Feedback({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  if (ok === null) return null;
  return <div className={`feedback ${ok ? 'ok' : 'bad'}`}>{children}</div>;
}
function NumInput({ label, value, onChange, unit = 'cm' }: { label: string; value: string; onChange: (s: string) => void; unit?: string }) {
  return (
    <label className="numin">
      <span>{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" placeholder="e.g. −22.5" />
      <em>{unit}</em>
    </label>
  );
}
const parseNum = (s: string) => Number(s.replace('−', '-').replace(',', '.'));

function useDone(id: string) {
  const setDone = useLab((s) => s.setExperimentDone);
  return () => setDone(id);
}

function ScreenSlider({ params, set }: { params: Params; set: Set }) {
  return (
    <Slider
      c={{ key: 'xscreen', label: 'Screen distance from mirror', type: 'slider', min: 2, max: 100, step: 0.5, unit: 'cm', help: 'You can also drag the screen on the bench.' }}
      value={num(params, 'xscreen', 30)}
      onChange={(v) => set({ xscreen: v })}
    />
  );
}
function Sharpness({ comp }: { comp: Computed }) {
  const s = comp.screen;
  if (!s) return null;
  const pct = Math.round(s.sharpness * 100);
  return (
    <div className="meter">
      <div className="meter-row">
        <span>Image sharpness</span>
        <b>{s.canFormImage ? `${pct}%` : '—'}</b>
      </div>
      <div className="bar">
        <i style={{ width: `${pct}%`, background: pct > 93 ? 'var(--green)' : 'var(--amber)' }} />
      </div>
    </div>
  );
}

/* 1 ------------------------------------------------------------ */
function FocalExp({ params, comp, set, again }: { params: Params; comp: Computed; set: Set; again: () => void }) {
  const [ans, setAns] = useState('');
  const [ok, setOk] = useState<boolean | null>(null);
  const markDone = useDone('focal');
  const f = num(params, 'xfocal', 15);
  return (
    <>
      <Task>
        <b>Goal:</b> find the focal length of this concave mirror.
        <br />A very distant object (the Sun) sends parallel rays. Slide the screen until the image is as sharp as possible — that point is F.
      </Task>
      <ScreenSlider params={params} set={set} />
      <Sharpness comp={comp} />
      <NumInput label="Your focal length" value={ans} onChange={setAns} />
      <div className="row">
        <button
          type="button"
          className="btn"
          onClick={() => {
            const v = Math.abs(parseNum(ans));
            const good = Math.abs(v - f) <= 0.6;
            setOk(good);
            if (good) markDone();
          }}
        >
          Check
        </button>
        <button type="button" className="btn-ghost" onClick={() => set({ revealed: true })}>
          Reveal
        </button>
        <button type="button" className="btn-ghost" onClick={() => { setAns(''); setOk(null); again(); }}>
          New mirror
        </button>
      </div>
      <Feedback ok={ok}>{ok ? `Correct! f = ${fmt(f)} cm. The sharp image of a distant object forms at F.` : 'Not quite. Move the screen until sharpness is close to 100%, then read the distance.'}</Feedback>
      {bool(params, 'revealed') && <p className="muted">Answer: f = {fmt(f)} cm (R = {fmt(2 * f)} cm).</p>}
    </>
  );
}

/* 2 ------------------------------------------------------------ */
function ImagePosExp({ params, set, again, goStep }: { params: Params; set: Set; again: () => void; goStep: (i: number) => void }) {
  const [ans, setAns] = useState('');
  const [ok, setOk] = useState<boolean | null>(null);
  const markDone = useDone('imagepos');
  const kind = str(params, 'xkind', 'concave') as 'concave' | 'convex';
  const f = signedFocal(kind, num(params, 'xfocal', 15));
  const u = -num(params, 'xu', 30);
  const sol = solveImage(u, 4, f);
  return (
    <>
      <Task>
        A <b>{kind}</b> mirror has f = <b>{fmtSigned(f)} cm</b>. The object is at u = <b>{fmt(u)} cm</b>.
        <br />Use 1/v + 1/u = 1/f to find v (remember the sign!).
      </Task>
      <NumInput label="Your v" value={ans} onChange={setAns} />
      <div className="row">
        <button
          type="button"
          className="btn"
          onClick={() => {
            const v = parseNum(ans);
            const good = Number.isFinite(v) && Math.abs(v - sol.v) <= Math.max(0.5, Math.abs(sol.v) * 0.03);
            setOk(good);
            set({ revealed: true, guessOn: Number.isFinite(v), gx: v, gy: 0 });
            goStep(2);
            if (good) markDone();
          }}
        >
          Check & reveal rays
        </button>
        <button type="button" className="btn-ghost" onClick={() => { setAns(''); setOk(null); again(); }}>
          New problem
        </button>
      </div>
      <Feedback ok={ok}>
        {ok ? `Correct: v = ${fmtSigned(sol.v, 2)} cm (${sol.summary}).` : `The answer is v = ${fmtSigned(sol.v, 2)} cm. 1/v = 1/(${fmt(f)}) − 1/(${fmt(u)}).`}
      </Feedback>
    </>
  );
}

/* 3 ------------------------------------------------------------ */
function CaptureExp({ params, comp, set, again }: { params: Params; comp: Computed; set: Set; again: () => void }) {
  const markDone = useDone('capture');
  const s = comp.screen;
  const ok = !!s?.imageOnScreen;
  useEffect(() => {
    if (ok) markDone();
  }, [ok]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = comp.bench?.sol.v ?? 0;
  return (
    <>
      <Task>
        <b>Goal:</b> catch a sharp, real image of the candle on the screen. Slide the screen along the bench.
      </Task>
      <ScreenSlider params={params} set={set} />
      <Sharpness comp={comp} />
      <Feedback ok={ok ? true : null}>
        Sharp image captured! Screen at {fmt(num(params, 'xscreen', 0))} cm. Formula says |v| = {fmt(Math.abs(v), 2)} cm. The image is upside down — it is real.
      </Feedback>
      <div className="row">
        <button type="button" className="btn-ghost" onClick={again}>
          New setup
        </button>
      </div>
    </>
  );
}

/* 4 ------------------------------------------------------------ */
function IdentifyExp({ params, comp, set, again }: { params: Params; comp: Computed; set: Set; again: () => void }) {
  const [ok, setOk] = useState<boolean | null>(null);
  const markDone = useDone('identify');
  const kind = str(params, 'xkind', 'concave');
  const s = comp.bench?.sol;
  return (
    <>
      <Task>
        The mirror is hidden behind a cover. Move the object and watch the rays and the image.
        <br />
        <b>Is it concave or convex?</b>
      </Task>
      <Slider c={{ key: 'xu', label: 'Object distance', type: 'slider', min: 3, max: 90, step: 0.5, unit: 'cm' }} value={num(params, 'xu', 40)} onChange={(v) => set({ xu: v })} />
      {s && (
        <p className="muted">
          Image you see: <b>{s.summary}</b>
        </p>
      )}
      <div className="row">
        {['concave', 'convex'].map((k) => (
          <button
            key={k}
            type="button"
            className="btn"
            onClick={() => {
              const good = k === kind;
              setOk(good);
              set({ revealed: true });
              if (good) markDone();
            }}
          >
            {k === 'concave' ? 'Concave' : 'Convex'}
          </button>
        ))}
        <button type="button" className="btn-ghost" onClick={() => { setOk(null); again(); }}>
          New mirror
        </button>
      </div>
      <Feedback ok={ok}>
        {ok ? 'Correct!' : 'Not this time.'} It is {kind}.{' '}
        {kind === 'concave' ? 'A real, inverted image (rays converging) is only possible with a concave mirror.' : 'The image stays small and erect wherever the object is — and rays always diverge.'}
      </Feedback>
    </>
  );
}

/* 5 ------------------------------------------------------------ */
function CompareExp({ params, set, again, goStep }: { params: Params; set: Set; again: () => void; goStep: (i: number) => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const markDone = useDone('compare');
  const f = -num(params, 'xfocal', 12);
  const a = num(params, 'cmpA', 30);
  const b = num(params, 'cmpB', 18);
  const ma = Math.abs(solveImage(-a, 1, f).m);
  const mb = Math.abs(solveImage(-b, 1, f).m);
  const right = Math.abs(ma - mb) < 0.02 ? 'same' : ma > mb ? 'A' : 'B';
  const view = str(params, 'cmpView', 'A');
  return (
    <>
      <Task>
        Concave mirror, f = {fmt(Math.abs(f))} cm. Position A: object at {fmt(a)} cm. Position B: object at {fmt(b)} cm.
        <br />
        <b>Which position gives the LARGER image?</b>
      </Task>
      <div className="seg">
        {['A', 'B'].map((k) => (
          <button key={k} type="button" className={view === k ? 'on' : ''} onClick={() => set({ cmpView: k, xu: k === 'A' ? a : b })}>
            Show position {k}
          </button>
        ))}
      </div>
      <div className="row">
        {['A', 'B', 'same'].map((k) => (
          <button
            key={k}
            type="button"
            className="btn"
            onClick={() => {
              setPick(k);
              set({ revealed: true });
              goStep(2);
              if (k === right) markDone();
            }}
          >
            {k === 'same' ? 'Same size' : `Position ${k}`}
          </button>
        ))}
        <button type="button" className="btn-ghost" onClick={() => { setPick(null); again(); }}>
          New pair
        </button>
      </div>
      <Feedback ok={pick === null ? null : pick === right}>
        |m| at A = {fmt(ma, 2)}, |m| at B = {fmt(mb, 2)}. {right === 'same' ? 'They are equal.' : `Position ${right} gives the larger image.`} Objects closer to F give bigger images.
      </Feedback>
    </>
  );
}

/* 6 ------------------------------------------------------------ */
function PositionsExp({ params, set }: { params: Params; set: Set }) {
  const markDone = useDone('positions');
  const f = -num(params, 'xfocal', 15);
  const inf = bool(params, 'xinf');
  const u = -num(params, 'xu', 60);
  const cur = classifyConcave(u, f, inf);
  const visited = new Set(str(params, 'visited', '').split(',').filter(Boolean));
  useEffect(() => {
    if (!visited.has(cur)) {
      const v = [...visited, cur].join(',');
      set({ visited: v });
    }
  }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps
  const all: ConcaveCase[] = ['infinity', 'beyondC', 'atC', 'betweenCF', 'atF', 'betweenFP'];
  const count = all.filter((c) => visited.has(c)).length;
  useEffect(() => {
    if (count === 6) markDone();
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Task>
        Move the object through <b>all six</b> standard positions of a concave mirror (f = 15 cm). Tick them all off!
      </Task>
      <Slider c={{ key: 'xu', label: 'Object distance', type: 'slider', min: 2, max: 95, step: 0.5, unit: 'cm', help: 'At C = 30 cm and at F = 15 cm exactly.' }} value={num(params, 'xu', 60)} onChange={(v) => set({ xu: v, xinf: false })} />
      <button type="button" className={`btn-ghost ${inf ? 'on' : ''}`} onClick={() => set({ xinf: !inf })}>
        {inf ? '✓ Object at infinity' : 'Move object to infinity'}
      </button>
      <ul className="checklist">
        {all.map((c) => (
          <li key={c} className={`${visited.has(c) ? 'ok' : ''} ${cur === c ? 'cur' : ''}`}>
            {visited.has(c) ? '✓' : '○'} {CONCAVE_CASE_LABEL[c]}
          </li>
        ))}
      </ul>
      <Feedback ok={count === 6 ? true : null}>All six positions explored. 🎉</Feedback>
    </>
  );
}

/* 7 ------------------------------------------------------------ */
function ConstructExp({ params, set, again }: { params: Params; set: Set; again: () => void }) {
  const [ok, setOk] = useState<boolean | null>(null);
  const markDone = useDone('construct');
  const kind = str(params, 'xkind', 'concave') as 'concave' | 'convex';
  const f = signedFocal(kind, num(params, 'xfocal', 15));
  const sol = solveImage(-num(params, 'xu', 30), num(params, 'xho', 4), f);
  return (
    <>
      <Task>
        Switch on rays one at a time. Where do they meet (or seem to meet)? Move the yellow marker to the tip of the image. Tip: the 2D diagram mode makes this easier.
      </Task>
      <div className="rays-toggle">
        {[1, 2, 3, 4].map((r) => (
          <button key={r} type="button" className={`pill ${bool(params, `r${r}`) ? 'on' : ''}`} onClick={() => set({ [`r${r}`]: !bool(params, `r${r}`) })}>
            Ray {r}
          </button>
        ))}
      </div>
      <Slider c={{ key: 'gx', label: 'Marker position (x)', type: 'slider', min: -95, max: 30, step: 0.5, unit: 'cm' }} value={num(params, 'gx', -20)} onChange={(v) => set({ gx: v, guessOn: true })} />
      <Slider c={{ key: 'gy', label: 'Marker height (y)', type: 'slider', min: -25, max: 25, step: 0.25, unit: 'cm' }} value={num(params, 'gy', 0)} onChange={(v) => set({ gy: v, guessOn: true })} />
      <div className="row">
        <button
          type="button"
          className="btn"
          onClick={() => {
            const d = Math.hypot(num(params, 'gx') - sol.v, num(params, 'gy') - sol.hi);
            const good = !sol.atInfinity && d <= Math.max(1.5, Math.abs(sol.v) * 0.06);
            setOk(good);
            set({ revealed: true });
            if (good) markDone();
          }}
        >
          Check
        </button>
        <button type="button" className="btn-ghost" onClick={() => { setOk(null); again(); }}>
          New object
        </button>
      </div>
      <Feedback ok={ok}>
        Image tip is at ({fmt(sol.v)}, {fmt(sol.hi)}) cm — {sol.summary}. {ok ? 'Great construction!' : 'Look where two reflected rays (or their purple extensions) cross.'}
      </Feedback>
    </>
  );
}

/* 8 ------------------------------------------------------------ */
function PredictExp({ params, set, again, goStep }: { params: Params; set: Set; again: () => void; goStep: (i: number) => void }) {
  const markDone = useDone('predict');
  const kind = str(params, 'xkind', 'concave') as 'concave' | 'convex';
  const f = signedFocal(kind, num(params, 'xfocal', 15));
  const u = -num(params, 'xu', 30);
  const sol = solveImage(u, 4, f);
  const revealed = bool(params, 'revealed');
  const truth = {
    pNature: sol.nature,
    pOrient: sol.orientation,
    pSize: Math.abs(Math.abs(sol.m) - 1) < 0.02 ? 'same' : Math.abs(sol.m) > 1 ? 'magnified' : 'diminished',
  } as Record<string, string>;
  const choices: [string, string, string[]][] = [
    ['pNature', 'Nature', ['real', 'virtual']],
    ['pOrient', 'Orientation', ['inverted', 'erect']],
    ['pSize', 'Size', ['magnified', 'same', 'diminished']],
  ];
  const allPicked = choices.every(([k]) => str(params, k));
  const score = choices.filter(([k]) => str(params, k) === truth[k]).length;
  useEffect(() => {
    if (revealed && score === 3) markDone();
  }, [revealed, score]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Task>
        A <b>{kind}</b> mirror (f = {fmt(Math.abs(f))} cm). Object at <b>{fmt(Math.abs(u))} cm</b>. Predict the image <b>before</b> you see it.
      </Task>
      {choices.map(([k, label, opts]) => (
        <div className="ctl" key={k}>
          <span className="ctl-label">{label}</span>
          <div className="seg">
            {opts.map((o) => (
              <button
                key={o}
                type="button"
                disabled={revealed}
                className={`${str(params, k) === o ? 'on' : ''} ${revealed && truth[k] === o ? 'truth' : ''}`}
                onClick={() => set({ [k]: o })}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="row">
        <button
          type="button"
          className="btn"
          disabled={!allPicked || revealed}
          onClick={() => {
            set({ revealed: true });
            goStep(2);
          }}
        >
          Reveal with rays
        </button>
        <button type="button" className="btn-ghost" onClick={again}>
          New challenge
        </button>
      </div>
      {revealed && (
        <Feedback ok={score === 3}>
          {score}/3 correct. Actual image: {sol.summary}
          {sol.atInfinity ? '' : `, v = ${fmtSigned(sol.v)} cm, m = ${fmtSigned(sol.m, 2)}`}.
        </Feedback>
      )}
    </>
  );
}

/* quiz ------------------------------------------------------------ */
function Quiz() {
  const setBest = useLab((s) => s.setQuizBest);
  const best = useLab((s) => s.quizBest);
  const markDone = useDone('quiz');
  const order = useMemo(() => QUIZ.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 8), []);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const finished = i >= order.length;
  if (finished) {
    return (
      <div className="quiz">
        <h4>
          Score: {score}/{order.length}
        </h4>
        <p className="muted">Best score: {Math.max(best, score)}/{order.length}</p>
        <button type="button" className="btn" onClick={() => { setI(0); setScore(0); setPicked(null); }}>
          Try again
        </button>
      </div>
    );
  }
  const q = QUIZ[order[i]];
  return (
    <div className="quiz">
      <div className="quiz-top">
        Question {i + 1} of {order.length} · score {score}
      </div>
      <p className="quiz-q">{q.q}</p>
      <div className="quiz-opts">
        {q.options.map((o, k) => (
          <button
            key={k}
            type="button"
            disabled={picked !== null}
            className={`quiz-opt ${picked !== null && k === q.answer ? 'right' : ''} ${picked === k && k !== q.answer ? 'wrong' : ''}`}
            onClick={() => {
              setPicked(k);
              if (k === q.answer) setScore(score + 1);
            }}
          >
            {o}
          </button>
        ))}
      </div>
      {picked !== null && (
        <>
          <Feedback ok={picked === q.answer}>{q.why}</Feedback>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const next = i + 1;
              if (next >= order.length) {
                setBest(score);
                if (score >= Math.ceil(order.length * 0.75)) markDone();
              }
              setI(next);
              setPicked(null);
            }}
          >
            {i + 1 >= order.length ? 'See score' : 'Next question →'}
          </button>
        </>
      )}
    </div>
  );
}

/* sandbox ------------------------------------------------------------ */
function Sandbox({ params, comp, set }: { params: Params; comp: Computed; set: Set }) {
  const kind = str(params, 'xkind', 'concave');
  const c = (key: string, label: string, min: number, max: number, st: number) => (
    <Slider c={{ key, label, type: 'slider', min, max, step: st, unit: 'cm' }} value={num(params, key, min)} onChange={(v) => set({ [key]: v } as Record<string, ParamValue>)} />
  );
  return (
    <>
      <Task>Build your own setup. Drag equipment from the tray (bottom of the lab) or the Equipment Library onto the bench, then slide things around.</Task>
      <div className="ctl">
        <span className="ctl-label">Mirror</span>
        <div className="seg">
          {['concave', 'convex', 'plane'].map((k) => (
            <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => set({ xkind: k })}>
              {k}
            </button>
          ))}
        </div>
      </div>
      <div className="ctl">
        <span className="ctl-label">Object</span>
        <div className="seg">
          {[
            ['candle', 'Candle'],
            ['arrow', 'LED arrow'],
          ].map(([k, l]) => (
            <button key={k} type="button" className={str(params, 'xsource', 'candle') === k ? 'on' : ''} onClick={() => set({ xsource: k })}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {c('xu', 'Object distance', 2, 95, 0.5)}
      {kind !== 'plane' && c('xfocal', 'Focal length |f|', 5, 25, 0.5)}
      <label className="ctl ctl-toggle">
        <span className="ctl-label">Projection screen</span>
        <button type="button" className={`switch ${bool(params, 'xscreenOn', true) ? 'on' : ''}`} onClick={() => set({ xscreenOn: !bool(params, 'xscreenOn', true) })}>
          <i />
        </button>
      </label>
      {bool(params, 'xscreenOn', true) && c('xscreen', 'Screen distance', 2, 100, 0.5)}
      {comp.bench && <p className="muted">Result: {comp.bench.sol.summary}{comp.bench.sol.atInfinity ? '' : `, v = ${fmtSigned(comp.bench.sol.v)} cm`}</p>}
    </>
  );
}

export const TRAY = EQUIPMENT.filter((e) => e.drop);
