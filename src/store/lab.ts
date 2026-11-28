import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ParamValue = number | string | boolean;
export type Params = Record<string, ParamValue>;

export interface SandboxState {
  mirror: 'concave' | 'convex' | 'plane';
  source: 'candle' | 'arrow' | 'led' | 'torch';
  screen: boolean;
  objectX: number; // cm, distance in front of mirror (positive)
  screenX: number; // cm
  focal: number;
}

export interface LabState {
  topicId: string;
  view: 'topic' | 'library';
  mode: '3d' | '2d';
  completed: Record<string, boolean>;
  params: Record<string, Params>;
  showLabels: boolean;
  showRays: boolean;
  libraryItem: string;
  sandbox: SandboxState;
  experimentsDone: Record<string, boolean>;
  quizBest: number;
  collapsed: Record<string, boolean>;

  // playback (not persisted)
  stepIndex: number;
  stepTime: number;
  playing: boolean;
  speed: number;
  stepMode: boolean;
  cameraNonce: number;
  /** set true by the user dragging the camera, so steps stop fighting them */
  userCamera: boolean;

  setTopic: (id: string) => void;
  setView: (v: LabState['view']) => void;
  setMode: (m: LabState['mode']) => void;
  setParam: (topicId: string, key: string, value: ParamValue) => void;
  setParams: (topicId: string, p: Params) => void;
  resetParams: (topicId: string) => void;
  markComplete: (id: string, done?: boolean) => void;
  toggle: (k: 'showLabels' | 'showRays' | 'stepMode') => void;
  setLibraryItem: (id: string) => void;
  setSandbox: (p: Partial<SandboxState>) => void;
  setExperimentDone: (id: string) => void;
  setQuizBest: (n: number) => void;
  toggleChapter: (id: string) => void;

  play: () => void;
  pause: () => void;
  replay: () => void;
  goStep: (i: number) => void;
  setSpeed: (s: number) => void;
  tick: (dt: number, durations: number[]) => void;
  resetCamera: () => void;
  setUserCamera: (b: boolean) => void;
}

export const DEFAULT_SANDBOX: SandboxState = {
  mirror: 'concave',
  source: 'candle',
  screen: true,
  objectX: 45,
  screenX: 30,
  focal: 15,
};

export const useLab = create<LabState>()(
  persist(
    (set, get) => ({
      topicId: 'intro-light',
      view: 'topic',
      mode: '3d',
      completed: {},
      params: {},
      showLabels: true,
      showRays: true,
      libraryItem: 'concave-mirror',
      sandbox: DEFAULT_SANDBOX,
      experimentsDone: {},
      quizBest: 0,
      collapsed: {},

      stepIndex: 0,
      stepTime: 0,
      playing: true,
      speed: 1,
      stepMode: false,
      cameraNonce: 0,
      userCamera: false,

      setTopic: (id) =>
        set({
          topicId: id,
          view: 'topic',
          stepIndex: 0,
          stepTime: 0,
          playing: true,
          userCamera: false,
          cameraNonce: get().cameraNonce + 1,
        }),
      setView: (view) => set({ view, userCamera: false, cameraNonce: get().cameraNonce + 1 }),
      setMode: (mode) => set({ mode }),
      setParam: (topicId, key, value) =>
        set((s) => ({ params: { ...s.params, [topicId]: { ...(s.params[topicId] ?? {}), [key]: value } } })),
      setParams: (topicId, p) =>
        set((s) => ({ params: { ...s.params, [topicId]: { ...(s.params[topicId] ?? {}), ...p } } })),
      resetParams: (topicId) =>
        set((s) => {
          const params = { ...s.params };
          delete params[topicId];
          return { params };
        }),
      markComplete: (id, done = true) => set((s) => ({ completed: { ...s.completed, [id]: done } })),
      toggle: (k) => set((s) => ({ [k]: !s[k] }) as Partial<LabState>),
      setLibraryItem: (libraryItem) => set({ libraryItem, cameraNonce: get().cameraNonce + 1 }),
      setSandbox: (p) => set((s) => ({ sandbox: { ...s.sandbox, ...p } })),
      setExperimentDone: (id) => set((s) => ({ experimentsDone: { ...s.experimentsDone, [id]: true } })),
      setQuizBest: (n) => set((s) => ({ quizBest: Math.max(s.quizBest, n) })),
      toggleChapter: (id) => set((s) => ({ collapsed: { ...s.collapsed, [id]: !s.collapsed[id] } })),

      play: () => set({ playing: true }),
      pause: () => set({ playing: false }),
      replay: () =>
        set({ stepIndex: 0, stepTime: 0, playing: true, userCamera: false, cameraNonce: get().cameraNonce + 1 }),
      goStep: (i) => set({ stepIndex: Math.max(0, i), stepTime: 0, userCamera: false }),
      setSpeed: (speed) => set({ speed }),
      tick: (dt, durations) => {
        const s = get();
        if (!s.playing) return;
        const dur = durations[s.stepIndex] ?? 6;
        const t = s.stepTime + dt * s.speed;
        if (t < dur) {
          set({ stepTime: t });
          return;
        }
        if (!s.stepMode && s.stepIndex < durations.length - 1) {
          set({ stepIndex: s.stepIndex + 1, stepTime: 0, userCamera: false });
        } else {
          set({ stepTime: dur, playing: false });
        }
      },
      resetCamera: () => set((s) => ({ cameraNonce: s.cameraNonce + 1, userCamera: false })),
      setUserCamera: (userCamera) => set({ userCamera }),
    }),
    {
      name: 'optics-lab-v1',
      partialize: (s) => ({
        topicId: s.topicId,
        mode: s.mode,
        completed: s.completed,
        params: s.params,
        showLabels: s.showLabels,
        showRays: s.showRays,
        libraryItem: s.libraryItem,
        sandbox: s.sandbox,
        experimentsDone: s.experimentsDone,
        quizBest: s.quizBest,
        collapsed: s.collapsed,
        speed: s.speed,
        stepMode: s.stepMode,
      }),
    },
  ),
);
