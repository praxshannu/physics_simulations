/**
 * Textbook-style 2D ray diagram. Renders exactly the same OpticalModel as the 3D lab,
 * at true scale (1 unit = 1 cm), so angles and distances can be measured on screen.
 */
import { useMemo, useRef } from 'react';
import type { OpticalModel } from '../physics/models';
import type { RaySeg } from '../physics/raytrace';
import type { Computed } from '../scenes/compute';
import { surfaceX } from '../physics/mirror';
import { Vec2, add, lerp, norm, perp, scale, sub } from '../physics/vec';
import { PHASE_WINDOW, useRayT, useStepInfo } from '../three/common';

const C2 = {
  incident: '#e0313f',
  reflected: '#11a457',
  axis: '#2f7fe0',
  focus: '#c99700',
  virtual: '#8b4fe0',
  normal: '#7d8794',
  ink: '#1d2633',
  real: '#ef7d1a',
};

const segColor = (k: RaySeg['kind']) => (k === 'incident' ? C2.incident : k === 'reflected' ? C2.reflected : k === 'virtual' ? C2.virtual : C2.normal);

interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

function fitBox(m: OpticalModel, comp: Computed): Box {
  const xs: number[] = [];
  const ys: number[] = [];
  const addP = (p: Vec2) => {
    if (Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 400 && Math.abs(p.y) < 400) {
      xs.push(p.x);
      ys.push(p.y);
    }
  };
  m.points.forEach((p) => addP(p.p));
  m.arrows.forEach((a) => {
    addP(a.base);
    addP(a.tip);
  });
  m.rays.forEach((r) => r.hit && addP(r.hit));
  m.shapes.forEach((s) => {
    if (s.kind === 'sphericalMirror') {
      addP({ x: 0, y: s.extendTo });
      addP({ x: 0, y: -s.extendTo });
      addP({ x: 6, y: 0 });
    } else if (s.kind === 'planeMirror' || s.kind === 'obstacle' || s.kind === 'screen') {
      addP(s.a);
      addP(s.b);
    } else if (s.kind === 'source') addP(s.p);
    else if (s.kind === 'sphere') {
      addP({ x: s.c.x - s.r, y: s.c.y - s.r });
      addP({ x: s.c.x + s.r, y: s.c.y + s.r });
    }
  });
  if (comp.screen) addP({ x: comp.screen.x, y: 0 });
  m.guides.forEach((g) => {
    addP(g.a);
    addP(g.b);
  });
  if (!xs.length) return { x0: -60, x1: 20, y0: -30, y1: 30 };
  const b = m.bounds;
  let x0 = Math.max(b.xmin, Math.min(...xs) - 10);
  let x1 = Math.min(b.xmax, Math.max(...xs) + 10);
  let y0 = Math.max(b.ymin, Math.min(...ys) - 8);
  let y1 = Math.min(b.ymax, Math.max(...ys) + 8);
  if (m.plane === 'vertical' && m.axis) {
    const hy = Math.max(Math.abs(y0), Math.abs(y1));
    y0 = -hy;
    y1 = hy;
  }
  if (x1 - x0 < 40) {
    const c = (x0 + x1) / 2;
    x0 = c - 20;
    x1 = c + 20;
  }
  return { x0, x1, y0, y1 };
}

export function Diagram2D({
  model,
  comp,
  onDragObject,
  onDragScreen,
  note,
}: {
  model: OpticalModel;
  comp: Computed;
  onDragObject?: (u: number) => void;
  onDragScreen?: (d: number) => void;
  note?: string;
}) {
  const t = useRayT();
  const focus = useStepInfo((s) => s.focus);
  const box = useMemo(() => fitBox(model, comp), [model, comp]);
  const W = box.x1 - box.x0;
  const H = box.y1 - box.y0;
  const fs = Math.max(1.6, W / 62);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<'obj' | 'screen' | null>(null);
  const P = (p: Vec2) => `${p.x},${-p.y}`;

  const toModelX = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const m = svg.getScreenCTM();
    if (!m) return 0;
    return pt.matrixTransform(m.inverse()).x;
  };

  const reveal = (s: RaySeg) => {
    const [a, b] = PHASE_WINDOW[s.phase];
    return Math.max(0, Math.min(1, (t - a) / (b - a)));
  };

  // grid
  const grid: React.ReactNode[] = [];
  const step = W > 120 ? 10 : 5;
  for (let x = Math.ceil(box.x0 / step) * step; x <= box.x1; x += step)
    grid.push(<line key={`gx${x}`} x1={x} x2={x} y1={-box.y1} y2={-box.y0} className={x % (step * 2) === 0 ? 'g2' : 'g1'} />);
  for (let y = Math.ceil(box.y0 / step) * step; y <= box.y1; y += step)
    grid.push(<line key={`gy${y}`} y1={-y} y2={-y} x1={box.x0} x2={box.x1} className={y % (step * 2) === 0 ? 'g2' : 'g1'} />);

  const arrowHead = (a: Vec2, b: Vec2, color: string, key: string) => {
    const d = norm(sub(b, a));
    const m = lerp(a, b, 0.5);
    const n = perp(d);
    const s = fs * 0.55;
    const tip = add(m, scale(d, s));
    const l = add(add(m, scale(d, -s * 0.6)), scale(n, s * 0.6));
    const r = add(add(m, scale(d, -s * 0.6)), scale(n, -s * 0.6));
    return <polygon key={key} points={`${P(tip)} ${P(l)} ${P(r)}`} fill={color} />;
  };

  return (
    <div className="diagram-wrap">
      <svg
        ref={svgRef}
        className="diagram"
        viewBox={`${box.x0} ${-box.y1} ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerMove={(e) => {
          if (!dragging.current) return;
          const x = toModelX(e.clientX, e.clientY);
          if (dragging.current === 'obj' && onDragObject) onDragObject(Math.round(Math.min(95, Math.max(2, -x)) * 2) / 2);
          if (dragging.current === 'screen' && onDragScreen) onDragScreen(Math.round(Math.min(100, Math.max(2, -x)) * 2) / 2);
        }}
        onPointerUp={() => (dragging.current = null)}
        onPointerLeave={() => (dragging.current = null)}
      >
        <rect x={box.x0} y={-box.y1} width={W} height={H} fill="#fbfaf6" />
        <g>{grid}</g>

        {/* principal axis */}
        {model.axis && (
          <g>
            <line x1={box.x0} x2={box.x1} y1={0} y2={0} stroke={C2.axis} strokeWidth={fs * 0.09} />
            <text x={box.x0 + fs * 0.6} y={-fs * 0.5} fontSize={fs * 0.8} fill={C2.axis} className={focus.includes('axis') ? 'hl' : ''}>
              Principal axis
            </text>
          </g>
        )}

        {/* shapes */}
        {model.shapes.map((s) => {
          if (s.kind === 'sphericalMirror') {
            const R = Number.isFinite(s.f) ? 2 * s.f : Infinity;
            const pts: Vec2[] = [];
            for (let i = 0; i <= 60; i++) {
              const y = -s.aperture + (2 * s.aperture * i) / 60;
              pts.push({ x: surfaceX(y, R), y });
            }
            const hatch: React.ReactNode[] = [];
            for (let i = 0; i <= 18; i++) {
              const y = -s.aperture + (2 * s.aperture * i) / 18;
              const p = { x: surfaceX(y, R), y };
              hatch.push(<line key={i} x1={p.x} y1={-p.y} x2={p.x + fs * 0.7} y2={-(p.y - fs * 0.7)} stroke={C2.ink} strokeWidth={fs * 0.06} />);
            }
            const ext: Vec2[][] = [];
            if (s.extendTo > s.aperture + 0.01) {
              for (const sg of [1, -1]) {
                const e: Vec2[] = [];
                for (let i = 0; i <= 20; i++) {
                  const y = sg * (s.aperture + ((Math.min(s.extendTo, Number.isFinite(R) ? Math.abs(R) * 0.98 : s.extendTo) - s.aperture) * i) / 20);
                  e.push({ x: surfaceX(y, R), y });
                }
                ext.push(e);
              }
            }
            return (
              <g key={s.id}>
                {hatch}
                <polyline points={pts.map(P).join(' ')} fill="none" stroke={C2.ink} strokeWidth={fs * 0.18} strokeLinecap="round" />
                {ext.map((e, i) => (
                  <polyline key={i} points={e.map(P).join(' ')} fill="none" stroke={C2.ink} strokeOpacity={0.45} strokeWidth={fs * 0.08} strokeDasharray={`${fs * 0.3} ${fs * 0.3}`} />
                ))}
              </g>
            );
          }
          if (s.kind === 'planeMirror') {
            const d = norm(sub(s.b, s.a));
            const back = scale(s.normal, -1);
            const hatch: React.ReactNode[] = [];
            for (let i = 0; i <= 24; i++) {
              const p = lerp(s.a, s.b, i / 24);
              const q = add(p, add(scale(back, fs * 0.7), scale(d, fs * 0.5)));
              hatch.push(<line key={i} x1={p.x} y1={-p.y} x2={q.x} y2={-q.y} stroke={C2.ink} strokeWidth={fs * 0.06} />);
            }
            return (
              <g key={s.id}>
                {hatch}
                <line x1={s.a.x} y1={-s.a.y} x2={s.b.x} y2={-s.b.y} stroke={s.rough ? '#8a7350' : C2.ink} strokeWidth={fs * 0.22} strokeDasharray={s.rough ? `${fs * 0.25} ${fs * 0.12}` : undefined} />
              </g>
            );
          }
          if (s.kind === 'obstacle')
            return <line key={s.id} x1={s.a.x} y1={-s.a.y} x2={s.b.x} y2={-s.b.y} stroke="#5a4030" strokeWidth={fs * 0.8} />;
          if (s.kind === 'screen')
            return (
              <g key={s.id}>
                <line x1={s.a.x} y1={-s.a.y} x2={s.b.x} y2={-s.b.y} stroke="#9aa3ad" strokeWidth={fs * 0.5} />
                {s.lit && <line x1={s.a.x} x2={s.a.x} y1={-s.lit[1]} y2={-s.lit[0]} stroke="#ffcf6a" strokeWidth={fs * 0.55} />}
                {s.shadow && <line x1={s.a.x} x2={s.a.x} y1={-s.shadow[1]} y2={-s.shadow[0]} stroke="#20242b" strokeWidth={fs * 0.6} />}
                <text x={s.a.x - fs * 2} y={-s.b.y + fs * 1.2} fontSize={fs * 0.8} fill={C2.ink}>
                  Screen
                </text>
              </g>
            );
          if (s.kind === 'sphere')
            return <circle key={s.id} cx={s.c.x} cy={-s.c.y} r={s.r} fill="none" stroke={C2.axis} strokeOpacity={0.4} strokeWidth={fs * 0.07} strokeDasharray={`${fs * 0.4} ${fs * 0.3}`} />;
          if (s.kind === 'focalPlane')
            return <line key={s.id} x1={s.x} x2={s.x} y1={-s.h} y2={s.h} stroke={C2.focus} strokeWidth={fs * 0.08} strokeDasharray={`${fs * 0.4} ${fs * 0.3}`} />;
          if (s.kind === 'source')
            return (
              <g key={s.id}>
                <circle cx={s.p.x} cy={-s.p.y} r={fs * 0.6} fill="#ffcf4a" stroke={C2.ink} strokeWidth={fs * 0.06} />
              </g>
            );
          return null;
        })}

        {/* screen in bench experiments */}
        {comp.screen && (
          <g
            style={{ cursor: onDragScreen ? 'ew-resize' : undefined }}
            onPointerDown={(e) => {
              if (!onDragScreen) return;
              (e.target as Element).setPointerCapture?.(e.pointerId);
              dragging.current = 'screen';
            }}
          >
            <rect x={comp.screen.x - fs * 0.4} y={-15} width={fs * 0.8} height={30} fill={comp.screen.imageOnScreen ? '#bff0cf' : '#d8dde3'} stroke={C2.ink} strokeWidth={fs * 0.05} />
            <text x={comp.screen.x} y={-15 - fs * 0.5} fontSize={fs * 0.75} textAnchor="middle" fill={C2.ink}>
              Screen ⇆
            </text>
          </g>
        )}

        {/* guides (normals) */}
        {model.guides.map((g, i) => {
          const f = reveal(g);
          if (f <= 0) return null;
          const e = lerp(g.a, g.b, f);
          return <line key={`gd${i}`} x1={g.a.x} y1={-g.a.y} x2={e.x} y2={-e.y} stroke={C2.normal} strokeWidth={fs * 0.08} strokeDasharray={`${fs * 0.35} ${fs * 0.25}`} />;
        })}

        {/* rays */}
        {model.rays.map((r) =>
          r.segs.map((s, i) => {
            const f = reveal(s);
            if (f <= 0) return null;
            const e = lerp(s.a, s.b, f);
            const col = segColor(s.kind);
            const dashed = s.kind === 'virtual';
            return (
              <g key={`${r.id}-${i}`}>
                <line x1={s.a.x} y1={-s.a.y} x2={e.x} y2={-e.y} stroke={col} strokeWidth={fs * (dashed ? 0.09 : 0.12)} strokeDasharray={dashed ? `${fs * 0.45} ${fs * 0.3}` : undefined} strokeLinecap="round" />
                {!dashed && f > 0.6 && Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > fs * 3 && arrowHead(s.a, s.b, col, `ah${r.id}${i}`)}
              </g>
            );
          }),
        )}

        {/* angle arcs */}
        {model.angles.map((g) => {
          const p1 = add(g.at, { x: Math.cos(g.a1) * g.r, y: Math.sin(g.a1) * g.r });
          const p2 = add(g.at, { x: Math.cos(g.a2) * g.r, y: Math.sin(g.a2) * g.r });
          const mid = (g.a1 + g.a2) / 2;
          const lp = add(g.at, { x: Math.cos(mid) * (g.r + fs * 2.6), y: Math.sin(mid) * (g.r + fs * 2.6) });
          const col = g.role === 'incident' ? C2.incident : C2.reflected;
          const large = g.a2 - g.a1 > Math.PI ? 1 : 0;
          return (
            <g key={g.id}>
              {g.a2 - g.a1 > 0.002 && <path d={`M ${P(p1)} A ${g.r} ${g.r} 0 ${large} 1 ${P(p2)}`} fill="none" stroke={col} strokeWidth={fs * 0.1} />}
              <text x={lp.x} y={-lp.y} fontSize={fs * 0.85} fill={col} textAnchor="middle" fontWeight={700}>
                {g.label}
              </text>
            </g>
          );
        })}

        {/* measures */}
        {model.measures.map((m) => {
          const d = norm(sub(m.b, m.a));
          const n = perp(d);
          const a = add(m.a, scale(n, m.offset));
          const b = add(m.b, scale(n, m.offset));
          const mid = add(lerp(a, b, 0.5), scale(n, Math.sign(m.offset || 1) * fs * 0.9));
          return (
            <g key={m.id}>
              <line x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} stroke={C2.axis} strokeWidth={fs * 0.06} />
              <line x1={a.x + n.x} y1={-(a.y + n.y)} x2={a.x - n.x} y2={-(a.y - n.y)} stroke={C2.axis} strokeWidth={fs * 0.06} />
              <line x1={b.x + n.x} y1={-(b.y + n.y)} x2={b.x - n.x} y2={-(b.y - n.y)} stroke={C2.axis} strokeWidth={fs * 0.06} />
              <text x={mid.x} y={-mid.y + fs * 0.3} fontSize={fs * 0.75} fill={C2.axis} textAnchor="middle">
                {m.label}
              </text>
            </g>
          );
        })}

        {/* arrows: object + image */}
        {model.arrows.map((a) => {
          if (a.kind !== 'object' && t < 0.84) return null;
          const col = a.kind === 'object' ? C2.ink : a.kind === 'real' ? C2.real : C2.virtual;
          const d = sub(a.tip, a.base);
          const L = Math.hypot(d.x, d.y);
          const dir = L > 1e-6 ? scale(d, 1 / L) : { x: 0, y: 1 };
          const n = perp(dir);
          const hs = Math.min(fs * 0.9, L * 0.4);
          const hb = add(a.tip, scale(dir, -hs));
          const isObj = a.kind === 'object';
          return (
            <g
              key={a.id}
              style={{ cursor: isObj && onDragObject ? 'ew-resize' : undefined }}
              onPointerDown={(e) => {
                if (!isObj || !onDragObject) return;
                (e.target as Element).setPointerCapture?.(e.pointerId);
                dragging.current = 'obj';
              }}
            >
              {isObj && onDragObject && <rect x={a.base.x - fs * 1.5} y={-Math.max(a.tip.y, a.base.y) - fs} width={fs * 3} height={L + fs * 2} fill="transparent" />}
              {L > 1e-3 ? (
                <>
                  <line x1={a.base.x} y1={-a.base.y} x2={hb.x} y2={-hb.y} stroke={col} strokeWidth={fs * 0.22} strokeDasharray={a.kind === 'virtual' ? `${fs * 0.35} ${fs * 0.2}` : undefined} />
                  <polygon
                    points={`${P(a.tip)} ${P(add(hb, scale(n, hs * 0.6)))} ${P(add(hb, scale(n, -hs * 0.6)))}`}
                    fill={a.kind === 'virtual' ? 'none' : col}
                    stroke={col}
                    strokeWidth={fs * 0.08}
                  />
                </>
              ) : (
                <circle cx={a.base.x} cy={-a.base.y} r={fs * 0.3} fill={col} />
              )}
              <text x={a.tip.x} y={-a.tip.y + (a.tip.y >= a.base.y ? -fs * 0.7 : fs * 1.3)} fontSize={fs * 0.8} textAnchor="middle" fill={col} fontWeight={600}>
                {a.label}
                {isObj && onDragObject ? ' ⇆' : ''}
              </text>
            </g>
          );
        })}

        {/* points */}
        {model.points.map((p) => {
          const col = p.kind === 'focus' || p.kind === 'image' ? C2.focus : p.kind === 'center' ? C2.axis : C2.ink;
          const hl = focus.includes(p.id);
          return (
            <g key={p.id}>
              <circle cx={p.p.x} cy={-p.p.y} r={fs * (hl ? 0.55 : 0.32)} fill={col} />
              {hl && <circle cx={p.p.x} cy={-p.p.y} r={fs * 1.1} fill="none" stroke={col} strokeWidth={fs * 0.08} className="pulse" />}
              <text x={p.p.x} y={-p.p.y + fs * 1.4} fontSize={fs * 0.85} fill={col} textAnchor="middle" fontWeight={700}>
                {p.label}
              </text>
            </g>
          );
        })}

        {/* scale bar */}
        <g>
          <line x1={box.x1 - 12} x2={box.x1 - 2} y1={-box.y0 - fs} y2={-box.y0 - fs} stroke={C2.ink} strokeWidth={fs * 0.12} />
          <text x={box.x1 - 7} y={-box.y0 - fs * 1.6} fontSize={fs * 0.7} textAnchor="middle" fill={C2.ink}>
            10 cm
          </text>
        </g>
      </svg>
      <div className="diagram-legend">
        <span className="lg inc">Incident ray</span>
        <span className="lg ref">Reflected ray</span>
        <span className="lg vir">Virtual extension</span>
        <span className="lg axs">Axis / measurement</span>
        <span className="lg foc">Focus / key point</span>
        <span className="lg-note">{model.plane === 'table' ? 'Top view of the table · true scale' : 'Side view · true scale (1 square = 5 cm)'}</span>
        {note && <span className="lg-note">{note}</span>}
      </div>
    </div>
  );
}
