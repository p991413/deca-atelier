import { useEffect, useMemo, useRef, useState } from 'react';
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

export function TweenPage() {
  const [family, setFamily] = useState<FamilyKey>('Cubic');
  const [type, setType] = useState<TypeKey>('InOut');
  const [duration, setDuration] = useState(1200);
  const [mode, setMode] = useState<Mode>('grid');
  const [laneDur, setLaneDur] = useState(1600);
  const [laneYoyo, setLaneYoyo] = useState(true);
  const [laneSync, setLaneSync] = useState(false);
  const [cardStagger, setCardStagger] = useState(45);
  const [nonce, setNonce] = useState(0);
  const [dotP, setDotP] = useState(0);
  const [live, setLive] = useState(0);

  const laneRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dotRef = useRef<SVGCircleElement>(null);
  const cardWrap = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const widths = useRef<number[]>([]);

  const group = useRef<TWEEN.Group>(new TWEEN.Group()).current;
  useTicker(group);

  const fn = useMemo(() => ease(family, type), [family, type]);

  /* one continuous tween drives the sample dot on the curve */
  useEffect(() => {
    const proxy = { p: 0 };
    const t = new TWEEN.Tween(proxy, group)
      .to({ p: 1 }, 2400)
      .repeat(Infinity)
      .delay(300)
      .easing(TWEEN.Easing.Linear.None)
      .onUpdate(() => setDotP(proxy.p));
    t.start();
    return () => {
      t.stop();
    };
  }, []);

  /* nine lanes, each looping with its own easing */
  useEffect(() => {
    const measure = () => {
      widths.current = laneRefs.current.map((el) => (el?.parentElement ? el.parentElement.clientWidth - 22 : 200));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (laneRefs.current[0]?.parentElement) ro.observe(laneRefs.current[0].parentElement);

    const tweens = LANES.map((lane, i) => {
      const proxy = { x: 0 };
      const t = new TWEEN.Tween(proxy, group)
        .to({ x: 1 }, laneDur)
        .delay(140 + i * 60)
        .repeat(Infinity)
        .repeatDelay(laneYoyo ? 380 : 120)
        .yoyo(laneYoyo)
        .easing(laneSync ? fn : lane.fn)
        .onUpdate(() => {
          const el = laneRefs.current[i];
          if (!el) return;
          const w = Math.max(20, widths.current[i] ?? 200);
          el.style.transform = `translate3d(${(proxy.x * w).toFixed(1)}px,0,0)`;
        });
      t.start();
      return t;
    });

    return () => {
      ro.disconnect();
      tweens.forEach((t) => {
        t.stop();
        group.remove(t);
      });
      laneRefs.current.forEach((el) => {
        if (el) el.style.transform = 'translate3d(0,0,0)';
      });
    };
  }, [laneDur, laneYoyo, laneSync, fn, group, nonce]);

  /* six cards re-laid-out whenever the mode or the easing changes */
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
    const tweens = target.map((t, i) => {
      const el = cardRefs.current[i];
      if (!el) return null;
      const from = {
        x: parseFloat(el.dataset.x ?? '0'),
        y: parseFloat(el.dataset.y ?? '0'),
        w: parseFloat(el.dataset.w ?? '0'),
        h: parseFloat(el.dataset.h ?? '0'),
      };
      const proxy = { ...from };
      return new TWEEN.Tween(proxy, group)
        .to(t, duration)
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
        .start();
    });

    return () => {
      tweens.forEach((t) => {
        t?.stop();
        if (t) group.remove(t);
      });
    };
  }, [mode, duration, fn, cardStagger, nonce, group]);

  /* curve geometry */
  const curve = useMemo(() => {
    const N = 120;
    const pts = Array.from({ length: N + 1 }, (_, i) => {
      const x = i / N;
      return [x * 320 + 30, 330 - fn(x) * 280] as [number, number];
    });
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  }, [fn]);

  const dotY = 330 - fn(dotP) * 280;
  const dotX = 30 + dotP * 320;

  return (
    <ExhibitFrame
      index="04"
      title="缓动过渡"
      latin="Tween.js"
      lead="同一条位移，换一条曲线就是另一种性格。蓝色坐标是真实采样值，不是示意图。"
      meta={[{ k: '曲线', v: `${family}.${type}` }, { k: '时长', v: `${duration} ms` }, { k: '补间', v: 'TWEEN 25' }]}
      hud={<><span>Δt <b>{(duration / 1000).toFixed(2)}s</b></span><span>VALUE <b>{fn(dotP).toFixed(3)}</b></span><span>LOOP <b>{live ? 'ON' : '…'}</b></span></>}
      split={<><b>曲线实验台</b>九条轨道同时跑，左侧是当前曲线的采样。</>}
      stage={
        <div className="tw-stage">
          <section className="tw-panel tw-plot">
            <header className="tw-head">
              <span>easing · {family}</span>
              <span className="tw-head__v">{type}</span>
            </header>
            <svg viewBox="0 0 380 380" className="tw-curve">
              {[0, 1, 2, 3, 4].map((i) => (
                <line key={`h${i}`} x1="30" y1={50 + i * 70} x2="350" y2={50 + i * 70} className="tw-grid-line" />
              ))}
              {[0, 1, 2, 3, 4].map((i) => (
                <line key={`v${i}`} x1={30 + i * 80} y1="50" x2={30 + i * 80} y2="330" className="tw-grid-line" />
              ))}
              <line x1="30" y1="330" x2="350" y2="50" className="tw-linear" />
              <path d={curve} className="tw-path" />
              <circle cx={dotX} cy={dotY} r="4" className="tw-dot" />
              <circle ref={dotRef} cx={dotX} cy={dotY} r="11" className="tw-dot-halo" />
              <text x="30" y="354" className="tw-axis">t = 0</text>
              <text x="350" y="354" className="tw-axis" textAnchor="end">t = 1</text>
              <text x="10" y="54" className="tw-axis">1.0</text>
              <text x="10" y="334" className="tw-axis">0.0</text>
            </svg>
            <p className="tw-note">当前值 {fn(dotP).toFixed(3)} · 线性参考为灰色对角线</p>
          </section>

          <section className="tw-panel tw-lanes">
            <header className="tw-head">
              <span>九条轨道对照</span>
              <span className="tw-head__v">{laneSync ? '统一曲线' : '各自曲线'}</span>
            </header>
            <div className="tw-ctrl">
              <span className="tw-ctrl__k">时长</span>
              {[800, 1600, 2600].map((d) => (
                <button key={d} className="tw-chip" data-on={laneDur === d} onClick={() => setLaneDur(d)}>{d}</button>
              ))}
              <span className="tw-ctrl__k">回弹</span>
              <button className="tw-chip" data-on={laneYoyo} onClick={() => setLaneYoyo((v) => !v)}>{laneYoyo ? '往返' : '单向'}</button>
              <span className="tw-ctrl__k">曲线</span>
              <button className="tw-chip" data-on={laneSync} onClick={() => setLaneSync((v) => !v)}>{laneSync ? '统一' : '各自'}</button>
              <button className="tw-chip tw-chip--go" onClick={() => setNonce((n) => n + 1)}>重播</button>
            </div>
            <div className="tw-lane-list">
              {LANES.map((l, i) => (
                <div className="tw-lane" key={l.label}>
                  <span className="tw-lane__k">{l.label}</span>
                  <span className="tw-track">
                    <div className="tw-track__inner">
                      <div className="tw-box" ref={(el) => { laneRefs.current[i] = el; }} />
                    </div>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="tw-panel tw-morph">
            <header className="tw-head">
              <span>布局过渡</span>
              <span className="tw-head__v">{mode === 'grid' ? '三列网格' : mode === 'row' ? '单行' : '竖列'}</span>
            </header>
            <div className="tw-ctrl">
              <span className="tw-ctrl__k">交错</span>
              {[0, 45, 90].map((d) => (
                <button key={d} className="tw-chip" data-on={cardStagger === d} onClick={() => setCardStagger(d)}>{d}ms</button>
              ))}
              <button className="tw-chip tw-chip--go" onClick={() => setNonce((n) => n + 1)}>重放</button>
            </div>
            <div className="tw-cards" ref={cardWrap}>
              {['位移', '缩放', '旋转', '颜色', '圆角', '同屏'].map((n, i) => (
                <div
                  className="tw-card"
                  key={n}
                  ref={(el) => { cardRefs.current[i] = el; }}
                  data-x="0" data-y="0" data-w="0" data-h="0"
                >
                  <span className="tw-card__n">{n}</span>
                  <span className="tw-card__v">{(0.42 + i * 0.09).toFixed(2)}</span>
                  <span className="tw-card__bar"><i style={{ width: `${38 + i * 9}%` }} /></span>
                </div>
              ))}
            </div>
            <div className="tw-modes">
              {(['grid', 'row', 'stack'] as Mode[]).map((m) => (
                <button key={m} className="tw-mode" data-on={mode === m} onClick={() => setMode(m)}>
                  {m === 'grid' ? '网格' : m === 'row' ? '横排' : '竖列'}
                </button>
              ))}
            </div>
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
        { k: 'EASING', t: '曲线决定性格', d: '同样的 320px 位移，缓出显得果断，弹性显得俏皮，缓入显得迟疑。' },
        { k: 'MORPH', t: '布局也能补间', d: '六张卡的 x / y / w / h 同时插值，切换布局不是跳变而是迁移。' },
        { k: 'STAGGER', t: '45ms 的错位', d: '卡片依次出发，视线才有先后；同时出发只会看到一团同时到位的色块。' },
      ]}
    />
  );
}