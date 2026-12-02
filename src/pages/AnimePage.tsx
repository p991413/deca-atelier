import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createTimeline, stagger } from 'animejs';
import type { Timeline } from 'animejs';
import { ExhibitFrame } from '../components/ExhibitFrame';
import { AnimeSettle } from '../components/AnimeSettle';
import { AnimeChart } from '../components/AnimeChart';
import { ARC_R, BARS, CHECK_LEN, circum } from '../components/animeSpec';
import '../styles/anime.css';

/* ────────────────────────────────────────────────────────────
   参数
   ──────────────────────────────────────────────────────────── */

const DURS = [600, 1200, 2000] as const;
const STAGS = [20, 60, 120] as const;

const EASES = [
  { k: 'outExpo', label: 'Expo' },
  { k: 'inOutQuart', label: 'Quart' },
  { k: 'outBack', label: 'Back' },
  { k: 'outElastic', label: 'Elastic' },
] as const;

type EaseKey = (typeof EASES)[number]['k'];
type Rig = { dur: number; stag: number; ease: EaseKey };

/* ────────────────────────────────────────────────────────────
   时间轴编排：所有关键帧时间都由 (D, S) 算出来，
   标尺上的分段和真正的 timeline 用的是同一份 plan。
   ──────────────────────────────────────────────────────────── */

function plan(D: number, S: number) {
  const a = {
    ringDur: D * 0.32,
    progStart: D * 0.2,
    progDur: D * 0.6,
    collapse: D * 0.82,
    check: D * 0.845,
    checkDur: D * 0.145,
    receipt: D * 0.87,
    receiptDur: D * 0.15,
    glow: D * 0.83,
    glowDur: D * 0.1,
  };
  const b = {
    barsStart: D * 0.04,
    barsDur: D * 0.46,
    valStart: D * 0.1,
    valDur: D * 0.22,
    lineStart: D * 0.28,
    lineDur: D * 0.44,
    dotStart: D * 0.3,
    axis: D * 0.42,
    axisDur: D * 0.2,
    peak: D * 0.76,
    peakDur: D * 0.16,
  };
  const barEnd = b.barsStart + S * (BARS.length - 1) + b.barsDur;
  const peakEnd = b.peak + b.peakDur;
  const breathe = Math.max(barEnd, peakEnd) + D * 0.03;
  const breatheDur = D * 0.15;
  const total = Math.max(
    barEnd,
    a.progStart + a.progDur,
    a.check + a.checkDur,
    a.receipt + a.receiptDur,
    b.lineStart + b.lineDur,
    breathe + breatheDur,
  );
  return {
    a,
    b: { ...b, barEnd, peakEnd, breathe, breatheDur, dotStagger: b.lineDur / (BARS.length - 1) },
    total,
  };
}

/* ────────────────────────────────────────────────────────────
   建轴：每次都从头建一条 timeline（不是重播），
   由页面把旧轴 revert 掉、新的 seek 回同一进度。
   ──────────────────────────────────────────────────────────── */

function buildTimeline(
  root: HTMLElement,
  rig: Rig,
  hooks: { onHead: (tl: Timeline) => void; onDone: (tl: Timeline) => void },
): { tl: Timeline; paint: () => void } {
  const q = <E extends Element>(sel: string) => root.querySelector<E>(sel);
  const qa = <E extends Element>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  const { a: A, b: B } = plan(rig.dur, rig.stag);
  const D = rig.dur;
  const S = rig.stag;

  /* two numbers that are text, not style: they get repainted from the proxy
     values after every seek so a rewound frame never keeps an old readout */
  const counter = { v: 0 };
  const reveal = { w: 0 };
  const num = root.querySelector<HTMLElement>('[data-an="num"]');
  const clipRect = root.querySelector<SVGRectElement>('[data-an="reveal"]');
  const paint = () => {
    if (num) {
      const s = String(Math.round(Math.min(100, Math.max(0, counter.v))));
      if (num.textContent !== s) num.textContent = s;
    }
    if (clipRect) {
      const s = Math.min(101, Math.max(0, reveal.w)).toFixed(2);
      if (clipRect.getAttribute('width') !== s) clipRect.setAttribute('width', s);
    }
  };

  const tl = createTimeline({
    autoplay: false,
    defaults: { ease: rig.ease },
    onUpdate: (self) => {
      hooks.onHead(self);
      paint();
    },
    onComplete: hooks.onDone,
  });

  /* ── A · 结算成功 ───────────────────────────────────────── */

  const rings = qa<SVGCircleElement>('[data-an="ring"]');
  const arc = q<SVGCircleElement>('[data-an="arc"]');
  const ringGroup = q<SVGGElement>('[data-an="ringGroup"]');
  const arcWrap = q<SVGGElement>('[data-an="arcWrap"]');
  const disc = q<SVGCircleElement>('[data-an="disc"]');
  const check = q<SVGPathElement>('[data-an="check"]');
  const glow = q<SVGGElement>('[data-an="glow"]');
  const core = q<HTMLElement>('[data-an="numwrap"]');
  const receipt = q<HTMLElement>('[data-an="receipt"]');
  const steps = qa<HTMLElement>('[data-an="step"]');

  if (rings.length) {
    tl.add(
      rings,
      {
        strokeDashoffset: (el?: unknown) => {
          const node = el as SVGCircleElement | undefined;
          return [circum(Number(node?.getAttribute('r') ?? 0)), 0];
        },
        duration: A.ringDur,
        delay: stagger(S),
      },
      0,
    );
  }

  if (arc) {
    tl.add(arc, { strokeDashoffset: [circum(ARC_R), 0], duration: A.progDur }, A.progStart);
  }

  /* 环心计数：先压 0，再随进度环走到 100。
     两段写在一起，动画从 0 开始就一直在场，往回拖也不会留下旧读数 */
  tl.add(
    counter,
    {
      v: [
        { to: 0, duration: A.progStart },
        { to: 100, duration: A.progDur },
      ],
      onUpdate: paint,
    },
    0,
  );

  if (steps.length) {
    tl.add(
      steps,
      { opacity: [0.16, 1], duration: D * 0.08, delay: stagger(D * 0.34, { start: D * 0.04 }) },
      0,
    );
  }

  /* 收束：环缩、数字退场、对勾描边、光晕一闪、回执弹出 */
  if (ringGroup) {
    tl.add(ringGroup, { scale: [1, 0.92], opacity: [1, 0.2], duration: D * 0.13 }, A.collapse);
  }
  if (arcWrap) {
    tl.add(arcWrap, { scale: [1, 0.955], duration: D * 0.13 }, A.collapse);
  }
  if (core) {
    tl.add(core, { opacity: [1, 0], duration: D * 0.08 }, A.collapse);
  }
  if (disc) {
    tl.add(disc, { opacity: [0, 1], scale: [0.82, 1], duration: D * 0.16 }, A.collapse + D * 0.02);
  }
  if (check) {
    tl.add(check, { strokeDashoffset: [CHECK_LEN, 0], duration: A.checkDur }, A.check);
  }
  if (glow) {
    tl.add(glow, { opacity: [0, 1, 0], scale: [0.7, 1.32], duration: A.glowDur, ease: 'inOutSine' }, A.glow);
  }
  if (receipt) {
    tl.add(receipt, { opacity: [0, 1], translateX: [-14, 0], duration: A.receiptDur }, A.receipt);
  }

  /* ── B · 报表生长 ───────────────────────────────────────── */

  const bars = qa<HTMLElement>('[data-an="bar"]');
  const barsWrap = q<HTMLElement>('[data-an="bars"]');
  const vals = qa<HTMLElement>('[data-an="barval"]');
  const dots = qa<HTMLElement>('[data-an="dot"]');
  const axis = qa<HTMLElement>('[data-an="axis"]');
  const peak = q<HTMLElement>('[data-an="peak"]');
  const ping = q<HTMLElement>('[data-an="ping"]');

  if (bars.length) {
    tl.add(bars, { scaleY: [0, 1], opacity: [0, 1], duration: B.barsDur, delay: stagger(S) }, B.barsStart);
  }
  if (vals.length) {
    tl.add(vals, { opacity: [0, 1], translateY: [7, 0], duration: B.valDur, delay: stagger(S) }, B.valStart);
  }

  /* 折线：用一个裁剪矩形从左往右拉开，长度按 0–100 的视框算 */
  if (clipRect) {
    tl.add(
      reveal,
      {
        w: [
          { to: 0, duration: B.lineStart },
          { to: 101, duration: B.lineDur },
        ],
        ease: 'inOutSine',
        onUpdate: paint,
      },
      0,
    );
  }

  if (dots.length) {
    tl.add(dots, { opacity: [0, 1], scale: [0.2, 1], duration: D * 0.12, delay: stagger(B.dotStagger) }, B.dotStart);
  }
  if (axis.length) {
    tl.add(axis, { opacity: [0, 1], duration: B.axisDur, delay: stagger(11) }, B.axis);
  }
  if (ping) {
    tl.add(ping, { opacity: [0, 0.85, 0], scale: [0.45, 2.3], duration: D * 0.18, ease: 'outQuad' }, B.peak);
  }
  if (peak) {
    tl.add(peak, { opacity: [0, 1], translateY: [6, 0], duration: B.peakDur }, B.peak);
  }
  if (barsWrap) {
    tl.add(barsWrap, { scaleY: [1, 0.992, 1], duration: B.breatheDur, ease: 'inOutSine' }, B.breathe);
  }

  return { tl, paint };
}

/* ────────────────────────────────────────────────────────────
   页面
   ──────────────────────────────────────────────────────────── */

export function AnimePage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const tlRef = useRef<Timeline | null>(null);
  const paintRef = useRef<() => void>(() => {});
  const ratioRef = useRef(0);
  const scrubRef = useRef(false);

  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [dur, setDur] = useState(1200);
  const [stag, setStag] = useState(60);
  const [ease, setEase] = useState<EaseKey>('outExpo');
  const [playing, setPlaying] = useState(!reduced);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  const playingRef = useRef(!reduced);

  const P = useMemo(() => plan(dur, stag), [dur, stag]);

  const syncHead = useCallback((tl: Timeline) => {
    const total = Number(tl.duration) || 1;
    const cur = Math.min(Math.max(0, Number(tl.currentTime) || 0), total);
    const r = cur / total;
    ratioRef.current = r;
    if (headRef.current) headRef.current.style.left = `${(r * 100).toFixed(3)}%`;
    if (timeRef.current) timeRef.current.textContent = (cur / 1000).toFixed(2);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  /* 参数一变：revert 旧轴 → 建新轴 → seek 回同一进度 */
  useEffect(() => {
    const root = stageRef.current;
    if (!root) return;

    const { tl, paint } = buildTimeline(root, { dur, stag, ease }, {
      onHead: syncHead,
      onDone: (self) => {
        ratioRef.current = 1;
        syncHead(self);
        playingRef.current = false;
        setPlaying(false);
      },
    });
    tlRef.current = tl;
    paintRef.current = paint;

    const total = Number(tl.duration) || 1;

    if (reduced && !playingRef.current) {
      setPlaying(false);
      tl.pause();
      tl.seek(total);
      syncHead(tl);
      paint();
    } else {
      tl.pause();
      tl.seek(Math.min(1, Math.max(0, ratioRef.current)) * total);
      syncHead(tl);
      paint();
      if (playingRef.current) tl.play();
    }

    return () => {
      tl.revert();
      if (tlRef.current === tl) tlRef.current = null;
    };
  }, [dur, stag, ease, reduced, syncHead]);

  const play = useCallback(() => {
    const tl = tlRef.current;
    if (!tl) return;
    const total = Number(tl.duration) || 1;
    if (Number(tl.currentTime) >= total - 1) {
      tl.seek(0);
      ratioRef.current = 0;
    }
    tl.play();
    playingRef.current = true;
    setPlaying(true);
  }, []);

  const pause = useCallback(() => {
    tlRef.current?.pause();
    playingRef.current = false;
    setPlaying(false);
  }, []);

  const toggle = useCallback(() => {
    if (playingRef.current) pause();
    else play();
  }, [pause, play]);

  const replay = useCallback(() => {
    const tl = tlRef.current;
    if (!tl) return;
    ratioRef.current = 0;
    tl.seek(0);
    tl.play();
    playingRef.current = true;
    setPlaying(true);
  }, []);

  /* 拖标尺 = pause + seek，时间轴自己把所有属性重算一遍 */
  const scrubTo = useCallback(
    (clientX: number, el: HTMLElement) => {
      const tl = tlRef.current;
      if (!tl) return;
      const rect = el.getBoundingClientRect();
      const r = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const total = Number(tl.duration) || 1;
      tl.pause();
      tl.seek(r * total);
      ratioRef.current = r;
      playingRef.current = false;
      setPlaying(false);
      syncHead(tl);
      paintRef.current();
    },
    [syncHead],
  );

  const segsA = [
    { k: 'A · 环', s: 0, e: P.a.ringDur + stag * 2 },
    { k: '进度', s: P.a.progStart, e: P.a.progStart + P.a.progDur },
    { k: '收束', s: P.a.collapse, e: P.a.check + P.a.checkDur },
    { k: '回执', s: P.a.receipt, e: P.a.receipt + P.a.receiptDur },
  ];
  const segsB = [
    { k: 'B · 柱', s: P.b.barsStart, e: P.b.barEnd },
    { k: '折线', s: P.b.lineStart, e: P.b.lineStart + P.b.lineDur },
    { k: '刻度', s: P.b.axis, e: P.b.axis + P.b.axisDur },
    { k: '峰值', s: P.b.peak, e: P.b.peakEnd },
    { k: '呼吸', s: P.b.breathe, e: P.b.breathe + P.b.breatheDur },
  ];

  const pct = (v: number) => `${((v / P.total) * 100).toFixed(3)}%`;

  return (
    <ExhibitFrame
      index="03"
      title="动作编排"
      latin="Anime.js"
      lead="两个界面里最常见的动效：一次提交成功，一张报表出场。参数随便改，播放头随便拖。"
      meta={[
        { k: '演示', v: '2' },
        { k: '时间轴', v: '可拖拽' },
        { k: '引擎', v: 'Anime.js 4' },
      ]}
      split={
        <>
          <b>参数化的界面动效</b>同一条时间轴装着两个演示，改参数就是重建它。
        </>
      }
      stage={
        <div className="ax" ref={stageRef} data-grid={showGrid ? 'on' : 'off'} data-labels={showLabels ? 'on' : 'off'}>
          <div className="ax-split">
            <AnimeSettle />
            <div className="ax-div" />
            <AnimeChart />
          </div>

          <div className="ax-console">
            <div className="ax-bar">
              <div className="ax-grp ax-grp--play">
                <button className="ax-btn" onClick={toggle} aria-label={playing ? '暂停' : '播放'}>
                  {playing ? (
                    <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden>
                      <rect x="0.6" y="0.6" width="2.4" height="8.8" fill="currentColor" />
                      <rect x="6" y="0.6" width="2.4" height="8.8" fill="currentColor" />
                    </svg>
                  ) : (
                    <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden>
                      <path d="M1 0.7 8.3 5 1 9.3Z" fill="currentColor" />
                    </svg>
                  )}
                </button>
                <button className="ax-btn" onClick={replay} aria-label="重播">
                  <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
                    <path
                      d="M2 6a4 4 0 1 0 1.3-2.9M2 1.4v3.2h3.2"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <span className="ax-clock">
                  <b ref={timeRef}>0.00</b>
                  <i>/</i>
                  <span>{(P.total / 1000).toFixed(2)} s</span>
                </span>
              </div>

              <span className="ax-sep" />

              <div className="ax-grp">
                <span className="ax-grp__k">时长·ms</span>
                {DURS.map((d) => (
                  <button key={d} className="ax-chip" data-on={d === dur} onClick={() => setDur(d)}>
                    {d}
                  </button>
                ))}
              </div>

              <div className="ax-grp">
                <span className="ax-grp__k">交错</span>
                {STAGS.map((s) => (
                  <button key={s} className="ax-chip" data-on={s === stag} onClick={() => setStag(s)}>
                    {s}
                  </button>
                ))}
              </div>

              <div className="ax-grp">
                <span className="ax-grp__k">缓动</span>
                {EASES.map((e) => (
                  <button
                    key={e.k}
                    className="ax-chip"
                    data-on={e.k === ease}
                    onClick={() => setEase(e.k)}
                    title={`ease: ${e.k}`}
                  >
                    {e.label}
                  </button>
                ))}
              </div>

              <span className="ax-sep" />

              <div className="ax-grp">
                <button
                  className="ax-chip ax-chip--switch"
                  data-on={showGrid}
                  onClick={() => setShowGrid((v) => !v)}
                  aria-pressed={showGrid}
                >
                  网格
                </button>
                <button
                  className="ax-chip ax-chip--switch"
                  data-on={showLabels}
                  onClick={() => setShowLabels((v) => !v)}
                  aria-pressed={showLabels}
                >
                  数值
                </button>
              </div>
            </div>

            <div className="ax-ruler">
              <div
                className="ax-ruler__inner"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrubRef.current = true;
                  scrubTo(e.clientX, e.currentTarget);
                }}
                onPointerMove={(e) => {
                  if (scrubRef.current) scrubTo(e.clientX, e.currentTarget);
                }}
                onPointerUp={(e) => {
                  scrubRef.current = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                }}
                onPointerCancel={() => {
                  scrubRef.current = false;
                }}
              >
                <div className="ax-ticks" aria-hidden>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span key={i} style={{ left: `${i * 25}%` }}>
                      {((P.total * i) / 4 / 1000).toFixed(2)}
                    </span>
                  ))}
                </div>

                <div className="ax-lane" aria-hidden>
                  {segsA.map((sg) => (
                    <span className="ax-seg" key={sg.k} style={{ left: pct(sg.s), width: pct(sg.e - sg.s) }}>
                      <em>{sg.k}</em>
                    </span>
                  ))}
                </div>

                <div className="ax-lane" aria-hidden>
                  {segsB.map((sg) => (
                    <span className="ax-seg" key={sg.k} style={{ left: pct(sg.s), width: pct(sg.e - sg.s) }}>
                      <em>{sg.k}</em>
                    </span>
                  ))}
                </div>

                <div className="ax-head" ref={headRef}>
                  <i />
                </div>
              </div>
            </div>
          </div>
        </div>
      }
      notes={[
        {
          k: 'STAGGER',
          t: '交错决定阅读顺序',
          d: '20 / 60 / 120ms 改的不是快慢，而是眼睛先看见环，还是先看见柱子。',
        },
        {
          k: 'TIMELINE',
          t: '一条轴，两个演示',
          d: 'A 与 B 挂在同一条轴的不同时间点；换参数是重建这条轴，不是重播。',
        },
        {
          k: 'SEEK',
          t: '拖到哪就是哪一帧',
          d: 'seek 把每个属性重算一遍，不依赖录好的中间帧，往回拖也不会花。',
        },
        {
          k: 'MOTION',
          t: '减弱动态就停终态',
          d: '系统开启 reduced-motion 时直接停在最后一帧：信息都在，只是不跑动画。',
        },
      ]}
    />
  );
}