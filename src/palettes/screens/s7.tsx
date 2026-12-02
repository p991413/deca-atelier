import type { Palette } from '../data';
import '../../styles/screen7.css';
import { useLive, noise } from '../live';

const ROUTES = [
  { id: 'r1', d: 'M60,300 C160,250 210,150 330,132 C430,118 500,150 560,120', label: 'NE-07' },
  { id: 'r2', d: 'M60,300 C140,300 200,320 300,300 C420,276 500,230 620,236', label: 'AP-12', late: true },
  { id: 'r3', d: 'M60,300 C150,340 260,352 360,330 C470,306 560,300 660,318', label: 'SE-03' },
];

const PORTS = [
  { x: 62, y: 300, n: 'SHA', cn: '上海' },
  { x: 300, y: 300, n: 'NGB', cn: '宁波' },
  { x: 560, y: 122, n: 'RTM', cn: '鹿特丹' },
  { x: 620, y: 236, n: 'SIN', cn: '新加坡' },
  { x: 360, y: 330, n: 'LAX', cn: '洛杉矶' },
];

const THROUGHPUT = [
  { n: '上海', base: 86240, p: 0.92 },
  { n: '宁波', base: 71830, p: 0.78 },
  { n: '新加坡', base: 64120, p: 0.7 },
  { n: '鹿特丹', base: 52470, p: 0.56 },
];

const ETAS = [
  { v: 'EVER GLORY', r: 'NE-07', plan: '12-03 06:00', base: -1.7, k: 'ok' },
  { v: 'MERIDIAN 8', r: 'AP-12', plan: '12-03 18:00', base: 8.5, k: 'bad' },
  { v: 'PACIFIC DAWN', r: 'SE-03', plan: '12-04 09:00', base: 1.2, k: 'warn' },
  { v: 'HAN JIN 3', r: 'NE-07', plan: '12-04 22:00', base: -0.3, k: 'ok' },
];

const COLD = [
  { id: 'CRLU-8821', base: -12.4 },
  { id: 'TEMU-4409', base: -14.8 },
  { id: 'OOLU-2210', base: -18.2 },
  { id: 'MSCU-7734', base: -17.6 },
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function addHours(plan: string, hours: number) {
  const [date, time] = plan.split(' ');
  const [mm0, dd0] = date.split('-').map(Number);
  const [hh, mi] = time.split(':').map(Number);
  let total = hh * 60 + mi + Math.round(hours * 60);
  const dayShift = Math.floor(total / 1440);
  total -= dayShift * 1440;
  return `${String(mm0).padStart(2, '0')}-${String(dd0 + dayShift).padStart(2, '0')} ${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function devLabel(h: number) {
  const sign = h < 0 ? '−' : '+';
  const abs = Math.abs(h);
  const hh = Math.floor(abs);
  const mm = Math.round((abs - hh) * 60);
  return `${sign}${hh}h${String(mm).padStart(2, '0')}`;
}

export function Screen7(_: { p: Palette }) {
  const { live, tick } = useLive();

  const vessels = live ? 35 + Math.round(noise(tick, 3) * 5) : 37;
  const boxesLate = live ? 2 + Math.round(noise(tick, 5) * 3) : 3;
  const boxesMove = live ? 4 + Math.round(noise(tick, 7) * 4) : 6;

  const throughput = THROUGHPUT.map((t, i) => {
    if (!live) return { ...t, v: t.base.toLocaleString('en-US'), val: t.base };
    const val = Math.round(t.base * (1 + (noise(tick + i, 11) - 0.5) * 0.05));
    return { ...t, val, v: val.toLocaleString('en-US'), p: clamp(t.p + (noise(tick + i, 13) - 0.5) * 0.07, 0.3, 0.99) };
  });

  const boxes = Array.from({ length: 48 }, (_, i) => {
    const base = i % 17 === 3 ? 'late' : i % 7 === 0 ? 'move' : 'idle';
    if (!live) return base;
    const n = noise(tick * 3 + i * 7, 17);
    if (n > 0.93) return 'late';
    if (n > 0.85) return 'move';
    return base === 'late' ? 'late' : 'idle';
  });

  const etas = ETAS.map((e, i) => {
    if (!live) {
      return { ...e, dev: devLabel(e.base), eta: addHours(e.plan, e.base), kind: e.k };
    }
    const dev = e.base + (noise(tick + i * 3, 23) - 0.5) * 2.6;
    const kind = Math.abs(dev) < 2 ? 'ok' : dev > 5 ? 'bad' : 'warn';
    return { ...e, dev: devLabel(dev), eta: addHours(e.plan, dev), kind };
  });

  const cold = COLD.map((c, i) => {
    if (!live) return { ...c, v: c.base.toFixed(1), kind: c.base > -15 ? 'bad' : 'ok' };
    const v = c.base + (noise(tick + i * 5, 31) - 0.42) * 3.2;
    return { ...c, v: v.toFixed(1), kind: v > -15 ? 'bad' : 'ok' };
  });

  const coldAlerts = cold.filter((c) => c.kind === 'bad');
  const stamp = live
    ? `${String(14 + Math.floor(tick / 9)).padStart(2, '0')}:${String((20 + tick * 2) % 60).padStart(2, '0')}`
    : '14:12';

  return (
    <div className="s7">
      <div className="s7-alert" data-alarm={coldAlerts.length > 0}>
        <span className="s7-alert__tag">{coldAlerts.length ? '橙色预警' : '注意'}</span>
        <span>
          {coldAlerts.length
            ? `${coldAlerts.length} 个冷链柜温控越界 · 柜号 ${coldAlerts.map((c) => c.id).join(' / ')}`
            : '冷链温控全部在区间内，持续监控中'}
        </span>
        <span className="s7-alert__r">已通知 3 位值班 · {stamp}</span>
      </div>

      <div className="s7-grid">
        <section className="s7-map">
          <header className="s7-head">
            <span className="s7-head__t">航线在途 · 9 条</span>
            <span className="s7-head__m">UTC+8 {stamp} · {vessels} 艘</span>
          </header>
          <svg viewBox="0 0 720 380" className="s7-map__svg">
            <defs>
              <linearGradient id="s7sea" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--p-surface2)" stopOpacity="0.9" />
                <stop offset="100%" stopColor="var(--p-base)" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width="720" height="380" fill="url(#s7sea)" rx="2" />
            {Array.from({ length: 13 }, (_, i) => (
              <line key={`h${i}`} x1="0" y1={i * 30} x2="720" y2={i * 30} stroke="var(--p-support)" strokeWidth="0.4" strokeOpacity="0.32" />
            ))}
            {Array.from({ length: 25 }, (_, i) => (
              <line key={`v${i}`} x1={i * 30} y1="0" x2={i * 30} y2="380" stroke="var(--p-support)" strokeWidth="0.4" strokeOpacity="0.32" />
            ))}
            {ROUTES.map((r) => (
              <g key={r.id}>
                <path d={r.d} fill="none" stroke={r.late ? 'var(--p-accent)' : 'var(--p-support)'} strokeWidth={r.late ? 1.4 : 1} strokeDasharray={r.late ? '6 5' : undefined} opacity={r.late ? 0.9 : 0.8} />
                <circle r="2.6" fill={r.late ? 'var(--p-accent)' : 'var(--p-text)'}>
                  <animateMotion dur={`${r.id === 'r1' ? 18 : r.id === 'r2' ? 24 : 21}s`} repeatCount="indefinite" path={r.d} />
                </circle>
              </g>
            ))}
            {PORTS.map((p) => (
              <g key={p.n}>
                <circle cx={p.x} cy={p.y} r="9" fill="var(--p-accent)" opacity="0.08" />
                <circle cx={p.x} cy={p.y} r="2.8" fill="var(--p-base)" stroke="var(--p-text)" strokeWidth="1.1" />
                <text x={p.x + 9} y={p.y - 5} fill="var(--p-text)" fontSize="8.5" fontFamily="var(--font-mono)" letterSpacing="0.06em">{p.n}</text>
                <text x={p.x + 9} y={p.y + 6} fill="var(--p-text3)" fontSize="8">{p.cn}</text>
              </g>
            ))}
            <g opacity="0.5">
              <text x="18" y="22" fill="var(--p-text3)" fontSize="8" fontFamily="var(--font-mono)">40°N</text>
              <text x="690" y="366" fill="var(--p-text3)" fontSize="8" fontFamily="var(--font-mono)">0°</text>
            </g>
          </svg>
          <div className="s7-map__legend">
            <span><i className="s7-l s7-l--ok" />准点</span>
            <span><i className="s7-l s7-l--late" />误期</span>
            <span className="s7-map__hint">实心点＝在途船舶 · 虚线＝当前预计航线</span>
          </div>
        </section>

        <aside className="s7-rail">
          <section className="s7-card">
            <header className="s7-head">
              <span className="s7-head__t">港口吞吐</span>
              <span className="s7-head__m">TEU / 日</span>
            </header>
            <ul className="s7-bars">
              {throughput.map((t) => (
                <li key={t.n}>
                  <span>{t.n}</span>
                  <span className="s7-bars__track"><i style={{ width: `${t.p * 100}%`, transition: 'width 760ms var(--ease-out)' }} /></span>
                  <b>{t.v}</b>
                </li>
              ))}
            </ul>
          </section>

          <section className="s7-card">
            <header className="s7-head">
              <span className="s7-head__t">箱区堆场</span>
              <span className="s7-head__m">A 区 / 48 位</span>
            </header>
            <div className="s7-stack">
              {boxes.map((k, i) => (
                <i key={i} className={`s7-box s7-box--${k}`} style={{ transition: 'background-color 700ms var(--ease-out)' }} />
              ))}
            </div>
            <div className="s7-stack__foot">
              <span><i className="s7-dot s7-dot--late" />误期 {boxesLate}</span>
              <span><i className="s7-dot s7-dot--move" />在途 {boxesMove}</span>
              <span><i className="s7-dot s7-dot--idle" />待装 {48 - boxesLate - boxesMove}</span>
            </div>
          </section>

          <section className="s7-card">
            <header className="s7-head">
              <span className="s7-head__t">冷链温控</span>
              <span className="s7-head__m">48 柜回传</span>
            </header>
            <ul className="s7-cold">
              {cold.map((c) => (
                <li key={c.id}>
                  <span className="s7-mono">{c.id}</span>
                  <span className="s7-cold__v">{c.v}<small>°C</small></span>
                  <span className={`s7-cold__s s7-cold__s--${c.kind}`}>{c.kind === 'bad' ? '越界' : '正常'}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <section className="s7-table">
        <header className="s7-head">
          <span className="s7-head__t">预计到港</span>
          <span className="s7-head__m">4 / {vessels} 艘</span>
        </header>
        <div className="s7-trow s7-trow--head">
          <span>船名</span><span>航线</span><span>计划</span><span>预计</span><span>偏差</span>
        </div>
        {etas.map((e) => (
          <div className="s7-trow" key={e.v}>
            <span className="s7-vessel">{e.v}</span>
            <span className="s7-mono">{e.r}</span>
            <span className="s7-mono">{e.plan}</span>
            <span className="s7-mono">{e.eta}</span>
            <span className={`s7-dev s7-dev--${e.kind}`}>{e.dev}</span>
          </div>
        ))}
      </section>
    </div>
  );
}