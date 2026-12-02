import { useMemo } from 'react';
import type { Palette } from '../data';
import { noise, useLerpSeries, useLive, wobble } from '../live';
import '../../styles/screen8.css';

/* ────────────────────────────────────────────────
   8 · 雾绿 + 银灰 + 酸绿 — 产线 IoT 深色后台
   静态稿 = tick 0；打开「实时数据」后每 2.2s 推一帧。
   ──────────────────────────────────────────────── */

/* — 模温序列：一条有噪声、后段抬升越界的 40 点曲线 — */

function makeSeries(seedInit: number, phase: number, lift: number): number[] {
  let seed = seedInit;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const out: number[] = [];
  for (let i = 0; i < 40; i += 1) {
    const wave = Math.sin(i / 4.9 + phase) * 2.3 + Math.sin(i / 12.3 + phase * 1.6) * 1.1;
    // i > 24 之后模温抬升，尾段进入上限区
    const raw = (i - 24) / 7;
    const r = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    const rise = 8.4 * (r * r * (3 - 2 * r)) + (i > 31 ? (i - 31) * 0.1 : 0);
    out.push(Math.round((65 + wave + rise + lift + (rnd() - 0.5) * 2) * 10) / 10);
  }
  return out;
}

/** 每推一帧：整条序列左移一格，末端按“惯性 + 向阈值上沿回归”追加新值 */
function curveAt(k: number): number[] {
  if (k <= 0) return BASE_CURVE;
  const n = Math.min(k, 400);
  let s = BASE_CURVE.slice();
  for (let i = 1; i <= n; i += 1) {
    const last = s[s.length - 1];
    const prev = s[s.length - 2];
    const inertia = (last - prev) * 0.5;
    const pull = (74.9 - last) * 0.14;
    const jitter = (noise(i, 7) - 0.5) * 1.6;
    const next = Math.min(80.4, Math.max(70.6, last + inertia + pull + jitter));
    s = [...s.slice(1), Math.round(next * 10) / 10];
  }
  return s;
}

const BASE_CURVE = makeSeries(20261101, 0, 0);
const PREV = makeSeries(70713, 1.35, -4.4);

const VB = { w: 560, h: 196 };
const PAD = { l: 32, r: 46, t: 12, b: 24 };
const Y_MIN = 54;
const Y_MAX = 82;
const THRESHOLD = 74.5;

const X0 = PAD.l;
const X1 = VB.w - PAD.r;
const YB = VB.h - PAD.b;
const PLOT_H = YB - PAD.t;

const sx = (i: number, n: number) => X0 + (i / (n - 1)) * (X1 - X0);
const sy = (v: number) => YB - ((v - Y_MIN) / (Y_MAX - Y_MIN)) * PLOT_H;

const toLine = (a: number[]) =>
  a.map((v, i) => `${sx(i, a.length).toFixed(1)},${sy(v).toFixed(1)}`).join(' ');

const toArea = (a: number[]) =>
  `M ${X0.toFixed(1)} ${YB.toFixed(1)} L ${a
    .map((v, i) => `${sx(i, a.length).toFixed(1)} ${sy(v).toFixed(1)}`)
    .join(' L ')} L ${X1.toFixed(1)} ${YB.toFixed(1)} Z`;

const BASE_LAST = BASE_CURVE[BASE_CURVE.length - 1];

const Y_TICKS = [56, 63, 70, 77];
const X_TICKS = [
  { i: 0, t: '14:00' },
  { i: 10, t: '14:10' },
  { i: 20, t: '14:20' },
  { i: 30, t: '14:30' },
  { i: 39, t: '14:40' },
];

/* — 时间格式 — */

const T_HEAD = 14 * 3600 + 42 * 60 + 8; // 14:42:08
const T_LOG = 14 * 3600 + 41 * 60 + 52; // 14:41:52

function hhmmss(total: number): string {
  const s = ((Math.round(total) % 86400) + 86400) % 86400;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/* — 设备磁贴 — */

type DevState = 'run' | 'alarm' | 'off';

type Dev = { id: string; state: DevState; load: number; temp: number | null; note: string };

const DEVICES: Dev[] = [
  { id: 'A-01', state: 'run', load: 82, temp: 61.4, note: '锁模段' },
  { id: 'A-02', state: 'run', load: 74, temp: 58.2, note: '射出段' },
  { id: 'A-03', state: 'alarm', load: 91, temp: BASE_LAST, note: '模温越界' },
  { id: 'A-04', state: 'run', load: 46, temp: 52.1, note: '冷却段' },
  { id: 'A-05', state: 'off', load: 0, temp: null, note: '网关失联' },
  { id: 'A-06', state: 'run', load: 68, temp: 59.7, note: '顶出段' },
  { id: 'A-07', state: 'run', load: 33, temp: 49.3, note: '取件位' },
  { id: 'A-08', state: 'run', load: 79, temp: 63.0, note: '机械手' },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* — OEE 双层环 — */

const OEE = { avail: 88.6, perf: 92.1, quality: 96.1 };
const RING = { size: 176, cx: 88, cy: 88, outer: 70, outerW: 10, inner: 51, innerW: 8 };
const arc = (r: number, pct: number) => (2 * Math.PI * r * pct) / 100;
const circ = (r: number) => 2 * Math.PI * r;

/* — 产线工位 — */

const STATIONS = [
  { x: 40, name: '上料', code: 'S-01', state: 'run', load: '92%' },
  { x: 256, name: '烘干', code: 'S-02', state: 'run', load: '88%' },
  { x: 472, name: '注塑', code: 'S-03', state: 'alarm', load: '74%' },
  { x: 688, name: '冷却', code: 'S-04', state: 'run', load: '81%' },
  { x: 904, name: '包装', code: 'S-05', state: 'run', load: '69%' },
];
const STATION_GAP = 216;

/* — 事件日志 — */

type Lv = 'bad' | 'warn' | 'ok' | 'info';

type LogRow = { id: string; t: string; pt: string; ev: string; lv: Lv; label: string };

const LOG: LogRow[] = [
  {
    id: 'b0',
    t: '14:41:52',
    pt: 'A-03',
    ev: `模温 ${BASE_LAST.toFixed(1)}℃ 超出上限 ${(BASE_LAST - THRESHOLD).toFixed(1)}℃，已锁定射出`,
    lv: 'bad',
    label: '报警',
  },
  { id: 'b1', t: '14:39:07', pt: 'M-02', ev: '换模完成，首件进入视觉确认队列', lv: 'info', label: '信息' },
  { id: 'b2', t: '14:36:40', pt: 'A-05', ev: '网关心跳丢失，点位判为离线待复查', lv: 'warn', label: '警告' },
  { id: 'b3', t: '14:33:12', pt: 'A-06', ev: '节拍回升至 21.4s，恢复标准工时', lv: 'ok', label: '正常' },
  { id: 'b4', t: '14:30:58', pt: 'L-01', ev: '当班产量跨过 12,800 件，达成率 96.4%', lv: 'info', label: '信息' },
];

/** 每推一帧从顶部插一条，最早的一条被挤出（永远 5 行） */
const LOG_POOL: { pt: string; ev: string; lv: Lv; label: string }[] = [
  { pt: 'A-02', ev: '射出压力回落至 82.4 MPa，进入稳压段', lv: 'ok', label: '正常' },
  { pt: 'A-07', ev: '取件位节拍偏离 0.8s，已自动补偿', lv: 'warn', label: '警告' },
  { pt: 'A-08', ev: '机械手完成第 4,182 次取件，重复定位 0.05mm', lv: 'info', label: '信息' },
  { pt: 'A-04', ev: '冷却水温 26.3℃，回路压差正常', lv: 'ok', label: '正常' },
  { pt: 'A-06', ev: '顶出延迟 1.2s，疑似导轨润滑不足', lv: 'warn', label: '警告' },
  { pt: 'L-02', ev: 'SPC 抽检 8 件，尺寸合格率 99.2%', lv: 'info', label: '信息' },
  { pt: 'A-01', ev: '锁模力 1,284 kN，超设定值 2.1%', lv: 'warn', label: '警告' },
  { pt: 'A-03', ev: '模温回落 0.6℃，仍高于上限', lv: 'bad', label: '报警' },
];

function logAt(k: number): LogRow[] {
  if (k <= 0) return LOG;
  return Array.from({ length: 5 }, (_, i) => {
    const n = k - i; // 越大越新
    if (n >= 1) {
      const e = LOG_POOL[(n - 1) % LOG_POOL.length];
      return { ...e, id: `n${n}`, t: hhmmss(T_LOG + n * 3) };
    }
    return LOG[-n];
  });
}

/* — 指标带 — */

const KPIS = [
  { k: '在线设备', v: '22', unit: '/ 24', sub: 'A 组 6 正常 · 1 报警 · 1 离线' },
  { k: '当班产量', v: '12,860', unit: '件', sub: '计划 13,340 · 达成 96.4%' },
  { k: '平均节拍', v: '21.4', unit: 's/模', sub: '较上一班 −0.6s' },
  { k: '单位能耗', v: '4.18', unit: 'kWh', sub: '环比 −3.1% · 低于定额' },
  { k: '待处理报警', v: '1', unit: '条', sub: '最久 00:01:18 · 已通知班组长' },
];

export function Screen8({ p }: { p: Palette }) {
  const { live, tick, reduced } = useLive();
  const k = live ? tick : 0;

  /* 曲线：目标序列每帧左移一位，rAF 平滑推进 */
  const curveTarget = useMemo(() => curveAt(k), [k]);
  const curveEased = useLerpSeries(curveTarget, 760);
  const curve = reduced ? curveTarget : curveEased;

  const last = curveTarget[curveTarget.length - 1];
  const mean = curve.reduce((s, v) => s + v, 0) / curve.length;
  const peak = Math.max(...curve);
  const over = curve.filter((v) => v > THRESHOLD).length;

  /* 磁贴：每帧轻微浮动，A-03 跟着曲线末端走 */
  const devices = useMemo(
    () =>
      DEVICES.map((d, i) => {
        if (k === 0 || d.state === 'off') return d;
        const load = Math.round(clamp(wobble(d.load, k, i + 3, 0.045), 24, 97));
        const temp =
          d.state === 'alarm' || d.temp === null
            ? last
            : Math.round(clamp(wobble(d.temp, k, i + 11, 0.011), 44, 70) * 10) / 10;
        return { ...d, load, temp };
      }),
    [k, last],
  );

  /* OEE：两条 dasharray 与中心数字同源 */
  const oeeTarget = useMemo(() => {
    if (k === 0) return [OEE.avail, OEE.perf, OEE.quality];
    return [
      clamp(wobble(OEE.avail, k, 21, 0.011), 85, 93),
      clamp(wobble(OEE.perf, k, 22, 0.009), 88, 96),
      clamp(wobble(OEE.quality, k, 23, 0.005), 94, 99),
    ];
  }, [k]);
  const oeeEased = useLerpSeries(oeeTarget, 760);
  const [avail, perf, quality] = reduced ? oeeTarget : oeeEased;
  const code = (avail * perf * quality) / 10000;

  const rows = useMemo(() => logAt(k), [k]);

  return (
    <div className="s8" data-mode={p.mode} data-live={live}>
      {/* 页头条 */}
      <div className="s8-head">
        <div className="s8-head__l">
          <span className="s8-eyebrow">07 车间 · 注塑工段 · 白班</span>
          <h2 className="s8-head__title">3 号注塑线 · 实时</h2>
        </div>
        <div className="s8-head__r">
          <div className="s8-seg" role="group" aria-label="时间粒度">
            <button data-on="true">1 分钟</button>
            <button data-on="false">15 分钟</button>
            <button data-on="false">当班</button>
          </div>
          <span className="s8-head__sync">
            同步 {k === 0 ? '14:42:08' : hhmmss(T_HEAD + k * 3)} · 5s
          </span>
          <button className="s8-btn s8-btn--primary">导出班报</button>
        </div>
      </div>

      {/* 指标带 */}
      <div className="s8-kpis">
        {KPIS.map((item, i) => (
          <div className={`s8-kpi${i === 4 ? ' s8-kpi--alert' : ''}`} key={item.k}>
            <span className="s8-kpi__k">{item.k}</span>
            <span className="s8-kpi__v">
              {item.v}
              <i>{item.unit}</i>
            </span>
            <span className="s8-kpi__s">{item.sub}</span>
          </div>
        ))}
      </div>

      {/* 设备磁贴墙 */}
      <section className="s8-panel s8-devices">
        <header className="s8-panel__head">
          <h3>设备磁贴 · A 工段</h3>
          <span>8 台 · 3s 刷新</span>
        </header>
        <div className="s8-tiles">
          {devices.map((d) => (
            <div className={`s8-tile s8-tile--${d.state}`} key={d.id}>
              <div className="s8-tile__top">
                <span className="s8-tile__id">{d.id}</span>
                <span className="s8-tile__dot" aria-hidden="true" />
              </div>
              <div className="s8-tile__load">
                {d.state === 'off' ? (
                  <b className="s8-tile__off">—</b>
                ) : (
                  <>
                    <b>{d.load}</b>
                    <i>%</i>
                  </>
                )}
                <em>{d.state === 'off' ? '离线' : '负载'}</em>
              </div>
              <div className="s8-bar" aria-hidden="true">
                <i style={{ width: `${d.load}%` }} />
              </div>
              <div className="s8-tile__temp">
                <span>{d.note}</span>
                <b>{d.temp === null ? '— ℃' : `${d.temp.toFixed(1)} ℃`}</b>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* OEE 环形 */}
      <section className="s8-panel s8-oee">
        <header className="s8-panel__head">
          <h3>OEE 综合效率</h3>
          <span>5 分钟粒度</span>
        </header>
        <div className="s8-oee__body">
          <div className="s8-ring">
            <svg viewBox={`0 0 ${RING.size} ${RING.size}`} role="img" aria-label="OEE 双层环形图">
              <g transform={`rotate(-90 ${RING.cx} ${RING.cy})`}>
                <circle
                  className="s8-ring__track"
                  cx={RING.cx}
                  cy={RING.cy}
                  r={RING.outer}
                  strokeWidth={RING.outerW}
                />
                <circle
                  className="s8-ring__outer"
                  cx={RING.cx}
                  cy={RING.cy}
                  r={RING.outer}
                  strokeWidth={RING.outerW}
                  strokeDasharray={`${arc(RING.outer, avail).toFixed(2)} ${circ(RING.outer).toFixed(2)}`}
                />
                <circle
                  className="s8-ring__track s8-ring__track--inner"
                  cx={RING.cx}
                  cy={RING.cy}
                  r={RING.inner}
                  strokeWidth={RING.innerW}
                />
                <circle
                  className="s8-ring__inner"
                  cx={RING.cx}
                  cy={RING.cy}
                  r={RING.inner}
                  strokeWidth={RING.innerW}
                  strokeDasharray={`${arc(RING.inner, perf).toFixed(2)} ${circ(RING.inner).toFixed(2)}`}
                />
              </g>
            </svg>
            <div className="s8-ring__center">
              <span>综合 OEE</span>
              <b>
                {code.toFixed(1)}
                <i>%</i>
              </b>
              <em>较上一班 +1.8pt</em>
            </div>
          </div>

          <dl className="s8-oee__list">
            <div>
              <dt>
                <i className="s8-key s8-key--outer" />
                可用率
              </dt>
              <dd>{avail.toFixed(1)}%</dd>
            </div>
            <div>
              <dt>
                <i className="s8-key s8-key--inner" />
                性能
              </dt>
              <dd>{perf.toFixed(1)}%</dd>
            </div>
            <div>
              <dt>
                <i className="s8-key s8-key--quality" />
                良率
              </dt>
              <dd>{quality.toFixed(1)}%</dd>
            </div>
            <p className="s8-oee__foot">口径：可用率 × 性能 × 良率，剔除计划停机 38 分钟。</p>
          </dl>
        </div>
      </section>

      {/* 实时曲线 */}
      <section className="s8-panel s8-curve">
        <header className="s8-panel__head">
          <h3>模温趋势 · A-03 挤出段</h3>
          <span>1 分钟 · 40 点</span>
        </header>
        <div className="s8-curve__body">
          <svg
            className="s8-curve__svg"
            viewBox={`0 0 ${VB.w} ${VB.h}`}
            role="img"
            aria-label="模温趋势曲线"
          >
            <defs>
              <linearGradient id="s8-curve-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: 'var(--p-text)', stopOpacity: 0.22 }} />
                <stop offset="100%" style={{ stopColor: 'var(--p-text)', stopOpacity: 0 }} />
              </linearGradient>
            </defs>

            {Y_TICKS.map((v) => (
              <g key={v}>
                <line className="s8-grid" x1={X0} y1={sy(v)} x2={X1} y2={sy(v)} />
                <text className="s8-axis" x={X0 - 6} y={sy(v) + 3} textAnchor="end">
                  {v}
                </text>
              </g>
            ))}

            <path d={toArea(curve)} fill="url(#s8-curve-grad)" />
            <polyline className="s8-series-prev" points={toLine(PREV)} />
            <polyline className="s8-series-now" points={toLine(curve)} />

            <line className="s8-threshold" x1={X0} y1={sy(THRESHOLD)} x2={X1} y2={sy(THRESHOLD)} />
            <text className="s8-threshold-label" x={X0 + 10} y={sy(THRESHOLD) - 7}>
              阈值 {THRESHOLD}
            </text>

            <circle
              className="s8-dot-now"
              cx={sx(curve.length - 1, curve.length)}
              cy={sy(curve[curve.length - 1])}
              r={3}
            />

            {X_TICKS.map((t, i) => (
              <text
                key={t.t}
                className="s8-axis"
                x={sx(t.i, curve.length)}
                y={VB.h - 6}
                textAnchor="middle"
              >
                {k > 0 && i === X_TICKS.length - 1 ? '现在' : t.t}
              </text>
            ))}
          </svg>

          <aside className="s8-rail">
            <div className="s8-rail__item">
              <i className="s8-key s8-key--now" />
              <span className="s8-rail__name">模温</span>
              <span className="s8-rail__val">{last.toFixed(1)}</span>
            </div>
            <div className="s8-rail__item">
              <i className="s8-key s8-key--prev" />
              <span className="s8-rail__name">上一班</span>
              <span className="s8-rail__val">{PREV[PREV.length - 1].toFixed(1)}</span>
            </div>
            <div className="s8-rail__item">
              <i className="s8-key s8-key--th" />
              <span className="s8-rail__name">上限</span>
              <span className="s8-rail__val">{THRESHOLD.toFixed(1)}</span>
            </div>
            <div className="s8-rail__stats">
              <div>
                <span>均值</span>
                <b>{mean.toFixed(1)}</b>
              </div>
              <div>
                <span>峰值</span>
                <b>{peak.toFixed(1)}</b>
              </div>
              <div>
                <span>越界</span>
                <b>{over} 点</b>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* 事件日志 */}
      <section className="s8-panel s8-log">
        <header className="s8-panel__head">
          <h3>事件日志</h3>
          <span>{k === 0 ? '近 12 分钟 · 5 条' : '每 2.2s 置顶一条'}</span>
        </header>
        <div className="s8-log__rows">
          {rows.map((r, i) => (
            <div
              className={`s8-log__row${r.id.startsWith('n') ? ' s8-log__row--in' : ''}`}
              key={r.id}
              data-age={i}
            >
              <span className="s8-log__t">{r.t}</span>
              <span className="s8-log__pt">{r.pt}</span>
              <span className="s8-log__ev">{r.ev}</span>
              <span className={`s8-log__lv s8-lv--${r.lv}`}>{r.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 产线示意 */}
      <section className="s8-panel s8-line">
        <header className="s8-panel__head">
          <h3>3 号产线 · 工位与在制品</h3>
          <span>在制品 4 · 节拍 21.4s · 传送带 4.2 m/min</span>
        </header>
        <div className="s8-line__body">
          <svg className="s8-line__svg" viewBox="0 0 1120 132" role="img" aria-label="产线工位示意图">
            {/* 传送带 */}
            <line className="s8-belt" x1={24} y1={104} x2={1096} y2={104} />
            <line className="s8-belt s8-belt--dash" x1={24} y1={110} x2={1096} y2={110} />

            {STATIONS.map((s) => (
              <g key={s.code}>
                <line className="s8-stem" x1={s.x + 66} y1={72} x2={s.x + 66} y2={104} />
                <rect
                  className={`s8-station s8-station--${s.state}`}
                  x={s.x}
                  y={14}
                  width={132}
                  height={58}
                  rx={2}
                />
                <circle
                  className={`s8-station__dot s8-station__dot--${s.state}`}
                  cx={s.x + 14}
                  cy={30}
                  r={3}
                />
                <text className="s8-station__name" x={s.x + 24} y={34}>
                  {s.name}
                </text>
                <text className="s8-station__code" x={s.x + 14} y={54}>
                  {s.code}
                </text>
                <text className="s8-station__load" x={s.x + 118} y={54} textAnchor="end">
                  {s.load}
                </text>
                <line className="s8-station__line" x1={s.x + 14} y1={62} x2={s.x + 118} y2={62} />
              </g>
            ))}

            <g
              className="s8-wip"
              style={
                live
                  ? {
                      transform: `translateX(${(k % 5) * STATION_GAP}px)`,
                      transition: reduced ? 'none' : 'transform 720ms cubic-bezier(0.22,1,0.36,1)',
                    }
                  : undefined
              }
            >
              <circle className="s8-wip__halo" cx={40} cy={104} r={9} />
              <circle className="s8-wip__dot" cx={40} cy={104} r={4.5} />
            </g>

            <text className="s8-belt-label" x={24} y={126}>
              上料端
            </text>
            <text className="s8-belt-label" x={1096} y={126} textAnchor="end">
              成品入库
            </text>
          </svg>

          <ol className="s8-line__list">
            {STATIONS.map((s) => (
              <li className={`s8-st s8-st--${s.state}`} key={s.code}>
                <span className="s8-st__dot" aria-hidden="true" />
                <span className="s8-st__name">{s.name}</span>
                <span className="s8-st__code">{s.code}</span>
                <span className="s8-st__load">{s.load}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}