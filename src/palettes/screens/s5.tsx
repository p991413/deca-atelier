import { useEffect, useState } from 'react';
import type { Palette } from '../data';
import { useLive, useCounter, noise, wobble } from '../live';
import '../../styles/screen5.css';

/* ── 排班数据 ─────────────────────────────────────────────── */

type Crew = { name: string; role: string; win: [number, number]; shift: number };

const CREW: Crew[] = [
  { name: '岳岚', role: '值长', win: [6, 19], shift: 0.5 },
  { name: '沈砚', role: '调度', win: [7, 20], shift: 0.2 },
  { name: '柏川', role: '调度', win: [11, 23], shift: -0.1 },
  { name: '何舟', role: '检修', win: [8, 17], shift: 0.3 },
  { name: '徐怀安', role: '检修', win: [9, 18], shift: 0 },
  { name: '唐棠', role: '运行', win: [0, 12], shift: 0.4 },
  { name: '罗启明', role: '运行', win: [12, 23], shift: -0.2 },
  { name: '江晚', role: '车队', win: [7, 20], shift: 0.1 },
  { name: '谢云舟', role: '车队', win: [10, 22], shift: -0.3 },
  { name: '郑一诺', role: '备班', win: [9, 21], shift: -0.6 },
];

/** 全天负荷基线：早高峰、午间、晚峰三个波峰 */
const HOUR_BASE = [0, 0, 0, 0, 0, 1, 2, 3, 2, 2, 2, 3, 2, 2, 3, 3, 2, 2, 1, 1, 1, 1, 0, 0];

const HOUR_LABELS = [0, 6, 12, 18];

function hash(a: number, b: number) {
  const n = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

const MATRIX: number[][] = CREW.map((person, r) =>
  HOUR_BASE.map((base, h) => {
    const inWindow = h >= person.win[0] && h <= person.win[1];
    const v = base + (inWindow ? 0.4 : -1.5) + (hash(r + 1, h + 1) * 2.2 - 1.1) + person.shift;
    return Math.max(0, Math.min(4, Math.round(v)));
  }),
);

type Conflict = { time: string; row: number; col: number; who: string; why: string };

/* 前 4 条是静态基线，后 2 条只在实时模式下轮换进来 */
const CONFLICT_POOL: Conflict[] = [
  { time: '09:40', row: 1, col: 9, who: '沈砚', why: '与 3 号机检修窗口重叠' },
  { time: '13:15', row: 7, col: 13, who: '江晚', why: '车辆与司机同时被占用' },
  { time: '16:00', row: 4, col: 16, who: '徐怀安', why: '备班不足，需外部支援' },
  { time: '18:30', row: 6, col: 18, who: '罗启明', why: '夜班交接延迟 12 分' },
  { time: '07:20', row: 3, col: 7, who: '何舟', why: '检修工单与巡检撞档' },
  { time: '20:45', row: 8, col: 20, who: '唐棠', why: '车辆返场超时，需补位' },
];

const BASE_CONFLICTS = CONFLICT_POOL.slice(0, 4);

/** 每 3 拍（约 6.6s）换一版冲突清单，条数在 3–5 之间 */
function liveConflicts(tick: number): Conflict[] {
  const era = Math.floor(tick / 3);
  const count = 3 + Math.floor(noise(era, 41) * 3);
  const start = Math.floor(noise(era * 5 + 1, 43) * CONFLICT_POOL.length);
  const picked: Conflict[] = [];
  for (let i = 0; i < count; i += 1) picked.push(CONFLICT_POOL[(start + i) % CONFLICT_POOL.length]);
  return picked.sort((a, b) => a.time.localeCompare(b.time));
}

/* ── 派单泳道 ─────────────────────────────────────────────── */

type Tone = 'resource' | 'conflict' | 'idle' | 'selected';
type Task = { id: string; label: string; start: number; dur: number; tone: Tone };

const LANES: { name: string; tasks: Task[] }[] = [
  {
    name: '一值',
    tasks: [
      { id: 'S-201', label: '早班交接', start: 400, dur: 100, tone: 'resource' },
      { id: 'S-204', label: '3号机并网校验', start: 540, dur: 150, tone: 'resource' },
      { id: 'S-208', label: '晚峰负荷重排', start: 750, dur: 150, tone: 'selected' },
    ],
  },
  {
    name: '二值',
    tasks: [
      { id: 'S-211', label: 'A线检修配合', start: 420, dur: 150, tone: 'resource' },
      { id: 'S-214', label: '备用机组试启', start: 600, dur: 120, tone: 'resource' },
      { id: 'S-219', label: '晚峰前置', start: 960, dur: 180, tone: 'resource' },
    ],
  },
  {
    name: '检修班',
    tasks: [
      { id: 'M-07', label: '主变例行检修', start: 480, dur: 240, tone: 'idle' },
      { id: 'M-09', label: '冷却泵更换', start: 780, dur: 150, tone: 'idle' },
    ],
  },
  {
    name: '车队',
    tasks: [
      { id: 'V-12', label: '东区巡检', start: 390, dur: 150, tone: 'resource' },
      { id: 'V-15', label: '备件转运', start: 570, dur: 90, tone: 'resource' },
      { id: 'V-12', label: '超时未回场', start: 1020, dur: 120, tone: 'conflict' },
    ],
  },
];

const LANE_FROM = 360;
const LANE_SPAN = 960;
const NOW = 952;

const pct = (minutes: number) => ((minutes - LANE_FROM) / LANE_SPAN) * 100;
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/* ── 资源利用率 ───────────────────────────────────────────── */

const RESOURCES = [
  { name: '机组', value: 82, size: 92, sw: 9, detail: '8 / 10 台并网', seed: 3 },
  { name: '人力', value: 71, size: 76, sw: 8, detail: '34 / 48 人在班', seed: 11 },
  { name: '车辆', value: 41, size: 62, sw: 7, detail: '9 / 22 台在外', seed: 19 },
];

function Ring({ value, size, sw, ms }: { value: number; size: number; sw: number; ms: number }) {
  const v = useCounter(value, ms);
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg className="s5-ring__svg" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        style={{ stroke: 'color-mix(in srgb, var(--p-text) 10%, transparent)' }}
        strokeWidth={sw}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        style={{ stroke: 'var(--p-resource)' }}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeDasharray={`${(c * Math.max(0, Math.min(100, v))) / 100} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x={size / 2}
        y={size / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className="s5-ring__val"
        style={{ fontSize: Math.round(size * 0.2) }}
      >
        {Math.round(v)}
        <tspan className="s5-ring__pct">%</tspan>
      </text>
    </svg>
  );
}

/* ── 屏幕 ─────────────────────────────────────────────────── */

export function Screen5({ p }: { p: Palette }) {
  const { live, tick, reduced } = useLive();
  const [onlyConflict, setOnlyConflict] = useState(false);

  const on = live && tick > 0;
  const ms = reduced ? 1 : 760;
  const conflicts = on ? liveConflicts(tick) : BASE_CONFLICTS;
  const conflictRows = new Set(conflicts.map((c) => c.row));

  /* 每拍挑 13% 的格子，在上一拍的基础上挪一档（其余格子保持不动） */
  const [walk, setWalk] = useState<{ tick: number; levels: number[][] } | null>(null);

  useEffect(() => {
    if (!on) {
      setWalk(null);
      return;
    }
    setWalk((prev) => {
      if (prev && prev.tick >= tick) return prev;
      const next = (prev ? prev.levels : MATRIX).map((row) => row.slice());
      next.forEach((row, r) => {
        row.forEach((level, c) => {
          if (noise(tick * 19 + r, c * 5 + 2) > 0.145) return;
          const base = MATRIX[r][c];
          const dir = level > base ? -1 : level < base ? 1 : noise(tick * 3 + c, r + 7) > 0.5 ? 1 : -1;
          row[c] = Math.max(0, Math.min(4, level + dir));
        });
      });
      return { tick, levels: next };
    });
  }, [on, tick]);

  const grid = on && walk ? walk.levels : MATRIX;

  /** 当前时间每拍右移 3 分钟，到 22:00 停住 */
  const nowMin = on ? Math.min(1320, NOW + tick * 3) : NOW;
  const nowPct = pct(nowMin).toFixed(2);

  /** 时长 ≥150 分钟的块留有余量，每拍挑 1–2 块 ±12 分钟 */
  const taskDur = (i: number, base: number) => {
    if (!on || base < 150) return base;
    if (noise(tick * 13 + i, 17) < 0.8) return base;
    return base + (noise(tick + i * 3, 23) > 0.5 ? 12 : -12);
  };

  return (
    <div className="s5" data-palette={p.id} data-only={onlyConflict} data-live={on} data-count={conflicts.length}>
      {/* 1 · 筛选条 */}
      <div className="s5-toolbar">
        <div className="s5-chips">
          <button className="s5-chip" data-on="true">第 49 周</button>
          <button className="s5-chip">全部机组</button>
          <button
            className="s5-chip s5-chip--toggle"
            aria-pressed={onlyConflict}
            onClick={() => setOnlyConflict((v) => !v)}
          >
            <i className="s5-chip__box" />
            只看冲突
          </button>
        </div>
        <div className="s5-selects">
          <button className="s5-select">
            <span>粒度</span>1 小时
            <svg width="9" height="6" viewBox="0 0 9 6" aria-hidden="true">
              <path d="M1 1l3.5 3.5L8 1" fill="none" style={{ stroke: 'var(--p-text3)' }} strokeWidth="1.2" />
            </svg>
          </button>
          <button className="s5-select">
            <span>班组</span>四个值
            <svg width="9" height="6" viewBox="0 0 9 6" aria-hidden="true">
              <path d="M1 1l3.5 3.5L8 1" fill="none" style={{ stroke: 'var(--p-text3)' }} strokeWidth="1.2" />
            </svg>
          </button>
        </div>
      </div>

      {/* 2 · 排班热力 + 3 · 利用率环 */}
      <div className="s5-mid">
        <section className="s5-card s5-heat">
          <div className="s5-card__head">
            <b className="s5-card__title">排班热力</b>
            <span className="s5-card__meta">第 49 周 · 10 人 × 24 小时</span>
            <div className="s5-card__right">
              <span className="s5-key">
                <i data-l="1" />
                <i data-l="2" />
                <i data-l="3" />
                <i data-l="4" />
                <em>低 → 高</em>
              </span>
              <span className="s5-key">
                <i className="s5-key__conflict" />
                <em>冲突</em>
              </span>
            </div>
          </div>

          <div className="s5-grid">
            <div className="s5-grid__corner">人员 / 时</div>
            <div className="s5-hours">
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h}>{HOUR_LABELS.includes(h) ? `${String(h).padStart(2, '0')}:00` : ''}</span>
              ))}
            </div>

            {CREW.map((person, r) => {
              const dim = onlyConflict && !conflictRows.has(r);
              return (
                <div className="s5-grid__row" key={person.name}>
                  <div className="s5-name" data-dim={dim}>
                    <b>{person.name}</b>
                    <span>{person.role}</span>
                  </div>
                  <div className="s5-cells" data-dim={dim}>
                    {grid[r].map((level, c) => {
                      const hit = conflicts.find((x) => x.row === r && x.col === c);
                      return (
                        <i
                          key={c}
                          className="s5-cell"
                          data-l={level}
                          data-conflict={hit ? 'true' : undefined}
                          title={
                            hit
                              ? `${person.name} · ${String(c).padStart(2, '0')}:00 · 冲突：${hit.why}`
                              : `${person.name} · ${String(c).padStart(2, '0')}:00 · 负荷 ${level}/4`
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="s5-card s5-rings">
          <div className="s5-card__head">
            <b className="s5-card__title">资源利用率</b>
            <span className="s5-live">
              <i />
              实时
            </span>
          </div>

          <div className="s5-rings__body">
            {RESOURCES.map((res) => (
              <div className="s5-ring" key={res.name}>
                <Ring
                  value={on ? wobble(res.value, tick, res.seed, 0.035) : res.value}
                  size={res.size}
                  sw={res.sw}
                  ms={ms}
                />
                <div className="s5-ring__info">
                  <b>{res.name}</b>
                  <span>{res.detail}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="s5-rings__foot">
            <span>可调度余量</span>
            <b>18 人 · 4 台车</b>
          </div>
        </section>
      </div>

      {/* 5 · 派单泳道 + 4 · 冲突列表 */}
      <div className="s5-low">
        <section className="s5-card s5-lanes">
          <div className="s5-card__head">
            <b className="s5-card__title">派单泳道</b>
            <span className="s5-card__meta">06:00 — 22:00</span>
            <div className="s5-card__right">
              <span className="s5-key">
                <i className="s5-key__dot" data-tone="resource" />
                <em>在派</em>
              </span>
              <span className="s5-key">
                <i className="s5-key__dot" data-tone="idle" />
                <em>检修窗口</em>
              </span>
              <span className="s5-key">
                <i className="s5-key__dot" data-tone="conflict" />
                <em>异常</em>
              </span>
            </div>
          </div>

          <div className="s5-lanes__plot">
            <div className="s5-axis">
              <span>06:00</span>
              <span>10:00</span>
              <span>14:00</span>
              <span>18:00</span>
              <span>22:00</span>
            </div>

            {LANES.map((lane, li) => (
              <div className="s5-lane" key={lane.name}>
                <span className="s5-lane__name">{lane.name}</span>
                <div className="s5-track">
                  {lane.tasks.map((task, i) => {
                    const dur = taskDur(li * 5 + i, task.dur);
                    return (
                      <div
                        className="s5-task"
                        key={`${task.id}-${i}`}
                        data-tone={task.tone}
                        style={{ left: `${pct(task.start)}%`, width: `${(dur / LANE_SPAN) * 100}%` }}
                        title={`${task.id} ${task.label} · ${clock(task.start)} 起，${dur} 分钟`}
                      >
                        {task.dur >= 150 && <span className="s5-task__id">{task.id}</span>}
                        <span className="s5-task__label">{task.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="s5-now" style={{ left: `calc(var(--lane-w) + var(--lane-gap) + (100% - var(--lane-w) - var(--lane-gap)) * ${nowPct} / 100)` }}>
              <span>{clock(nowMin)}</span>
            </div>
          </div>

          {/* 窄屏：泳道压缩成按人读的时段清单 */}
          <ul className="s5-lanes__list">
            {LANES.map((lane) => (
              <li key={lane.name}>
                <b>{lane.name}</b>
                <span className="s5-lanes__tasks">
                  {lane.tasks.map((task, i) => (
                    <span className="s5-lanes__task" data-tone={task.tone} key={`${task.id}-${i}`}>
                      <em>{clock(task.start)}</em>
                      {task.label}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="s5-card s5-conflicts">
          <div className="s5-card__head">
            <b className="s5-card__title">冲突待改派</b>
            <span className="s5-count">{conflicts.length}</span>
            <span className="s5-card__meta">按时间排序</span>
          </div>

          <ul className="s5-conflict-list">
            {conflicts.map((c) => (
              <li className="s5-conflict" key={c.time}>
                <span className="s5-conflict__time">{c.time}</span>
                <div className="s5-conflict__body">
                  <b>{c.who}</b>
                  <span>{c.why}</span>
                </div>
                <button className="s5-reassign">改派</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}