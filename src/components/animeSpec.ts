/**
 * 曼陀罗展品 · 几何与编舞数据
 * 页面（时间轴 / 标尺 / 段落表）和 SVG 组件读同一份数字，避免两边漂移。
 */

export const VIEW = 600;
export const C = 300;

/* ── 半径 ──────────────────────────────────────────────── */

/** 刻度环外缘：所有刻度从这条圆往里长 */
export const R_TICK_OUT = 261;
/** 24 个方块所在的圆 */
export const R_SQ = 272;
/** 12 个卫星点轨道 */
export const R_SAT = 160;
/** 中心的细圆 */
export const R_CORE = 46;

/* ── 三组同心弧 ────────────────────────────────────────── */

export type ArcSpec = { r: number; sweep: number; start: number; cls: string };

/** sweep 是弧占整圆的比例；start 是弧起点的静态角度 */
export const ARCS: ArcSpec[] = [
  { r: 236, sweep: 0.838, start: -90, cls: 'ax-arc--a' },
  { r: 184, sweep: 0.666, start: 205, cls: 'ax-arc--b' },
  { r: 130, sweep: 0.5, start: 40, cls: 'ax-arc--c' },
];

export const SQ_COUNT = 24;
export const SAT_COUNT = 12;

export const circumference = (r: number) => 2 * Math.PI * r;

/* ── 刻度 ──────────────────────────────────────────────── */

/** 每 6 根一根长刻度，每 3 根一根中刻度——像一块真实的表盘 */
export const tickLen = (i: number) => (i % 6 === 0 ? 21 : i % 3 === 0 ? 16 : 11.5);

/** 确定性伪随机：同一次重建里每根刻度的入场姿态是稳定的 */
export const rnd = (i: number, salt = 0) => {
  const x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/* ── 正弦波 ────────────────────────────────────────────── */

const WAVE_AMP = 14;
const WAVE_PERIOD = 132;

export const WAVE_D = (() => {
  const steps = 132;
  const x0 = 26;
  const x1 = 574;
  let d = '';
  for (let i = 0; i <= steps; i += 1) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const y = C + Math.sin((((x - C) / WAVE_PERIOD) * Math.PI * 2)) * WAVE_AMP;
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
})();

/* ── 段落 ──────────────────────────────────────────────── */

export type Seg = { k: string; latin: string; s: number; e: number };

/** 一次呼吸 7.2 秒，五段依次衔接 */
export const TOTAL = 7200;

export const SEG: Seg[] = [
  { k: '装配', latin: 'ASSEMBLE', s: 0, e: 2000 },
  { k: '绽放', latin: 'BLOOM', s: 2000, e: 3400 },
  { k: '旋转', latin: 'ROTATE', s: 3400, e: 5200 },
  { k: '涟漪', latin: 'RIPPLE', s: 5200, e: 6500 },
  { k: '收束', latin: 'COLLAPSE', s: 6500, e: TOTAL },
];

export const phaseAt = (t: number) => {
  const i = SEG.findIndex((s) => t < s.e);
  return i < 0 ? SEG.length - 1 : i;
};