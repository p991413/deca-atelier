import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/* ─────────────────────────────────────────────────────────────
   「实时数据」总线
   打开开关后每 ~2.2s 推进一次 tick，各屏据此生成下一帧数据；
   关掉时保持静止（默认关闭，静态界面才是设计稿）。
   ───────────────────────────────────────────────────────────── */

type LiveState = { live: boolean; tick: number; pulse: number; reduced: boolean };

const LiveCtx = createContext<LiveState>({ live: false, tick: 0, pulse: 0, reduced: false });

export function LiveProvider({ live, children }: { live: boolean; children: React.ReactNode }) {
  const [tick, setTick] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    if (!live) return;
    setTick((t) => t + 1);
    // 1.5s 一次数据推送，0.6s 一次「心跳」给闪烁/扫描这类高频小动作
    const data = window.setInterval(() => setTick((t) => t + 1), 1500);
    const beat = window.setInterval(() => setPulse((p) => p + 1), 600);
    return () => {
      window.clearInterval(data);
      window.clearInterval(beat);
    };
  }, [live]);

  return <LiveCtx.Provider value={{ live, tick, pulse, reduced }}>{children}</LiveCtx.Provider>;
}

export const useLive = () => useContext(LiveCtx);

/** deterministic 0..1 noise from two integers — stable per tick, no Math.random */
export function noise(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** a new-ish value around `base`: base * (1 ± spread) */
export function wobble(base: number, tick: number, seed: number, spread = 0.04): number {
  return base * (1 + (noise(tick + 1, seed) - 0.5) * 2 * spread);
}

/** regenerate a series around a base shape; the shape stays recognisable */
export function resample(shape: number[], tick: number, seed: number, spread = 0.12): number[] {
  return shape.map((v, i) => {
    const n = noise(tick * 7 + i, seed) - 0.5;
    const drift = Math.sin((tick + i * 0.6) * 0.55) * spread * 0.55;
    return Math.min(1.05, Math.max(0.02, v + n * spread + drift));
  });
}

const rafEase = (t: number) => 1 - Math.pow(1 - t, 3);

/** moving-average pass — keeps a generated series reading like a signal, not noise */
export function smoothSeries(values: number[], passes = 2): number[] {
  let out = values;
  for (let p = 0; p < passes; p++) {
    const src = out;
    out = src.map((v, i) => {
      const a = src[Math.max(0, i - 1)];
      const b = src[Math.min(src.length - 1, i + 1)];
      return (a + v * 2 + b) / 4;
    });
  }
  return out;
}

/** interpolate towards the newest series (no CSS can animate path data) */
export function useLerpSeries(target: number[], ms = 760): number[] {
  const [out, setOut] = useState(target);
  const current = useRef(target);
  const raf = useRef(0);
  const key = target.length + ':' + target.reduce((a, b) => a + b, 0).toFixed(4);

  useEffect(() => {
    const start = performance.now();
    const a = current.current.length === target.length ? current.current.slice() : target.slice();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = rafEase(t);
      const next = a.map((v, i) => v + (target[i] - v) * e);
      current.current = next;
      setOut(next);
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms]);

  return out;
}

/** a number that eases towards its new value */
export function useCounter(target: number, ms = 760): number {
  const [out, setOut] = useState(target);
  const from = useRef(target);
  const raf = useRef(0);

  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = rafEase(t);
      setOut(a + (target - a) * e);
      if (t < 1) raf.current = requestAnimationFrame(step);
      else from.current = target;
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, ms]);

  return out;
}

export function fmt(n: number, digits = 0): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/* ── 全局实时数据开关 ──
   只有一个状态，存在模块里：切到别的配色页、甚至离开再回来，都保持原样。 */
let liveMode = false;
const liveSubs = new Set<() => void>();

export function setLiveMode(next: boolean) {
  if (next === liveMode) return;
  liveMode = next;
  liveSubs.forEach((fn) => fn());
}

export function useLiveMode() {
  return useSyncExternalStore(
    (cb) => {
      liveSubs.add(cb);
      return () => liveSubs.delete(cb);
    },
    () => liveMode,
    () => false,
  );
}

export function LiveToggle({ live, onToggle }: { live: boolean; onToggle: () => void }) {
  return (
    <button
      className="pal-live"
      data-on={live}
      onClick={onToggle}
      aria-pressed={live}
      title={live ? '暂停数据推送' : '每 2.2 秒推送一次新数据'}
    >
      <span className="pal-live__dot" />
      实时数据
      <span className="pal-live__state">{live ? 'ON' : 'OFF'}</span>
    </button>
  );
}