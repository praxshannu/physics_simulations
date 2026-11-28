import { useState } from 'react';
import type { ControlDef, Preset } from '../data/types';
import type { Params, ParamValue } from '../store/lab';

export function Slider({ c, value, onChange }: { c: ControlDef; value: number; onChange: (v: number) => void }) {
  const min = c.min ?? 0;
  const max = c.max ?? 100;
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="ctl ctl-slider" title={c.help}>
      <div className="ctl-row">
        <span className="ctl-label">{c.label}</span>
        <span className="ctl-value">
          <input
            type="number"
            value={Number.isFinite(value) ? value : 0}
            step={c.step}
            min={min}
            max={max}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
            }}
          />
          <em>{c.unit}</em>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={c.step}
        value={value}
        style={{ ['--pct' as string]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {c.help && <small className="ctl-help">{c.help}</small>}
    </label>
  );
}

function ControlItem({ c, params, onChange }: { c: ControlDef; params: Params; onChange: (k: string, v: ParamValue) => void }) {
  const v = params[c.key];
  if (c.type === 'slider') return <Slider c={c} value={Number(v ?? c.min ?? 0)} onChange={(x) => onChange(c.key, x)} />;
  if (c.type === 'toggle')
    return (
      <label className="ctl ctl-toggle">
        <span className="ctl-label">{c.label}</span>
        <button type="button" className={`switch ${v ? 'on' : ''}`} role="switch" aria-checked={!!v} onClick={() => onChange(c.key, !v)}>
          <i />
        </button>
      </label>
    );
  if (c.type === 'segmented')
    return (
      <div className="ctl">
        <span className="ctl-label">{c.label}</span>
        <div className="seg">
          {c.options!.map((o) => (
            <button type="button" key={String(o.value)} className={v === o.value ? 'on' : ''} onClick={() => onChange(c.key, o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <label className="ctl">
      <span className="ctl-label">{c.label}</span>
      <select
        value={String(v)}
        onChange={(e) => {
          const o = c.options!.find((o) => String(o.value) === e.target.value);
          if (o) onChange(c.key, o.value);
        }}
      >
        {c.options!.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ControlPanel({
  controls,
  params,
  onChange,
  presets,
  onPreset,
  onReset,
}: {
  controls: ControlDef[];
  params: Params;
  onChange: (k: string, v: ParamValue) => void;
  presets?: Preset[];
  onPreset?: (p: Preset) => void;
  onReset?: () => void;
}) {
  const [adv, setAdv] = useState(false);
  const visible = controls.filter((c) => !c.visibleIf || c.visibleIf(params));
  const basic = visible.filter((c) => !c.advanced);
  const advanced = visible.filter((c) => c.advanced);
  return (
    <div className="controls">
      {presets && presets.length > 0 && (
        <div className="presets">
          {presets.map((p) => {
            const active = Object.entries(p.params).every(([k, v]) => params[k] === v);
            return (
              <button type="button" key={p.label} className={`preset ${active ? 'on' : ''}`} onClick={() => onPreset?.(p)} title={p.hint}>
                <b>{p.label}</b>
                {p.hint && <small>{p.hint}</small>}
              </button>
            );
          })}
        </div>
      )}
      {basic.map((c) => (
        <ControlItem key={c.key} c={c} params={params} onChange={onChange} />
      ))}
      {advanced.length > 0 && (
        <div className={`advanced ${adv ? 'open' : ''}`}>
          <button type="button" className="adv-toggle" onClick={() => setAdv(!adv)}>
            {adv ? '▾' : '▸'} Advanced settings <span>({advanced.length})</span>
          </button>
          {adv && advanced.map((c) => <ControlItem key={c.key} c={c} params={params} onChange={onChange} />)}
        </div>
      )}
      {onReset && (
        <button type="button" className="btn-ghost reset" onClick={onReset}>
          ↺ Reset experiment
        </button>
      )}
    </div>
  );
}
