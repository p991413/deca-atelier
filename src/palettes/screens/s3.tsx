import { useEffect, useMemo, useRef, useState } from 'react';
import type { Palette } from '../data';
import '../../styles/screen3.css';
import { useLive, noise, smoothSeries } from '../live';

const baseWave = Array.from({ length: 160 }, (_, i) => {
  const t = i / 160;
  return 0.42 + Math.sin(t * Math.PI * 9) * 0.14 + Math.sin(t * Math.PI * 31 + 1.2) * 0.07 +
    (Math.sin(i * 45.233) * 0.5 + 0.5) * 0.09 + (i > 96 && i < 118 ? 0.16 : 0);
});

type Tile = { id: string; n: string; s: string; temp: number; load: number; k: 'ok' | 'idle' | 'bad' | 'stop' };

const TILES: Tile[] = [
  { id: 'M-01', n: '压铸', s: '运行', temp: 212, load: 0.68, k: 'ok' },
  { id: 'M-02', n: '压铸', s: '运行', temp: 206, load: 0.71, k: 'ok' },
  { id: 'M-03', n: '去毛刺', s: '待机', temp: 48, load: 0.12, k: 'idle' },
  { id: 'M-04', n: '精车', s: '运行', temp: 188, load: 0.84, k: 'ok' },
  { id: 'M-05', n: '热处理', s: '报警', temp: 264, load: 0.96, k: 'bad' },
  { id: 'M-06', n: '检测', s: '停机', temp: 32, load: 0, k: 'stop' },
];

type Alarm = { t: string; c: string; m: string; l: string; k: string };

const ALARM_SEED: Alarm[] = [
  { t: '14:22', c: 'A-114', m: '热处理炉温差超限 2.8°C', l: '高', k: 'bad' },
  { t: '14:06', c: 'A-109', m: '精车主轴振动持续上升', l: '中', k: 'warn' },
  { t: '13:41', c: 'A-102', m: '去毛刺机待机超过 30 分钟', l: '低', k: 'idle' },
  { t: '13:12', c: 'A-098', m: '压铸模温波动 ±6°C', l: '中', k: 'warn' },
];

const ALARM_POOL = [
  { c: 'A-121', m: 'M-02 合模压力短时不足', l: '中', k: 'warn' },
  { c: 'A-118', m: 'M-04 刀具寿命剩余 8%', l: '低', k: 'idle' },
  { c: 'A-117', m: 'M-05 炉门开合次数异常', l: '高', k: 'bad' },
  { c: 'A-116', m: 'M-01 冷却水温 +3.4°C', l: '中', k: 'warn' },
  { c: 'A-112', m: 'M-03 重新启动，首件待检', l: '低', k: 'idle' },
  { c: 'A-111', m: 'M-06 视觉标定过期', l: '中', k: 'warn' },
] as const;

const GANTT = [
  { lane: '甲班', bars: [{ x: 0.04, w: 0.24, t: '换模' }, { x: 0.36, w: 0.14, t: '润滑', q: 'ok' }, { x: 0.62, w: 0.2, t: '点检' }] },
  { lane: '乙班', bars: [{ x: 0.1, w: 0.18, t: '调试' }, { x: 0.42, w: 0.26, t: '停机检修', q: 'bad' }, { x: 0.74, w: 0.14, t: '复机' }] },
  { lane: '丙班', bars: [{ x: 0.06, w: 0.3, t: '保养' }, { x: 0.5, w: 0.16, t: '换刀', q: 'ok' }] },
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function Screen3(_: { p: Palette }) {
  const { live, tick, pulse } = useLive();

  /* ── 波形：实时滚动，每拍左移一格并追加新点 ── */
  const buf = useRef<number[]>(baseWave);
  const [wave, setWave] = useState<number[]>(baseWave);
  useEffect(() => {
    if (!live) {
      buf.current = baseWave;
      setWave(baseWave);
      return;
    }
    const next = buf.current.slice(1);
    const last = buf.current[buf.current.length - 1] ?? 0.42;
    // mean-reverting vibration: stays inside the band instead of climbing to the ceiling
    const v = clamp(last + (0.44 - last) * 0.3 + (noise(tick, 41) - 0.5) * 0.2, 0.14, 0.86);
    next.push(v);
    buf.current = next;
    setWave(next);
  }, [tick, live]);

  /* ── 设备磁贴 ── */
  const tiles = TILES.map((t, i) => {
    if (!live) return t;
    const load = clamp(t.load + (noise(tick + i, 3) - 0.5) * 0.09, 0, 0.99);
    const temp = Math.round(t.temp * (1 + (noise(tick + i, 9) - 0.5) * 0.035));
    let s: string = t.s;
    if (t.id === 'M-03') s = noise(tick, 27) > 0.55 ? '运行' : '待机';
    if (t.id === 'M-04' && noise(tick, 31) > 0.86) s = '待机';
    return { ...t, load, temp, s };
  });

  /* ── 告警：新的一条从顶部进，旧的一条出 ── */
  const [alarms, setAlarms] = useState<Alarm[]>(ALARM_SEED);
  const alarmSeq = useRef(0);
  useEffect(() => {
    if (!live) {
      setAlarms(ALARM_SEED);
      return;
    }
    if (tick % 2 !== 0) return;
    alarmSeq.current += 1;
    const pick = ALARM_POOL[alarmSeq.current % ALARM_POOL.length];
    const mm = (22 + alarmSeq.current * 3) % 60;
    setAlarms((prev) => [{ ...pick, t: `14:${String(mm).padStart(2, '0')}` }, ...prev.slice(0, 3)]);
  }, [tick, live]);

  /* ── 检修甘特：当前时间线 + 一处工期变化 ── */
  const nowX = live ? 0.06 + ((tick * 0.055) % 0.86) : 0.36;
  const gantt = useMemo(() => {
    if (!live) return GANTT;
    return GANTT.map((lane, li) => ({
      ...lane,
      bars: lane.bars.map((b, bi) => ({
        ...b,
        w: clamp(b.w + (noise(tick + li * 5 + bi, 51) - 0.5) * 0.08, 0.08, 0.36),
      })),
    }));
  }, [tick, live]);

  /* ── 阈值与班次 ── */
  const sliders = [
    { l: '预警阈值', v: live ? 3.5 + (noise(tick, 61) - 0.5) * 0.3 : 3.5, u: 'mm/s', min: 1, max: 6 },
    { l: '告警阈值', v: live ? 4.2 + (noise(tick, 62) - 0.5) * 0.2 : 4.2, u: 'mm/s', min: 1, max: 8 },
    { l: '采样周期', v: live ? 3 + Math.round((noise(tick, 63) - 0.5) * 2) : 3, u: 's', min: 1, max: 10 },
  ];
  const shifts = [
    { n: '甲班', oee: live ? 82.4 + (noise(tick, 71) - 0.5) * 2.4 : 82.4, stop: live ? 42 + Math.round((noise(tick, 72) - 0.5) * 10) : 42 },
    { n: '乙班', oee: live ? 78.1 + (noise(tick, 73) - 0.5) * 2.4 : 78.1, stop: live ? 65 + Math.round((noise(tick, 74) - 0.5) * 12) : 65 },
    { n: '丙班', oee: live ? 85.6 + (noise(tick, 75) - 0.5) * 2.0 : 85.6, stop: live ? 28 + Math.round((noise(tick, 76) - 0.5) * 8) : 28 },
  ];
  const peak = Math.max(...wave);
  const stats = smoothSeries(wave, 1);
  const mean = stats.reduce((a, b) => a + b, 0) / stats.length;
  const clock = live ? `14:${String((22 + tick * 3) % 60).padStart(2, '0')}:${String((tick * 7) % 60).padStart(2, '0')}` : '14:42:08';

  return (
    <div className="s3">
      <div className="s3-tiles">
        {tiles.map((t) => (
          <div className={`s3-tile s3-tile--${t.k}`} key={t.id}>
            <div className="s3-tile__top">
              <span className="s3-tile__id">{t.id}</span>
              <span className="s3-tile__state">{t.s}</span>
            </div>
            <div className="s3-tile__name">{t.n}</div>
            <div className="s3-tile__row">
              <span className="s3-tile__temp">{t.temp}<small>°C</small></span>
              <span className="s3-tile__load">{Math.round(t.load * 100)}%</span>
            </div>
            <div className="s3-tile__bar"><i style={{ width: `${t.load * 100}%`, transition: 'width 700ms var(--ease-out)' }} /></div>
          </div>
        ))}
      </div>

      <div className="s3-grid">
        <section className="s3-panel s3-wave">
          <header className="s3-head">
            <span className="s3-head__t">
              主轴振动 · M-04
              {live && <i className="s3-rec" data-pulse={pulse % 2} />}
            </span>
            <span className="s3-head__m">采样 3s · 阈值 4.2 mm/s · {clock}</span>
          </header>
          <div className="s3-wave__box">
            <svg viewBox="0 0 640 150" preserveAspectRatio="none">
              {[0, 1, 2, 3, 4].map((i) => (
                <line key={i} x1="0" y1={8 + i * 34} x2="640" y2={8 + i * 34} stroke="var(--p-support)" strokeWidth="0.5" strokeOpacity="0.7" />
              ))}
              <line x1="0" y1="26" x2="640" y2="26" stroke="var(--p-bad)" strokeWidth="0.9" strokeDasharray="5 4" />
              <path
                d={wave.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * (640 / 159)).toFixed(1)},${(150 - v * 150).toFixed(1)}`).join(' ')}
                fill="none" stroke="var(--p-text)" strokeWidth="1.1" vectorEffect="non-scaling-stroke"
              />
              <rect x={Math.max(0, wave.indexOf(peak) - 8) * (640 / 159)} y="0" width="88" height="150" fill="var(--p-bad)" opacity="0.07" />
              <text x={Math.min(560, Math.max(0, wave.indexOf(peak) - 8) * (640 / 159) + 8)} y="18" fontSize="8" fill="var(--p-bad)" fontFamily="var(--font-mono)">峰值段</text>
            </svg>
            <div className="s3-wave__axis">
              {['13:50', '13:55', '14:00', '14:05', '14:10', '14:15'].map((t) => <span key={t}>{t}</span>)}
            </div>
          </div>
          <div className="s3-wave__stats">
            <span>峰值<b>{(peak * 5.6).toFixed(2)}</b></span>
            <span>均值<b>{(mean * 5.2).toFixed(2)}</b></span>
            <span>均方根<b>{(mean * 5.5).toFixed(2)}</b></span>
            <span className="s3-wave__link">查看频谱</span>
          </div>
        </section>

        <section className="s3-panel s3-alarms">
          <header className="s3-head">
            <span className="s3-head__t">告警</span>
            <span className="s3-head__m">{alarms.length} 条未处理</span>
          </header>
          <ul className="s3-alist">
            {alarms.map((a, i) => (
              <li key={`${a.c}-${i}`}>
                <span className="s3-alist__t">{a.t}</span>
                <span className="s3-alist__c">{a.c}</span>
                <span className="s3-alist__m">{a.m}</span>
                <span className={`s3-flag s3-flag--${a.k}`}>{a.l}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="s3-panel s3-gantt">
          <header className="s3-head">
            <span className="s3-head__t">检修排程</span>
            <span className="s3-head__m">08:00 – 20:00</span>
          </header>
          <div className="s3-gantt__body">
            {gantt.map((l) => (
              <div className="s3-lane" key={l.lane}>
                <span className="s3-lane__k">{l.lane}</span>
                <div className="s3-lane__track">
                  {l.bars.map((b) => (
                    <span
                      key={b.t}
                      className={`s3-bar${b.q ? ` s3-bar--${b.q}` : ''}`}
                      style={{ left: `${b.x * 100}%`, width: `${b.w * 100}%`, transition: 'width 760ms var(--ease-out)' }}
                      title={b.t}
                    >
                      {b.t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            <div className="s3-now" style={{ left: `calc(36px + ${nowX * 100}% * (100% - 36px) / 100%)` }} />
            <div className="s3-gantt__axis">
              {['08', '11', '14', '17', '20'].map((h) => <span key={h}>{h}:00</span>)}
            </div>
          </div>
          <div className="s3-gantt__stats">
            <span>本周工单<b>6</b></span>
            <span>已完成<b>{live ? 4 + (Math.floor(tick / 8) % 2) : 4}</b></span>
            <span>预计停机<b>{(live ? 3.2 + (noise(tick, 81) - 0.5) * 0.4 : 3.2).toFixed(1)} h</b></span>
          </div>
          <div className="s3-gantt__note">
            <i /> 乙班 13:00 停机检修与计划排产冲突
          </div>
        </section>

        <section className="s3-panel s3-control">
          <header className="s3-head">
            <span className="s3-head__t">阈值与采样</span>
            <span className="s3-head__m">下发生效：下一采集周期</span>
          </header>
          <div className="s3-sliders">
            {sliders.map((s) => (
              <label className="s3-slider" key={s.l}>
                <span className="s3-slider__l">{s.l}</span>
                <span className="s3-slider__track">
                  <i style={{ width: `${((s.v - s.min) / (s.max - s.min)) * 100}%`, transition: 'width 760ms var(--ease-out)' }} />
                </span>
                <span className="s3-slider__v">{s.u === 's' ? Math.round(s.v) : s.v.toFixed(1)}{s.u}</span>
              </label>
            ))}
          </div>
          <div className="s3-control__foot">
            <button className="s3-btn">下发到 6 台设备</button>
            <span className="s3-control__hint">上次修改：张工 · 今天 09:14</span>
          </div>
        </section>

        <section className="s3-panel s3-shift">
          <header className="s3-head">
            <span className="s3-head__t">班次统计</span>
            <span className="s3-head__m">今日</span>
          </header>
          <table className="s3-table">
            <thead>
              <tr><th>班次</th><th>OEE</th><th>停机</th></tr>
            </thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.n}>
                  <td>{s.n}</td>
                  <td>{s.oee.toFixed(1)}%</td>
                  <td className={s.stop > 50 ? 's3-up' : undefined}>{s.stop} min</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}