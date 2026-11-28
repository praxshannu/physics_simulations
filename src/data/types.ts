import type { Params, ParamValue } from '../store/lab';

export type Phase = 'INTRODUCE' | 'REVEAL' | 'EXPLAIN' | 'DEMONSTRATE' | 'EXPERIMENT' | 'OBSERVE' | 'REMEMBER';
export const PHASES: Phase[] = ['INTRODUCE', 'REVEAL', 'EXPLAIN', 'DEMONSTRATE', 'EXPERIMENT', 'OBSERVE', 'REMEMBER'];

export interface Step {
  phase: Phase;
  title: string;
  text: string[];
  /** camera shot key understood by the topic's scene */
  shot: string;
  /** seconds at 1× speed */
  duration: number;
  rays: 'hide' | 'animate' | 'show';
  /** ids of labels/parts to highlight */
  focus?: string[];
  labels?: boolean;
  /** parameter values applied when the step starts (guided tours of presets) */
  params?: Params;
}

export interface ControlDef {
  key: string;
  label: string;
  type: 'slider' | 'select' | 'toggle' | 'segmented';
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { value: ParamValue; label: string }[];
  advanced?: boolean;
  help?: string;
  visibleIf?: (p: Params) => boolean;
  /** when this control changes, also update other params (e.g. R = 2f) */
  link?: (value: ParamValue, p: Params) => Params;
}

export interface Preset {
  label: string;
  hint?: string;
  params: Params;
}

export type SceneKind =
  | 'light'
  | 'reflection'
  | 'laws'
  | 'plane'
  | 'bench'
  | 'parts'
  | 'focus'
  | 'radius'
  | 'screen'
  | 'apps'
  | 'experiments';

export interface TopicDef {
  id: string;
  chapter: string;
  title: string;
  icon: string;
  intro: string;
  scene: SceneKind;
  defaults: Params;
  controls: ControlDef[];
  presets?: (p: Params) => Preset[];
  steps: (p: Params) => Step[];
  takeaway: (p: Params) => string;
  definitions: { term: string; text: string }[];
  formulas: string[];
}

export interface Chapter {
  id: string;
  title: string;
}
