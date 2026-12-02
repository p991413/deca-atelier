import { useCallback, useEffect, useRef, useState } from 'react';
import { createTimeline, stagger } from 'animejs';
import type { Timeline } from 'animejs';
import { ExhibitFrame } from '../components/ExhibitFrame';
import { AnimeMandala } from '../components/AnimeMandala';
import { circumference, phaseAt, R_TICK_OUT, rnd, SEG, TOTAL } from '../components/animeSpec';
import '../styles/anime.css';

/* ────────────────────────────────────────────────────────────
   参数
   ──────────────────────────────────────────────────────────── */

const EASES = [
  { k: 'outExpo', label: 'Expo' },
  { k: 'inOutQuart', label: 'Quart' },
  { k: 'outElastic', label: 'Elastic' },
  { k: 'inOutSine', label: 'Sine' },
] as const;

type EaseKey = (typeof EASES)[number]['k'];

const TICKS = [48, 72, 96] as const;

/** 涟漪强度：振幅（scaleY 偏移）与正弦波的不透明度 */
const RIPPLES = [
  { k: '关', a: 0, w: 0 },
  { k: '中', a: 0.058, w: 0.44 },
  { k: '强', a: 0.105, w: 0.72 },
] as const;

const SPEEDS = [0.5, 1, 2] as const;

type Cfg = { ease: EaseKey; ticks: number; ripple: number; speed: number };

/** 旋转阶段里三组弧各自转过的角度：外层慢、中层反向、内层最快 */
const ARC_SPIN = [46, -150, 318];

/* ────────────────────────────────────────────────────────────
   建轴：五段挂在同一条 7.2 秒的时间轴上
   ──────────────────────────────────────────────────────────── */

function buildTimeline(
  root: HTMLElement,
  cfg: Cfg,
  hooks: { onHead: (tl: Timeline) => void; onDone: (tl: Timeline) => void },
): Timeline {
  const q = <E extends Element>(sel: string) => root.querySelector<E>(sel);
  const qa = <E extends Element>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  const tl = createTimeline({
    autoplay: false,
    playbackRate: cfg.speed,
    defaults: { ease: cfg.ease },
    onUpdate: hooks.onHead,
    onComplete: hooks.onDone,
  });

  /* ── ① 装配 0 – 2000：刻度从散落到归位，中心细圆同时浮现 ── */

  const ticks = qa<SVGGElement>('[data-an="tick"]');
  const tickLines = qa<SVGLineElement>('[data-an="tickline"]');
  const core = q<SVGGElement>('[data-an="core"]');
  const rail = q<SVGCircleElement>('[data-an="rail"]');
  const spread = 820 / Math.max(1, ticks.length);

  if (rail) {
    tl.add(rail, { strokeDashoffset: [circumference(R_TICK_OUT), 0], duration: 1180 }, 120);
  }

  if (ticks.length) {
    tl.add(
      ticks,
      {
        translateY: (_el: unknown, i = 0) => [-26 - rnd(i, 1) * 44, 0],
        rotate: (_el: unknown, i = 0) => [(rnd(i, 2) - 0.5) * 26, 0],
        opacity: [0, 1],
        duration: 880,
        delay: stagger(spread),
      },
      0,
    );
    tl.add(
      tickLines,
      {
        scaleY: (_el: unknown, i = 0) => [0.32 + rnd(i, 3) * 1.15, 1],
        duration: 880,
        delay: stagger(spread),
      },
      0,
    );
  }
  if (core) {
    tl.add(core, { opacity: [0, 1], scale: [0.62, 1], duration: 900 }, 220);
  }

  /* ── ② 绽放 2000 – 3400：三组弧依次描边，外圈长出 24 个方块 ── */

  const arcs = qa<SVGCircleElement>('[data-an="arc"]');
  const squares = qa<SVGRectElement>('[data-an="sq"]');

  if (arcs.length) {
    tl.add(
      arcs,
      {
        strokeDashoffset: (el: unknown) => {
          const node = el as SVGCircleElement;
          const r = Number(node.getAttribute('r') ?? 0);
          const sweep = Number(node.dataset.sweep ?? 1);
          return [circumference(r) * sweep, 0];
        },
        duration: 1320,
        delay: stagger(290),
      },
      2000,
    );
  }
  if (squares.length) {
    tl.add(squares, { scale: [0, 1], opacity: [0, 1], duration: 620, delay: stagger(26, { from: 'center' }) }, 2480);
  }

  /* ── ③ 旋转 3400 – 7200：线性对转，角度是时间的函数 ── */

  const rots = qa<SVGGElement>('[data-an="rot"]');
  const tickring = q<SVGGElement>('[data-an="tickring"]');
  const sqring = q<SVGGElement>('[data-an="sqring"]');

  if (rots.length) {
    tl.add(rots, { rotate: (_el: unknown, i = 0) => [0, ARC_SPIN[i] ?? 0], duration: 3800, ease: 'linear' }, 3400);
  }
  if (tickring) {
    tl.add(tickring, { rotate: [0, -7], duration: 3800, ease: 'linear' }, 3400);
  }
  if (sqring) {
    tl.add(sqring, { rotate: [0, 13], duration: 3800, ease: 'linear' }, 3400);
  }

  /* ── ④ 涟漪 5200 – 6500：正弦波穿过，同心圆被压成同心的椭圆，卫星绕行一圈 ── */

  const rips = qa<SVGGElement>('[data-an="rip"]');
  const sats = q<SVGGElement>('[data-an="sats"]');
  const satDots = qa<SVGCircleElement>('[data-an="sat"]');
  const wave = q<SVGPathElement>('[data-an="wave"]');
  const pulses = qa<SVGCircleElement>('[data-an="pulse"]');
  const rip = RIPPLES[cfg.ripple] ?? RIPPLES[1];

  if (pulses.length) {
    tl.add(
      pulses,
      { scale: [0.19, 1], opacity: [0, 0.62, 0], duration: 1180, delay: stagger(340), ease: 'outQuad' },
      5220,
    );
  }

  if (rip.a > 0 && rips.length) {
    tl.add(
      rips,
      {
        scaleY: [1, 1 + rip.a, 1 - rip.a * 0.55, 1 + rip.a * 0.32, 1],
        duration: 1300,
        delay: stagger(95),
        ease: 'inOutSine',
      },
      5200,
    );
    if (wave) {
      tl.add(wave, { opacity: [0, rip.w, 0], translateX: [-150, 150], duration: 1300, ease: 'inOutSine' }, 5200);
    }
  }
  if (sats) {
    tl.add(sats, { rotate: [0, 360], duration: 1300, ease: 'linear' }, 5200);
  }
  if (satDots.length) {
    tl.add(satDots, { opacity: [0, 0.95, 0], duration: 1300, delay: stagger(20, { from: 'center' }) }, 5200);
  }

  /* ── ⑤ 收束 6500 – 7200：整体塌向中心，只留一点与一行字 ── */

  const world = q<SVGGElement>('[data-an="world"]');
  const seed = q<SVGCircleElement>('[data-an="seed"]');
  const seedring = q<SVGCircleElement>('[data-an="seedring"]');
  const finalEl = q<HTMLElement>('[data-an="final"]');

  if (world) {
    tl.add(world, { scale: [1, 0.14], opacity: [1, 0.07], duration: 700, ease: 'inOutQuart' }, 6500);
  }
  if (seedring) {
    tl.add(seedring, { opacity: [0, 0.6], scale: [2.2, 1], duration: 460 }, 6740);
  }
  if (seed) {
    tl.add(seed, { opacity: [0, 1], scale: [0.2, 1], duration: 400 }, 6800);
  }
  if (finalEl) {
    tl.add(finalEl, { opacity: [0, 1], translateY: [10, 0], duration: 340 }, 6860);
  }

  return tl;
}

/* ────────────────────────────────────────────────────────────
   页面
   ──────────────────────────────────────────────────────────── */

export function AnimePage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const phaseEls = useRef<(HTMLLIElement | null)[]>([]);
  const lastPhase = useRef(-1);
  const tlRef = useRef<Timeline | null>(null);
  const ratioRef = useRef(0);
  const scrubRef = useRef(false);

  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [ease, setEase] = useState<EaseKey>('outExpo');
  const [ticks, setTicks] = useState<number>(72);
  const [ripple, setRipple] = useState<number>(1);
  const [speed, setSpeed] = useState<number>(1);
  const [playing, setPlaying] = useState(!reduced);

  const playingRef = useRef(!reduced);

  const syncHead = useCallback((tl: Timeline) => {
    const total = Number(tl.duration) || 1;
    const cur = Math.min(Math.max(0, Number(tl.currentTime) || 0), total);
    const r = cur / total;
    ratioRef.current = r;
    if (headRef.current) headRef.current.style.left = `${(r * 100).toFixed(3)}%`;
    if (timeRef.current) timeRef.current.textContent = (cur / 1000).toFixed(2);

    const idx = phaseAt(cur);
    if (idx !== lastPhase.current) {
      lastPhase.current = idx;
      phaseEls.current.forEach((el, k) => {
        if (el) el.dataset.on = k === idx ? 'true' : 'false';
      });
    }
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

    const tl = buildTimeline(root, { ease, ticks, ripple, speed }, {
      onHead: syncHead,
      onDone: (self) => {
        ratioRef.current = 1;
        syncHead(self);
        playingRef.current = false;
        setPlaying(false);
      },
    });
    tlRef.current = tl;

    const total = Number(tl.duration) || 1;

    if (reduced && !playingRef.current) {
      setPlaying(false);
      tl.pause();
      tl.seek(total);
      syncHead(tl);
    } else {
      tl.pause();
      tl.seek(Math.min(1, Math.max(0, ratioRef.current)) * total);
      syncHead(tl);
      if (playingRef.current) tl.play();
    }

    return () => {
      tl.revert();
      if (tlRef.current === tl) tlRef.current = null;
    };
  }, [ease, ticks, ripple, speed, reduced, syncHead]);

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
    },
    [syncHead],
  );

  const pct = (v: number) => `${((v / TOTAL) * 100).toFixed(3)}%`;

  return (
    <ExhibitFrame
      index="03"
      title="动作编排"
      latin="Anime.js"
      lead="一座 7.2 秒的罗盘：刻度归位、弧线绽放、三组对转、波峰穿过、收束成一点。"
      meta={[
        { k: '刻度', v: String(ticks) },
        { k: '段落', v: '5' },
        { k: '时长', v: `${(TOTAL / 1000).toFixed(1)}s` },
      ]}
      split={
        <>
          <b>一件作品，不是两块演示</b>五段共用一条时间轴，参数一改就重建它。
        </>
      }
      stage={
        <div className="ax" ref={stageRef}>
          <div className="ax-main">
            <div className="ax-field">
              <div className="ax-hud" aria-hidden>
                <span>
                  刻度 <b>{ticks}</b>
                </span>
                <span>
                  涟漪 <b>{RIPPLES[ripple].k}</b>
                </span>
                <span>
                  缓动 <b>{ease}</b>
                </span>
              </div>

              <div className="ax-mark">
                <AnimeMandala ticks={ticks} />
                <div className="ax-final" data-an="final">
                  <span className="ax-final__inf">∞</span>
                  <span className="ax-final__t">一次呼吸 {(TOTAL / 1000).toFixed(1)} 秒</span>
                </div>
              </div>
            </div>

            <aside className="ax-side">
              <span className="ax-side__k">段落 / PHASE</span>
              <ol className="ax-phases">
                {SEG.map((s, i) => (
                  <li
                    key={s.k}
                    data-on={i === 0 ? 'true' : 'false'}
                    ref={(el) => {
                      phaseEls.current[i] = el;
                    }}
                  >
                    <em>{String(i + 1).padStart(2, '0')}</em>
                    <span>{s.k}</span>
                    <i>{s.latin}</i>
                  </li>
                ))}
              </ol>
            </aside>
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
                  <span>{(TOTAL / 1000).toFixed(2)} s</span>
                </span>
              </div>

              <span className="ax-sep" />

              <div className="ax-grp">
                <span className="ax-grp__k">速度</span>
                {SPEEDS.map((s) => (
                  <button key={s} className="ax-chip" data-on={s === speed} onClick={() => setSpeed(s)}>
                    {s}×
                  </button>
                ))}
              </div>

              <div className="ax-grp">
                <span className="ax-grp__k">缓动</span>
                {EASES.map((e) => (
                  <button key={e.k} className="ax-chip" data-on={e.k === ease} onClick={() => setEase(e.k)} title={e.k}>
                    {e.label}
                  </button>
                ))}
              </div>

              <div className="ax-grp">
                <span className="ax-grp__k">刻度</span>
                {TICKS.map((t) => (
                  <button key={t} className="ax-chip" data-on={t === ticks} onClick={() => setTicks(t)}>
                    {t}
                  </button>
                ))}
              </div>

              <div className="ax-grp">
                <span className="ax-grp__k">涟漪</span>
                {RIPPLES.map((r, i) => (
                  <button key={r.k} className="ax-chip" data-on={i === ripple} onClick={() => setRipple(i)}>
                    {r.k}
                  </button>
                ))}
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
                      {((TOTAL * i) / 4 / 1000).toFixed(2)}
                    </span>
                  ))}
                </div>

                <div className="ax-lane" aria-hidden>
                  {SEG.map((s) => (
                    <span className="ax-seg" key={s.k} style={{ left: pct(s.s), width: pct(s.e - s.s) }}>
                      <em>{s.k}</em>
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
          t: '刻度是一阵风',
          d: '72 根刻度共用一个 stagger，每根的角度、半径、长度各带一点噪声，收拢时才像校准。',
        },
        {
          k: 'LINEAR',
          t: '旋转必须是线性的',
          d: '三组弧用 linear 对转，角度只跟时间走；拖到 4.1 秒，看到的就是 4.1 秒该有的角度。',
        },
        {
          k: 'RIPPLE',
          t: '波峰做成椭圆',
          d: '正弦波扫过的同时给弧组一个 scaleY 关键帧，同心圆被压成同心的椭圆——涟漪是这样被看见的。',
        },
        {
          k: 'MOTION',
          t: '减弱动态就停终态',
          d: 'reduced-motion 下不自动播放，直接停在收束后那一点与一行字上。',
        },
      ]}
    />
  );
}