import type { Palette } from '../data';
import { useMemo } from 'react';
import { Icon } from '../../components/Icon';
import { useLive, useCounter, useLerpSeries, resample, wobble, noise, smoothSeries } from '../live';
import '../../styles/screen1.css';

const series = (n: number, seed: number) =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const base = 0.42 + Math.sin(t * Math.PI * 2.1 + seed) * 0.16 + Math.sin(t * Math.PI * 5.3 + seed * 2) * 0.06;
    const noise = Math.sin(i * 12.9898 + seed * 78.233) * 0.5 + 0.5;
    return Math.min(0.96, Math.max(0.08, base + noise * 0.1));
  });

const path = (vals: number[], w = 640, h = 220) => {
  const step = w / (vals.length - 1);
  return vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(h - v * h).toFixed(1)}`).join(' ');
};

const area = (vals: number[], w = 640, h = 220) => `${path(vals, w, h)} L${w},${h} L0,${h} Z`;

const NODES = [
  [18, 34], [44, 22], [78, 30], [110, 18], [142, 40],
  [30, 74], [66, 62], [98, 78], [130, 66], [158, 88],
  [22, 116], [56, 104], [92, 122], [124, 106], [156, 124],
];
const EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9],
  [5, 10], [10, 11], [11, 12], [12, 13], [13, 14], [1, 6], [2, 7], [3, 8], [7, 12], [8, 13],
];

const EVENT_POOL = [
  { d: '华东 3 号基站 信噪比跌破阈值', lvl: '高', s: 'bad' },
  { d: '边缘节点 E-17 重新上线', lvl: '低', s: 'ok' },
  { d: '夜班交接完成 · 4 人已签到', lvl: '中', s: 'idle' },
  { d: '干扰源定位到 2.4G 频段 · 已派单', lvl: '高', s: 'bad' },
  { d: '自动扩容触发 · 算力 +8%', lvl: '低', s: 'ok' },
  { d: 'E-22 心跳恢复，丢包回落至 0.03%', lvl: '低', s: 'ok' },
  { d: '汇聚链路拥塞，已切备用通道', lvl: '高', s: 'bad' },
  { d: '西南片区巡检完成', lvl: '中', s: 'idle' },
  { d: '频谱占用率下探至 41%', lvl: '低', s: 'ok' },
] as const;

export function Screen1({ p }: { p: Palette }) {
  const { live, tick } = useLive();
  const norm = (vals: number[]) => {
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    return vals.map((v) => 0.15 + ((v - lo) / (hi - lo || 1)) * 0.7);
  };
  const baseMain = useMemo(() => series(72, 1.3), []);
  const baseSparks = useMemo(
    () => [series(26, 2.1), series(26, 4.7), series(26, 6.2), series(26, 8.4)].map(norm),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const main = useLerpSeries(live ? smoothSeries(resample(baseMain, tick, 1.3, 0.1), 2) : baseMain, 900);
  const sparks = [
    useLerpSeries(live ? smoothSeries(resample(baseSparks[0], tick, 2.1, 0.14)) : baseSparks[0], 820),
    useLerpSeries(live ? smoothSeries(resample(baseSparks[1], tick, 4.7, 0.14)) : baseSparks[1], 820),
    useLerpSeries(live ? smoothSeries(resample(baseSparks[2], tick, 6.2, 0.14)) : baseSparks[2], 820),
    useLerpSeries(live ? smoothSeries(resample(baseSparks[3], tick, 8.4, 0.14)) : baseSparks[3], 820),
  ];
  const ringBases = [0.68, 0.42, 0.86];
  const ringVals = [
    live ? Math.min(0.97, Math.max(0.2, ringBases[0] + (noise(tick, 11) - 0.5) * 0.14)) : ringBases[0],
    live ? Math.min(0.97, Math.max(0.2, ringBases[1] + (noise(tick, 12) - 0.5) * 0.14)) : ringBases[1],
    live ? Math.min(0.97, Math.max(0.2, ringBases[2] + (noise(tick, 13) - 0.5) * 0.12)) : ringBases[2],
  ];
  const nodes = useCounter(live ? Math.round(wobble(1284, tick, 3, 0.03)) : 1284, 700);
  const snr = useCounter(live ? wobble(32.4, tick, 5, 0.05) : 32.4, 700);
  const alarms = live ? 2 + Math.round(noise(tick, 9) * 3) : 3;
  const eventOffset = live ? tick % EVENT_POOL.length : 0;
  const events = Array.from({ length: 5 }, (_, i) => {
    const ev = EVENT_POOL[(eventOffset + i) % EVENT_POOL.length];
    const mins = 41 - i * 7;
    const hh = 22 - Math.floor(mins / 60);
    const mm = ((mins % 60) + 60) % 60;
    return { ...ev, t: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` };
  });

  return (
    <div className="s1">
      <div className="s1-top">
        <div className="s1-top__title">
          <Icon name="pulse" style="geo" size={15} />
          全国信号态势
          <span className="s1-live"><i />REALTIME</span>
        </div>
        <div className="s1-top__metrics">
          <span>在线节点<b>{Math.round(nodes).toLocaleString('en-US')}</b></span>
          <span>平均信噪比<b>{snr.toFixed(1)} dB</b></span>
          <span>未闭环告警<b className="s1-warn">{alarms}</b></span>
        </div>
      </div>

      <div className="s1-grid">
        <section className="s1-panel s1-signal">
          <header className="s1-head">
            <span className="s1-head__t">信号强度 · 近 24 小时</span>
            <span className="s1-head__chips">
              <i className="s1-chip s1-chip--on">华东</i>
              <i className="s1-chip">华南</i>
              <i className="s1-chip">西北</i>
            </span>
          </header>
          <div className="s1-chart">
            <svg viewBox="0 0 640 220" preserveAspectRatio="none" className="s1-chart__svg">
              <defs>
                <linearGradient id="s1fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--p-accent)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--p-accent)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3, 4].map((i) => (
                <line key={i} x1="0" y1={i * 55} x2="640" y2={i * 55} stroke="var(--p-support)" strokeWidth="0.6" />
              ))}
              <line x1="0" y1="70" x2="640" y2="70" stroke="var(--p-bad)" strokeWidth="0.8" strokeDasharray="4 5" opacity="0.55" />
              <path d={area(main)} fill="url(#s1fill)" />
              <path d={path(main)} fill="none" stroke="var(--p-accent)" strokeWidth="1.7" vectorEffect="non-scaling-stroke" />
              <line x1="468" y1="0" x2="468" y2="220" stroke="var(--p-text3)" strokeWidth="0.8" strokeDasharray="2 4" />
              <circle cx="468" cy={220 - main[52] * 220} r="3.4" fill="var(--p-accent)" />
              <circle cx="468" cy={220 - main[52] * 220} r="9" fill="none" stroke="var(--p-accent)" strokeOpacity="0.35" />
              <text x="480" y={215 - main[52] * 220} fill="var(--p-accent)" fontSize="9.5" fontFamily="var(--font-mono)">
                {(20 + main[52] * 70).toFixed(1)}
              </text>
            </svg>
            <div className="s1-chart__axis">
              {['00', '04', '08', '12', '16', '20', '24'].map((h) => <span key={h}>{h}:00</span>)}
            </div>
            <div className="s1-chart__y">
              <span>80</span><span>60</span><span>40</span><span>20</span><span>0</span>
            </div>
          </div>
          <footer className="s1-legend">
            <span><i style={{ background: 'var(--p-accent)' }} />实测</span>
            <span><i style={{ background: 'var(--p-bad)' }} />告警阈值</span>
            <span className="s1-legend__val">当前 64.8</span>
          </footer>
        </section>

        <section className="s1-panel s1-gauges">
          <header className="s1-head"><span className="s1-head__t">链路负载</span></header>
          <div className="s1-rings">
            {[
              { v: ringVals[0], l: '回传', c: 'var(--p-accent)' },
              { v: ringVals[1], l: '接入', c: 'var(--p-ok)' },
              { v: ringVals[2], l: '汇聚', c: 'var(--p-warn)' },
            ].map((r) => (
              <div className="s1-ring" key={r.l}>
                <svg viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="31" fill="none" stroke="var(--p-support)" strokeWidth="3" />
                  <circle
                    cx="40" cy="40" r="31" fill="none" stroke={r.c} strokeWidth="3"
                    strokeDasharray={`${(r.v * 194.7).toFixed(1)} 194.7`} strokeLinecap="round"
                  style={{ transition: 'stroke-dasharray 760ms cubic-bezier(.22,1,.36,1)' }}
                    transform="rotate(-90 40 40)"
                  />
                </svg>
                <b>{Math.round(r.v * 100)}<small>%</small></b>
                <span>{r.l}</span>
              </div>
            ))}
          </div>
          <ul className="s1-loads">
            {[
              { l: '回传链路', v: ringVals[0], n: `${(ringVals[0] * 18.5).toFixed(1)} G` },
              { l: '接入链路', v: ringVals[1], n: `${(ringVals[1] * 10.1).toFixed(1)} G` },
              { l: '汇聚链路', v: ringVals[2], n: `${(ringVals[2] * 9.8).toFixed(1)} G` },
            ].map((r) => (
              <li key={r.l}>
                <span>{r.l}</span>
                <span className="s1-loads__bar"><i style={{ width: `${r.v * 100}%` }} /></span>
                <b>{r.n}</b>
              </li>
            ))}
          </ul>
          <div className="s1-gauges__foot">
            <span>峰值 92% · 22:12</span>
            <span>均值 65%</span>
          </div>
        </section>

        <section className="s1-panel s1-topo">
          <header className="s1-head">
            <span className="s1-head__t">节点拓扑</span>
            <span className="s1-head__n">15 节点 / 19 链路</span>
          </header>
          <svg viewBox="0 0 180 140" className="s1-topo__svg">
            {EDGES.map(([a, b], i) => (
              <line
                key={i}
                x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]}
                stroke="var(--p-support)" strokeWidth="0.7"
                strokeOpacity={i % 5 === 0 ? 0.95 : 0.45}
              />
            ))}
            {NODES.map(([x, y], i) => (
              <g key={i}>
                {i === 7 && <circle cx={x} cy={y} r="7" fill="var(--p-bad)" opacity="0.16" />}
                <circle
                  cx={x} cy={y} r={i === 7 ? 2.6 : 1.9}
                  fill={i === 7 ? 'var(--p-bad)' : i % 4 === 0 ? 'var(--p-accent)' : 'var(--p-text2)'}
                />
              </g>
            ))}
          </svg>
        </section>

        <section className="s1-panel s1-events">
          <header className="s1-head">
            <span className="s1-head__t">事件流</span>
            <span className="s1-head__n">最近 42 分钟</span>
          </header>
          <ul className="s1-list">
            {events.map((e, idx) => (
              <li key={`${e.t}-${idx}`} className="s1-row">
                <span className="s1-row__t">{e.t}</span>
                <span className={`s1-dot s1-dot--${e.s}`} />
                <span className="s1-row__d">{e.d}</span>
                <span className="s1-row__lvl">{e.lvl}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="s1-panel s1-sparks">
          {[
            { l: '吞吐', v: '12.6 G', d: '+4.2' },
            { l: '时延', v: '18 ms', d: '−1.8' },
            { l: '丢包', v: '0.03 %', d: '+0.01' },
            { l: '在线率', v: '99.62 %', d: '−0.04' },
          ].map((s, i) => (
            <div className="s1-spark" key={s.l}>
              <div className="s1-spark__top">
                <span>{s.l}</span>
                <b>{s.v}</b>
              </div>
              <svg viewBox="0 0 120 30" preserveAspectRatio="none">
                <path
                  d={path(sparks[i], 120, 30)}
                  fill="none"
                  stroke={i === 2 ? 'var(--p-warn)' : 'var(--p-accent)'}
                  strokeWidth="1.2"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.9"
                />
              </svg>
              <span className="s1-spark__d">{s.d}</span>
            </div>
          ))}
        </section>
      </div>

      <footer className="s1-foot">
        <span className="s1-foot__k">值班</span>
        {['张一', '李珂', '王锐'].map((n) => (
          <span className="s1-seat" key={n}><i />{n}</span>
        ))}
        <span className="s1-foot__right">数据源 7 · 刷新 3s · 上次同步 1.2s 前</span>
      </footer>
    </div>
  );
}