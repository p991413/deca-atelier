import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as TWEEN from '@tweenjs/tween.js';
import { ExhibitFrame } from '../components/ExhibitFrame';
import '../styles/tween.css';

type FamilyKey = 'Linear' | 'Quadratic' | 'Cubic' | 'Quartic' | 'Elastic' | 'Bounce' | 'Back' | 'Sinusoidal';
type TypeKey = 'In' | 'Out' | 'InOut';

const FAMILIES: { k: FamilyKey; label: string }[] = [
  { k: 'Linear', label: '线性' },
  { k: 'Quadratic', label: '二次' },
  { k: 'Cubic', label: '三次' },
  { k: 'Quartic', label: '四次' },
  { k: 'Sinusoidal', label: '正弦' },
  { k: 'Elastic', label: '弹性' },
  { k: 'Back', label: '回拉' },
  { k: 'Bounce', label: '回弹' },
];

const TYPES: { k: TypeKey; label: string }[] = [
  { k: 'In', label: '缓入' },
  { k: 'Out', label: '缓出' },
  { k: 'InOut', label: '缓入缓出' },
];

const ease = (fam: FamilyKey, type: TypeKey): ((t: number) => number) => {
  const group = (TWEEN.Easing as unknown as Record<string, Record<string, (t: number) => number>>)[fam];
  if (!group) return (t) => t;
  return group[type] ?? group.None ?? ((t: number) => t);
};

const LANES: { label: string; fn: (t: number) => number }[] = [
  { label: '线性', fn: TWEEN.Easing.Linear.None },
  { label: '二次 · 入', fn: TWEEN.Easing.Quadratic.In },
  { label: '二次 · 出', fn: TWEEN.Easing.Quadratic.Out },
  { label: '三次 · 缓入缓出', fn: TWEEN.Easing.Cubic.InOut },
  { label: '指数 · 出', fn: TWEEN.Easing.Exponential.Out },
  { label: '回拉 · 出', fn: TWEEN.Easing.Back.Out },
  { label: '弹性 · 出', fn: TWEEN.Easing.Elastic.Out },
  { label: '回弹 · 出', fn: TWEEN.Easing.Bounce.Out },
  { label: '正弦 · 缓入缓出', fn: TWEEN.Easing.Sinusoidal.InOut },
];

type Mode = 'grid' | 'row' | 'stack';

const MODE_LABEL: Record<Mode, string> = { grid: '三列网格', row: '单行', stack: '竖列' };

/* 曲线绘图盒（viewBox 420 × 360） */
const PX0 = 34;
const PX1 = 392;
const PY0 = 306;
const PY1 = 34;

/* 彗星拖尾点数 */
const TRAIL = 6;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function useTicker(group: TWEEN.Group) {
  useEffect(() => {
    let raf = 0;
    const tick = (time: number) => {
      group.update(time);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [group]);
}

/* ── 统一控制条零件 ─────────────────────────────────────────
   每个面板都是：参数标签 → 分段控件 → 数值 →（右侧）重播
   ─────────────────────────────────────────────────────────── */

type Opt = { v: string; t: string };

function Seg({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Opt[];
  onChange: (v: string) => void;
}) {
  return (
    <span className="tw-ctl__group">
      <span className="tw-ctl__k">{label}</span>
      <span className="tw-seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            className="tw-seg__b"
            data-on={o.v === value}
            aria-pressed={o.v === value}
            onClick={() => onChange(o.v)}
          >
            {o.t}
          </button>
        ))}
      </span>
    </span>
  );
}

function CtlBar({ mid, onReplay }: { mid: ReactNode; onReplay: () => void }) {
  return (
    <div className="tw-ctl">
      <div className="tw-ctl__mid">{mid}</div>
      <button type="button" className="tw-ctl__go" onClick={onReplay}>
        <i aria-hidden />
        重播
      </button>
    </div>
  );
}

export function TweenPage() {
  const [family, setFamily] = useState<FamilyKey>('Cubic');
  const [type, setType] = useState<TypeKey>('InOut');
  const [duration, setDuration] = useState(1200);

  const [mode, setMode] = useState<Mode>('grid');

  const [laneDur, setLaneDur] = useState(1600);
  const [laneYoyo, setLaneYoyo] = useState(true);
  const [laneSync, setLaneSync] = useState(false);

  const [cardStagger, setCardStagger] = useState(45);

  const [curveNonce, setCurveNonce] = useState(0);
  const [laneNonce, setLaneNonce] = useState(0);
  const [morphNonce, setMorphNonce] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [box, setBox] = useState(0);

  const [dotP, setDotP] = useState(0);
  const [lead, setLead] = useState(4);
  const [live, setLive] = useState(0);

  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const laneRefs = useRef<(HTMLDivElement | null)[]>([]);
  const laneListRef = useRef<HTMLDivElement>(null);
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cometRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const trailRefs = useRef<(HTMLElement | null)[]>([]);

  const headRef = useRef<SVGGElement>(null);
  const ghostRef = useRef<SVGGElement>(null);
  const guideVRef = useRef<SVGLineElement>(null);
  const guideHRef = useRef<SVGLineElement>(null);

  const cardWrap = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardValRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const group = useRef<TWEEN.Group>(new TWEEN.Group()).current;
  useTicker(group);

  const fn = useMemo(() => ease(family, type), [family, type]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  /* ── 曲线实验台：发光点 + 120ms 后的影子 ─────────────────── */
  useEffect(() => {
    const cycle = Math.max(900, Math.round(duration * 1.6));
    const lag = 120 / cycle;

    const place = (t: number) => {
      const tt = clamp01(t);
      const v = fn(tt);
      const x = PX0 + tt * (PX1 - PX0);
      const y = PY0 - v * (PY0 - PY1);
      headRef.current?.setAttribute('transform', `translate(${x.toFixed(2)},${y.toFixed(2)})`);

      const tg = clamp01(tt - lag);
      const vg = fn(tg);
      const xg = PX0 + tg * (PX1 - PX0);
      const yg = PY0 - vg * (PY0 - PY1);
      ghostRef.current?.setAttribute('transform', `translate(${xg.toFixed(2)},${yg.toFixed(2)})`);

      const vLine = guideVRef.current;
      const hLine = guideHRef.current;
      if (vLine) {
        vLine.setAttribute('x1', x.toFixed(2));
        vLine.setAttribute('x2', x.toFixed(2));
        vLine.setAttribute('y1', y.toFixed(2));
        vLine.setAttribute('y2', String(PY0));
      }
      if (hLine) {
        hLine.setAttribute('x1', String(PX0));
        hLine.setAttribute('x2', x.toFixed(2));
        hLine.setAttribute('y1', y.toFixed(2));
        hLine.setAttribute('y2', y.toFixed(2));
      }
    };

    if (reduced) {
      place(1);
      setDotP(1);
      return;
    }

    let last = 0;
    const proxy = { p: 0 };
    const t = new TWEEN.Tween(proxy, group)
      .to({ p: 1 }, cycle)
      .delay(320)
      .repeat(Infinity)
      .easing(TWEEN.Easing.Linear.None)
      .onUpdate(() => {
        place(proxy.p);
        const now = performance.now();
        if (now - last > 90) {
          last = now;
          setDotP(proxy.p);
        }
      })
      .start();
    place(0);
    setDotP(0);

    return () => {
      t.stop();
      group.remove(t);
    };
  }, [fn, duration, curveNonce, reduced, group]);

  /* ── 九条轨道：彗星从右向左跑 ───────────────────────────── */
  useEffect(() => {
    const travel: number[] = [];
    const measure = () => {
      trackRefs.current.forEach((el, i) => {
        travel[i] = Math.max(30, (el?.clientWidth ?? 240) - 40);
      });
    };
    measure();

    let ro: ResizeObserver | null = null;
    if (laneListRef.current && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(laneListRef.current);
    }

    const easeOf = LANES.map((l) => (laneSync ? fn : l.fn));
    const prog = new Array(LANES.length).fill(0);
    const prev = new Array(LANES.length).fill(0);
    let fast = -1;
    let alive = true;
    const PAD = 16;

    const paint = (i: number, raw: number) => {
      const comet = cometRefs.current[i];
      if (!comet) return;
      const e = easeOf[i](clamp01(raw));
      const w = travel[i] ?? 240;
      /* 回拉 / 弹性会越过 1，位置夹在轨道内，数值仍按原样留给“最快”判定 */
      const xOf = (v: number) => Math.min(w - 14, Math.max(3, PAD + (1 - v) * w));
      const headX = xOf(e);
      const dir = raw >= prev[i] ? 1 : -1;
      prev[i] = raw;
      prog[i] = e;

      comet.style.transform = `translate3d(${headX.toFixed(2)}px,0,0)`;

      for (let k = 0; k < TRAIL; k++) {
        const el = trailRefs.current[i * TRAIL + k];
        if (!el) continue;
        const tk = clamp01(raw - dir * (k + 1) * 0.03);
        const ek = easeOf[i](tk);
        const dx = xOf(ek) - headX;
        el.style.transform = `translate3d(${dx.toFixed(2)}px,-50%,0) translateX(-50%)`;
      }

      if (reduced) return;
      let m = 0;
      for (let k = 1; k < prog.length; k++) if (prog[k] > prog[m]) m = k;
      if (m !== fast) {
        fast = m;
        laneRefs.current.forEach((el, k) => {
          if (el) el.dataset.fast = String(k === m);
        });
        if (alive) setLead(m);
      }
    };

    if (reduced) {
      LANES.forEach((_, i) => paint(i, 1));
      return () => {
        ro?.disconnect();
        alive = false;
      };
    }

    const tweens = LANES.map((_, i) => {
      paint(i, 0);
      const proxy = { t: 0 };
      const tw = new TWEEN.Tween(proxy, group)
        .to({ t: 1 }, laneDur)
        .delay(140 + i * 60)
        .repeat(Infinity)
        .repeatDelay(laneYoyo ? 360 : 90)
        .yoyo(laneYoyo)
        .easing(TWEEN.Easing.Linear.None)
        .onUpdate(() => paint(i, proxy.t));
      tw.start();
      return tw;
    });

    return () => {
      alive = false;
      ro?.disconnect();
      tweens.forEach((t) => {
        t.stop();
        group.remove(t);
      });
    };
  }, [laneDur, laneYoyo, laneSync, fn, laneNonce, reduced, group]);

  /* 容器尺寸变化时重新排版（窗口缩放不留下旧像素尺寸） */
  useEffect(() => {
    const el = cardWrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let first = true;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setBox((b) => b + 1));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  /* ── 布局过渡：六张卡 x / y / w / h 补间 ─────────────────── */
  useEffect(() => {
    const wrap = cardWrap.current;
    if (!wrap) return;
    const W = wrap.clientWidth;
    const H = wrap.clientHeight;
    const gap = 8;
    const layouts: Record<Mode, { x: number; y: number; w: number; h: number }[]> = {
      grid: Array.from({ length: 6 }, (_, i) => {
        const c = i % 3;
        const r = Math.floor(i / 3);
        const w = (W - gap * 2) / 3;
        const h = (H - gap) / 2;
        return { x: c * (w + gap), y: r * (h + gap), w, h };
      }),
      row: Array.from({ length: 6 }, (_, i) => {
        const w = (W - gap * 5) / 6;
        return { x: i * (w + gap), y: H * 0.26, w, h: H * 0.48 };
      }),
      stack: Array.from({ length: 6 }, (_, i) => {
        const h = (H - gap * 5) / 6;
        return { x: W * 0.06, y: i * (h + gap), w: W * 0.88, h };
      }),
    };

    const target = layouts[mode];
    const tweens: TWEEN.Tween[] = [];

    const setVal = (el: HTMLElement | null, o: number) => {
      if (!el) return;
      const k = clamp01(o);
      el.style.opacity = k.toFixed(3);
      el.style.transform = `translateY(${((1 - k) * 7).toFixed(2)}px)`;
    };

    target.forEach((to, i) => {
      const el = cardRefs.current[i];
      if (!el) return;
      const num = cardValRefs.current[i];

      if (reduced) {
        el.style.transform = `translate3d(${to.x.toFixed(1)}px,${to.y.toFixed(1)}px,0)`;
        el.style.width = `${to.w.toFixed(1)}px`;
        el.style.height = `${to.h.toFixed(1)}px`;
        el.dataset.x = String(to.x);
        el.dataset.y = String(to.y);
        el.dataset.w = String(to.w);
        el.dataset.h = String(to.h);
        setVal(num, 1);
        return;
      }

      const from = {
        x: parseFloat(el.dataset.x ?? '0'),
        y: parseFloat(el.dataset.y ?? '0'),
        w: parseFloat(el.dataset.w ?? '0'),
        h: parseFloat(el.dataset.h ?? '0'),
      };
      const proxy = { ...from };
      tweens.push(
        new TWEEN.Tween(proxy, group)
          .to(to, duration)
          .delay(i * cardStagger)
          .easing(fn)
          .onUpdate(() => {
            el.style.transform = `translate3d(${proxy.x.toFixed(1)}px,${proxy.y.toFixed(1)}px,0)`;
            el.style.width = `${proxy.w.toFixed(1)}px`;
            el.style.height = `${proxy.h.toFixed(1)}px`;
            el.dataset.x = String(proxy.x);
            el.dataset.y = String(proxy.y);
            el.dataset.w = String(proxy.w);
            el.dataset.h = String(proxy.h);
          })
          .onComplete(() => setLive(Date.now()))
          .start(),
      );

      /* 数字先随出发淡出，再按交错错峰浮回 */
      if (num) {
        const vOut = { o: 1 };
        tweens.push(
          new TWEEN.Tween(vOut, group)
            .to({ o: 0.06 }, Math.min(320, Math.max(150, duration * 0.26)))
            .delay(i * cardStagger * 0.5)
            .easing(TWEEN.Easing.Quadratic.In)
            .onUpdate(() => setVal(num, vOut.o))
            .start(),
        );
        const vIn = { o: 0.06 };
        tweens.push(
          new TWEEN.Tween(vIn, group)
            .to({ o: 1 }, Math.max(240, duration * 0.5))
            .delay(duration * 0.36 + i * cardStagger)
            .easing(TWEEN.Easing.Quadratic.Out)
            .onUpdate(() => setVal(num, vIn.o))
            .start(),
        );
      }
    });

    return () => {
      tweens.forEach((t) => {
        t.stop();
        group.remove(t);
      });
    };
  }, [mode, duration, fn, cardStagger, morphNonce, box, reduced, group]);

  const replayCurve = () => setCurveNonce((n) => n + 1);
  const replayLanes = () => setLaneNonce((n) => n + 1);
  const replayMorph = () => {
    setMorphNonce((n) => n + 1);
    setPulse((p) => p + 1);
  };

  const pickMode = (m: string) => {
    const next = m as Mode;
    if (next !== mode) setMode(next);
    setMorphNonce((n) => n + 1);
    setPulse((p) => p + 1);
  };

  /* curve geometry */
  const curve = useMemo(() => {
    const N = 160;
    return Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N;
      const x = PX0 + t * (PX1 - PX0);
      const y = PY0 - fn(t) * (PY0 - PY1);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }, [fn]);

  const value = fn(dotP);

  return (
    <ExhibitFrame
      index="04"
      title="缓动过渡"
      latin="Tween.js"
      lead="同一条位移，换一条曲线就是另一种性格。蓝色坐标是真实采样值，不是示意图。"
      meta={[{ k: '曲线', v: `${family}.${type}` }, { k: '时长', v: `${duration} ms` }, { k: '补间', v: 'TWEEN 25' }]}
      hud={
        <>
          <span>Δt <b>{(duration / 1000).toFixed(2)}s</b></span>
          <span>VALUE <b>{value.toFixed(3)}</b></span>
          <span>LOOP <b>{live ? 'ON' : '…'}</b></span>
        </>
      }
      split={<><b>曲线实验台</b>九条轨道同时跑，左侧是当前曲线的采样。</>}
      stage={
        <div className="tw-stage">
          {/* ── 01 曲线实验台 ───────────────────────────── */}
          <section className="tw-panel tw-plot">
            <header className="tw-head">
              <span>easing · {family}</span>
              <span className="tw-head__v">VALUE {value.toFixed(3)}</span>
            </header>

            <div className="tw-figure">
              <svg
                viewBox="0 0 420 360"
                className="tw-curve"
                role="img"
                aria-label={`${family} ${type} 缓动曲线，当前采样值 ${value.toFixed(3)}`}
              >
                <defs>
                  <filter id="tw-soft" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="2.6" />
                  </filter>
                  <radialGradient id="tw-halo">
                    <stop offset="0%" stopColor="rgba(216,255,92,0.55)" />
                    <stop offset="45%" stopColor="rgba(216,255,92,0.16)" />
                    <stop offset="100%" stopColor="rgba(216,255,92,0)" />
                  </radialGradient>
                  <clipPath id="tw-clip">
                    <rect x="6" y="6" width="408" height="330" />
                  </clipPath>
                </defs>

                <g clipPath="url(#tw-clip)">
                  {/* 主网格 */}
                  {[0, 1, 2, 3, 4].map((i) => (
                    <line
                      key={`gh${i}`}
                      className="tw-grid"
                      x1={PX0}
                      y1={PY1 + (i * (PY0 - PY1)) / 4}
                      x2={PX1}
                      y2={PY1 + (i * (PY0 - PY1)) / 4}
                    />
                  ))}
                  {[0, 1, 2, 3, 4].map((i) => (
                    <line
                      key={`gv${i}`}
                      className="tw-grid"
                      x1={PX0 + (i * (PX1 - PX0)) / 4}
                      y1={PY1}
                      x2={PX0 + (i * (PX1 - PX0)) / 4}
                      y2={PY0}
                    />
                  ))}

                  {/* 细分刻度 */}
                  {Array.from({ length: 17 }, (_, i) => (
                    <line
                      key={`tx${i}`}
                      className="tw-tick"
                      x1={PX0 + (i * (PX1 - PX0)) / 16}
                      x2={PX0 + (i * (PX1 - PX0)) / 16}
                      y1={PY0}
                      y2={PY0 + (i % 4 === 0 ? 5 : 2.5)}
                    />
                  ))}
                  {Array.from({ length: 11 }, (_, i) => (
                    <line
                      key={`ty${i}`}
                      className="tw-tick"
                      x1={PX0}
                      x2={PX0 - (i % 2 === 0 ? 5 : 2.5)}
                      y1={PY0 - (i * (PY0 - PY1)) / 10}
                      y2={PY0 - (i * (PY0 - PY1)) / 10}
                    />
                  ))}

                  <line className="tw-ref" x1={PX0} y1={PY0} x2={PX1} y2={PY1} />

                  {/* 两段描边：3px 柔光副线 + 主线 */}
                  <path d={curve} className="tw-path tw-path--soft" filter="url(#tw-soft)" />
                  <path d={curve} className="tw-path" />

                  <line ref={guideVRef} className="tw-guide" x1={PX0} x2={PX0} y1={PY0} y2={PY0} />
                  <line ref={guideHRef} className="tw-guide" x1={PX0} x2={PX0} y1={PY0} y2={PY0} />

                  {/* 延迟 120ms 的影子 */}
                  <g ref={ghostRef} className="tw-ghost" transform={`translate(${PX0},${PY0})`}>
                    <circle r="13" fill="url(#tw-halo)" opacity="0.5" />
                    <circle r="3.6" className="tw-ghost__core" />
                  </g>

                  {/* 发光点 */}
                  <g ref={headRef} className="tw-runner" transform={`translate(${PX0},${PY0})`}>
                    <circle r="18" fill="url(#tw-halo)" />
                    <circle r="7.5" className="tw-runner__ring" />
                    <circle r="3.4" className="tw-runner__core" />
                  </g>
                </g>

                <text className="tw-axis tw-axis--k" x={PX0 - 8} y={PY1 + 3} textAnchor="end">1.0</text>
                <text className="tw-axis" x={PX0 - 8} y={(PY0 + PY1) / 2 + 3} textAnchor="end">0.5</text>
                <text className="tw-axis tw-axis--k" x={PX0 - 8} y={PY0 + 3} textAnchor="end">0.0</text>
                <text className="tw-axis" x={PX0} y={PY0 + 22}>t = 0</text>
                <text className="tw-axis" x={(PX0 + PX1) / 2} y={PY0 + 22} textAnchor="middle">0.5</text>
                <text className="tw-axis" x={PX1} y={PY0 + 22} textAnchor="end">t = 1</text>
              </svg>

              <p className="tw-figure__cap">
                影子滞后 120 ms · 副线 3 px · 160 点采样
              </p>
            </div>

            <CtlBar
              onReplay={replayCurve}
              mid={
                <>
                  <Seg
                    label="时长"
                    value={String(duration)}
                    options={[
                      { v: '600', t: '0.6s' },
                      { v: '1200', t: '1.2s' },
                      { v: '2000', t: '2.0s' },
                    ]}
                    onChange={(v) => setDuration(Number(v))}
                  />
                  <span className="tw-ctl__v">{duration}<i> ms</i></span>
                  <span className="tw-ctl__sep" aria-hidden />
                  <Seg
                    label="方向"
                    value={type}
                    options={[
                      { v: 'In', t: '入' },
                      { v: 'Out', t: '出' },
                      { v: 'InOut', t: '入出' },
                    ]}
                    onChange={(v) => setType(v as TypeKey)}
                  />
                </>
              }
            />
          </section>

          {/* ── 02 九条轨道 ─────────────────────────────── */}
          <section className="tw-panel tw-lanes">
            <header className="tw-head">
              <span>九条轨道对照</span>
              <span className="tw-head__v">{reduced ? '静止采样' : `领先 · ${LANES[lead].label}`}</span>
            </header>

            <div className="tw-lane-list" ref={laneListRef}>
              {LANES.map((l, i) => (
                <div className="tw-lane" key={l.label} data-fast="false" ref={(el) => { laneRefs.current[i] = el; }}>
                  <span className="tw-lane__k">{l.label}</span>
                  <div className="tw-track" ref={(el) => { trackRefs.current[i] = el; }}>
                    <span className="tw-track__rail" />
                    <span className="tw-track__origin" />
                    <span className="tw-track__mark" />
                    <span className="tw-comet" ref={(el) => { cometRefs.current[i] = el; }}>
                      {Array.from({ length: TRAIL }, (_, k) => (
                        <i
                          key={k}
                          className={`tw-comet__trail tw-trail-${k + 1}`}
                          ref={(el) => { trailRefs.current[i * TRAIL + k] = el; }}
                        />
                      ))}
                      <i className="tw-comet__body" />
                      <i className="tw-comet__head" />
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <CtlBar
              onReplay={replayLanes}
              mid={
                <>
                  <Seg
                    label="时长"
                    value={String(laneDur)}
                    options={[
                      { v: '800', t: '800' },
                      { v: '1600', t: '1600' },
                      { v: '2600', t: '2600' },
                    ]}
                    onChange={(v) => setLaneDur(Number(v))}
                  />
                  <span className="tw-ctl__v">{laneDur}<i> ms</i></span>
                  <span className="tw-ctl__sep" aria-hidden />
                  <Seg
                    label="回弹"
                    value={laneYoyo ? 'on' : 'off'}
                    options={[
                      { v: 'on', t: '往返' },
                      { v: 'off', t: '单向' },
                    ]}
                    onChange={(v) => setLaneYoyo(v === 'on')}
                  />
                  <Seg
                    label="曲线"
                    value={laneSync ? 'sync' : 'own'}
                    options={[
                      { v: 'own', t: '各自' },
                      { v: 'sync', t: '统一' },
                    ]}
                    onChange={(v) => setLaneSync(v === 'sync')}
                  />
                </>
              }
            />
          </section>

          {/* ── 03 布局过渡 ─────────────────────────────── */}
          <section className="tw-panel tw-morph">
            <header className="tw-head">
              <span>布局过渡</span>
              <span className="tw-head__v">{MODE_LABEL[mode]}</span>
            </header>

            <div className="tw-cards" ref={cardWrap}>
              <span
                className="tw-cards__edge"
                key={pulse}
                aria-hidden
                style={{ animationDuration: `${Math.max(520, duration)}ms` }}
              />
              {['位移', '缩放', '旋转', '颜色', '圆角', '同屏'].map((n, i) => (
                <div
                  className="tw-card"
                  key={n}
                  ref={(el) => { cardRefs.current[i] = el; }}
                  data-x="0"
                  data-y="0"
                  data-w="0"
                  data-h="0"
                >
                  <span className="tw-card__n">{n}</span>
                  <span className="tw-card__v" ref={(el) => { cardValRefs.current[i] = el; }}>
                    <span className="tw-card__num">{(0.42 + i * 0.09).toFixed(2)}</span>
                  </span>
                  <span className="tw-card__bar"><i style={{ width: `${38 + i * 9}%` }} /></span>
                </div>
              ))}
            </div>

            <CtlBar
              onReplay={replayMorph}
              mid={
                <>
                  <Seg
                    label="形态"
                    value={mode}
                    options={[
                      { v: 'grid', t: '网格' },
                      { v: 'row', t: '横排' },
                      { v: 'stack', t: '竖列' },
                    ]}
                    onChange={pickMode}
                  />
                  <span className="tw-ctl__sep" aria-hidden />
                  <Seg
                    label="交错"
                    value={String(cardStagger)}
                    options={[
                      { v: '0', t: '0' },
                      { v: '45', t: '45' },
                      { v: '90', t: '90' },
                    ]}
                    onChange={(v) => setCardStagger(Number(v))}
                  />
                  <span className="tw-ctl__v">{cardStagger}<i> ms</i></span>
                </>
              }
            />
          </section>
        </div>
      }
      dock={
        <>
          <span className="ex-dock__label">曲线</span>
          {FAMILIES.map((f) => (
            <button key={f.k} className="ex-btn" data-on={family === f.k} onClick={() => setFamily(f.k)}>{f.label}</button>
          ))}
          <span className="ex-dock__label">方向</span>
          {TYPES.map((t) => (
            <button key={t.k} className="ex-btn" data-on={type === t.k} onClick={() => setType(t.k)}>{t.label}</button>
          ))}
          <span className="ex-dock__label">{duration}ms</span>
          {[600, 1200, 2000].map((d) => (
            <button key={d} className="ex-btn" data-on={duration === d} onClick={() => setDuration(d)}>{d}</button>
          ))}
        </>
      }
      notes={[
        { k: 'TWEEN', t: '每帧只做一件事', d: '一个全局 update(time) 推进所有补间，没有 CSS 过渡，值全部可读可测。' },
        { k: 'EASING', t: '曲线决定性格', d: '同样的位移，缓出显得果断，弹性显得俏皮，缓入显得迟疑——同一时刻抵达不同位置。' },
        { k: 'TRAIL', t: '拖尾是采样差', d: '彗尾六个点是同一曲线在 t−26ms…t−156ms 的位置，快的轨道尾巴自然拉长。' },
        { k: 'MORPH', t: '布局也能补间', d: '六张卡的 x / y / w / h 同时插值，卡片里的数字再按 45ms 错峰浮入。' },
      ]}
    />
  );
}