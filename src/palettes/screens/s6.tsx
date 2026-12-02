import { useEffect, useRef, useState } from 'react';
import type { Palette } from '../data';
import { useLive, useLerpSeries, useCounter, noise, resample, wobble, fmt } from '../live';
import '../../styles/screen6.css';

/* ── 数据 ─────────────────────────────────────────────────── */

const WEEKS = ['09-08', '09-15', '09-22', '09-29', '10-06', '10-13', '10-20', '10-27', '11-03', '11-10', '11-17', '11-24', '12-01'];

const THIS = [5240, 5480, 5860, 5720, 6180, 6520, 6410, 6890, 7350, 7180, 7640, 7960, 8180];
const PREV = [4520, 4710, 4980, 5120, 5390, 5610, 5480, 5790, 6010, 6040, 6320, 6580, 6810];

const MAX = 9000;
const BASE_THIS = THIS.map((v) => v / MAX);
const BASE_PREV = PREV.map((v) => v / MAX);

const TOTAL_THIS = THIS.reduce((a, b) => a + b, 0);
const TOTAL_PREV = PREV.reduce((a, b) => a + b, 0);
const DELTA = ((TOTAL_THIS - TOTAL_PREV) / TOTAL_PREV) * 100;

const SHARES = [
  { name: '自然搜索', value: 31.6 },
  { name: '内容社区', value: 24.8 },
  { name: '付费投放', value: 19.3 },
  { name: '私域转介', value: 13.7 },
  { name: '应用商店', value: 10.6 },
];

const TABLE = [
  { name: '自然搜索', value: 27369, delta: 21.4 },
  { name: '内容社区', value: 21479, delta: 34.6 },
  { name: '付费投放', value: 16716, delta: -4.8 },
  { name: '私域转介', value: 11866, delta: 9.3 },
];

const INSIGHTS = [
  {
    kicker: '增长来源',
    src: '渠道拆解',
    text: '内容社区贡献了净增的 61%，是近 90 天唯一连续六周加速的来源。',
    prefix: '+',
    unit: '% 环比',
  },
  {
    kicker: '投放效率',
    src: '付费投放',
    text: '付费投放的单客成本降到 ¥41.2，但首单转化周期比上期长了 2.3 天。',
    prefix: '¥',
    unit: '单客成本',
  },
];

const normalize = (vals: number[]) => {
  const sum = vals.reduce((a, b) => a + b, 0);
  return vals.map((v) => v / sum);
};

/* ── 主图 ─────────────────────────────────────────────────── */

function GrowthChart({ thisTarget, prevTarget, ms }: { thisTarget: number[]; prevTarget: number[]; ms: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);

  const thisN = useLerpSeries(thisTarget, ms);
  const prevN = useLerpSeries(prevTarget, ms);
  const thisVals = thisN.map((v) => v * MAX);
  const prevVals = prevN.map((v) => v * MAX);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? el.getBoundingClientRect().width;
      setWidth(Math.round(w));
    });
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  const W = width || 1120;
  const narrow = W < 700;
  const H = narrow ? 236 : 300;
  const pad = { l: narrow ? 32 : 42, r: 14, t: 28, b: 26 };

  const px = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / (WEEKS.length - 1);
  const py = (v: number) => H - pad.b - (v / MAX) * (H - pad.t - pad.b);

  const line = (series: number[]) => series.map((v, i) => `${i === 0 ? 'M' : 'L'} ${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(' ');

  const area = `${line(thisVals)} L ${px(thisVals.length - 1).toFixed(1)} ${(H - pad.b).toFixed(1)} L ${px(0).toFixed(1)} ${(H - pad.b).toFixed(1)} Z`;

  /* 高亮标注：第 8 周，内容社区首次反超付费投放 */
  const hi = 7;
  const hx = px(hi);
  const hy = py(thisVals[hi]);
  const compact = W < 520;
  const capW = compact ? 92 : 132;
  const flip = hx + 22 + capW > W - 10;
  const dir = flip ? -1 : 1;
  const elbow = Math.max(pad.t - 6, hy - (narrow ? 40 : 52));
  const leader = `M ${hx.toFixed(1)} ${(hy - 7).toFixed(1)} L ${hx.toFixed(1)} ${elbow.toFixed(1)} L ${(hx + dir * (narrow ? 12 : 16)).toFixed(1)} ${elbow.toFixed(1)}`;
  const labelX = hx + dir * (narrow ? 18 : 22);

  const lastX = px(WEEKS.length - 1);
  const xStep = W < 480 ? 4 : W < 620 ? 3 : 2;

  return (
    <div className="s6-plot" ref={ref}>
      <svg className="s6-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="近 90 天新增用户双序列折线图">
        <defs>
          <linearGradient id="s6-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'color-mix(in srgb, var(--p-support) 42%, transparent)' }} />
            <stop offset="100%" style={{ stopColor: 'color-mix(in srgb, var(--p-support) 4%, transparent)' }} />
          </linearGradient>
        </defs>

        {/* 极细网格 */}
        {[9000, 6000, 3000, 0].map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={py(t)}
              y2={py(t)}
              strokeWidth={t === 0 ? 1 : 0.75}
              style={{ stroke: t === 0 ? 'color-mix(in srgb, var(--p-support) 62%, transparent)' : 'color-mix(in srgb, var(--p-support) 34%, transparent)' }}
            />
            <text x={pad.l - 8} y={py(t) + 3} textAnchor="end" className="s6-tick" style={{ fontSize: narrow ? 8.5 : 9.5 }}>
              {t === 0 ? '0' : `${t / 1000}k`}
            </text>
          </g>
        ))}

        {/* 上期 */}
        <path d={line(prevVals)} fill="none" strokeWidth={1.25} strokeDasharray="3 4" style={{ stroke: 'color-mix(in srgb, var(--p-text) 30%, transparent)' }} strokeLinejoin="round" />

        {/* 本期面积 + 线 */}
        <path d={area} fill="url(#s6-area)" />
        <path d={line(thisVals)} fill="none" strokeWidth={1.9} style={{ stroke: 'var(--p-text)' }} strokeLinejoin="round" strokeLinecap="round" />

        {/* 端点圆点 */}
        <circle cx={lastX} cy={py(prevVals[prevVals.length - 1])} r={3} fill="var(--p-surface)" strokeWidth={1.4} style={{ stroke: 'color-mix(in srgb, var(--p-text) 34%, transparent)' }} />
        <circle cx={lastX} cy={py(thisVals[thisVals.length - 1])} r={3.6} fill="var(--p-surface)" strokeWidth={1.9} style={{ stroke: 'var(--p-text)' }} />

        <text x={lastX - 9} y={py(thisVals[thisVals.length - 1]) - 9} textAnchor="end" className="s6-tick" style={{ fontSize: 9.5 }}>
          {fmt(thisVals[thisVals.length - 1], 0)}
        </text>

        {/* 柠檬黄高亮 */}
        <path d={leader} fill="none" strokeWidth={1} style={{ stroke: 'var(--p-accent)' }} />
        <circle cx={hx} cy={hy} r={6.2} fill="none" strokeWidth={1} style={{ stroke: 'var(--p-accent)' }} />
        <circle cx={hx} cy={hy} r={3} style={{ fill: 'var(--p-accent)' }} />
        <text x={labelX} y={elbow + 4} textAnchor={flip ? 'end' : 'start'} className="s6-anno__date" style={{ fontSize: 8.5 }}>
          {compact ? '10-27' : '10-27 · 第 8 周'}
        </text>
        <text x={labelX} y={elbow + 18} textAnchor={flip ? 'end' : 'start'} className="s6-anno__text" style={{ fontSize: compact ? 9 : 10 }}>
          {compact ? '内容社区反超' : '内容社区首次反超付费投放'}
        </text>

        {/* 横轴 */}
        {WEEKS.map((w, i) =>
          i % xStep === 0 ? (
            <text
              key={w}
              x={px(i)}
              y={H - 8}
              textAnchor={i === 0 ? 'start' : i === WEEKS.length - 1 ? 'end' : 'middle'}
              className="s6-tick"
              style={{ fontSize: narrow ? 8 : 9 }}
            >
              {w}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

/* ── 数字块：各自内部插值，不牵动整屏 ─────────────────────── */

function ChartStats({ totalThis, totalPrev, delta, ms }: { totalThis: number; totalPrev: number; delta: number; ms: number }) {
  const a = useCounter(totalThis, ms);
  const b = useCounter(totalPrev, ms);
  const c = useCounter(delta, ms);
  return (
    <div className="s6-chart__stats">
      <div>
        <span>本期</span>
        <b>{fmt(a, 0)}</b>
      </div>
      <div>
        <span>上期</span>
        <b>{fmt(b, 0)}</b>
      </div>
      <div>
        <span>环比</span>
        <b data-tone={c >= 0 ? 'up' : 'down'}>
          {c >= 0 ? '+' : '−'}
          {fmt(Math.abs(c), 1)}%
        </b>
      </div>
    </div>
  );
}

function ChannelBars({ targets, ms }: { targets: number[]; ms: number }) {
  const vals = normalize(useLerpSeries(targets, ms));
  return (
    <>
      <div className="s6-stack" aria-hidden="true">
        {vals.map((v, i) => (
          <i key={SHARES[i].name} data-rank={i + 1} style={{ width: `${v * 100}%` }} />
        ))}
      </div>

      <ul className="s6-bars">
        {vals.map((v, i) => (
          <li className="s6-bar" key={SHARES[i].name}>
            <span className="s6-bar__name">{SHARES[i].name}</span>
            <span className="s6-bar__track">
              <i data-rank={i + 1} style={{ width: `${Math.min(100, (v / 0.34) * 100)}%` }} />
            </span>
            <span className="s6-bar__val">{fmt(v * 100, 1)}%</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function ChannelRow({ name, value, delta, ms }: { name: string; value: number; delta: number; ms: number }) {
  const v = useCounter(value, ms);
  const d = useCounter(delta, ms);
  return (
    <tr>
      <td>{name}</td>
      <td className="num">{fmt(v, 0)}</td>
      <td className="num" data-tone={d >= 0 ? 'up' : 'down'}>
        {d >= 0 ? '+' : '−'}
        {fmt(Math.abs(d), 1)}%
      </td>
    </tr>
  );
}

function Insight({
  kicker,
  src,
  text,
  prefix,
  unit,
  value,
  ms,
}: {
  kicker: string;
  src: string;
  text: string;
  prefix: string;
  unit: string;
  value: number;
  ms: number;
}) {
  const v = useCounter(value, ms);
  return (
    <article className="s6-insight">
      <div className="s6-insight__top">
        <span className="s6-insight__kicker">{kicker}</span>
        <span className="s6-insight__src">{src}</span>
      </div>
      <p>{text}</p>
      <div className="s6-insight__foot">
        <i className="s6-insight__dot" />
        <b>
          {prefix}
          {fmt(v, 1)}
        </b>
        <span>{unit}</span>
      </div>
    </article>
  );
}

function Latency({ on, tick, ms }: { on: boolean; tick: number; ms: number }) {
  const target = on ? Math.round(wobble(41, tick, 27, 0.15)) : 41;
  const v = useCounter(target, ms);
  return <span className="s6-query__hint">上次查询 {Math.round(v)}ms</span>;
}

/* ── 屏幕 ─────────────────────────────────────────────────── */

export function Screen6({ p }: { p: Palette }) {
  const { live, tick, reduced } = useLive();
  const on = live && tick > 0;
  const ms = reduced ? 1 : 760;

  const seriesThis = on ? resample(BASE_THIS, tick, 3, 0.04) : BASE_THIS;
  const seriesPrev = on ? resample(BASE_PREV, tick, 9, 0.04) : BASE_PREV;

  const totalThis = on ? Math.round(seriesThis.reduce((a, b) => a + b, 0) * MAX) : TOTAL_THIS;
  const totalPrev = on ? Math.round(seriesPrev.reduce((a, b) => a + b, 0) * MAX) : TOTAL_PREV;
  const delta = ((totalThis - totalPrev) / totalPrev) * 100;

  const sharesRaw = on ? resample(SHARES.map((s) => s.value / 100), tick, 21, 0.05) : SHARES.map((s) => s.value / 100);
  const shares = normalize(sharesRaw);

  const rows = TABLE.map((r, i) => ({
    name: r.name,
    value: on ? Math.round(shares[i] * totalThis) : r.value,
    delta: on ? r.delta + (noise(tick + i * 7, 33) - 0.5) * 13 : r.delta,
  }));

  const cost = on ? wobble(41.2, tick, 17, 0.06) : 41.2;

  return (
    <div className="s6" data-palette={p.id} data-live={on}>
      {/* 1 · 自然语言查询 */}
      <div className="s6-query">
        <svg className="s6-query__icon" width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
          <circle cx="6.4" cy="6.4" r="4.6" fill="none" strokeWidth="1.2" style={{ stroke: 'var(--p-text3)' }} />
          <path d="M10 10l3.4 3.4" fill="none" strokeWidth="1.2" style={{ stroke: 'var(--p-text3)' }} strokeLinecap="round" />
        </svg>
        <input
          className="s6-query__input"
          defaultValue="最近 90 天 · 新用户 · 按渠道拆分"
          aria-label="自然语言查询"
          spellCheck={false}
        />
        <Latency on={on} tick={tick} ms={ms} />
        <button className="s6-run">运行</button>
      </div>

      {/* 2 · 主图 */}
      <section className="s6-card s6-chart">
        <header className="s6-chart__head">
          <div className="s6-chart__titles">
            <h3>新增用户<span>按周</span></h3>
            <p>近 90 天 · 新用户 · 按渠道拆分 · 数据截至 12-01</p>
          </div>
          <ChartStats totalThis={totalThis} totalPrev={totalPrev} delta={delta} ms={ms} />
        </header>

        <div className="s6-legend">
          <span className="s6-legend__item">
            <i data-kind="line" />
            本期
          </span>
          <span className="s6-legend__item">
            <i data-kind="dash" />
            上期
          </span>
        </div>

        <GrowthChart thisTarget={seriesThis} prevTarget={seriesPrev} ms={ms} />
        <p className="s6-chart__foot">口径 · 新用户指注册后 7 日内完成激活的账号；环比按渠道去重后计算。</p>
      </section>

      {/* 3 · 渠道占比 + 4 · 对比表 */}
      <div className="s6-row">
        <section className="s6-card s6-shares">
          <header className="s6-block__head">
            <h3>渠道结构</h3>
            <span>新增用户占比 · 5 个来源</span>
          </header>

          <ChannelBars targets={sharesRaw} ms={ms} />
        </section>

        <section className="s6-card s6-table">
          <header className="s6-block__head">
            <h3>渠道对比</h3>
            <span>本期 vs 上期</span>
          </header>

          <table>
            <thead>
              <tr>
                <th scope="col">渠道</th>
                <th scope="col" className="num">本期</th>
                <th scope="col" className="num">环比</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <ChannelRow key={r.name} name={r.name} value={r.value} delta={r.delta} ms={ms} />
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* 5 · 洞察卡 */}
      <div className="s6-insights">
        <Insight {...INSIGHTS[0]} value={rows[1].delta} ms={ms} />
        <Insight {...INSIGHTS[1]} value={cost} ms={ms} />
      </div>
    </div>
  );
}