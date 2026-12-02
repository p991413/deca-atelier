/**
 * Shared geometry + data for the two anime.js demos.
 * The page (timeline builder + ruler) and the two presentational
 * components read from here so numbers never drift apart.
 */

/* ── A · 结算成功 ─────────────────────────────────────────── */

export const VIEW = 300;
export const C = VIEW / 2;

/** three concentric rings, drawn one after another */
export const RING_R = [140, 120, 104] as const;

/** the main progress ring (reused as the seal after the count) */
export const ARC_R = 92;

/** faint dial ticks */
export const TICK_R = 145;
export const TICK_COUNT = 72;

export const circum = (r: number) => Number((2 * Math.PI * r).toFixed(3));

const CHECK_PTS: [number, number][] = [
  [120, 151],
  [141, 173],
  [184, 123],
];

export const CHECK_D = CHECK_PTS.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

export const CHECK_LEN = Number(
  CHECK_PTS.reduce((sum, p, i) => {
    if (!i) return 0;
    const [x0, y0] = CHECK_PTS[i - 1];
    return sum + Math.hypot(p[0] - x0, p[1] - y0);
  }, 0).toFixed(3),
);

/* ── B · 报表生长 ─────────────────────────────────────────── */

export type Bar = { k: string; v: number };

export const BARS: Bar[] = [
  { k: '3月', v: 3240 },
  { k: '4月', v: 4180 },
  { k: '5月', v: 3860 },
  { k: '6月', v: 5420 },
  { k: '7月', v: 4760 },
  { k: '8月', v: 6180 },
  { k: '9月', v: 5640 },
  { k: '10月', v: 8180 },
];

/** axis ceiling — keeps ~10% headroom above the peak */
export const V_MAX = 9000;

export const PEAK = BARS.reduce((a, b) => (b.v > a.v ? b : a), BARS[0]);
export const PEAK_INDEX = BARS.indexOf(PEAK);

/** slot width in % of the plot field */
export const SLOT = 100 / BARS.length;

/** value → y% from the top of the plot field */
export const valToY = (v: number) => 100 - (v / V_MAX) * 100;

export const fmtNum = (n: number) => n.toLocaleString('en-US');

/** the polyline through every bar top, in the 0–100 × 0–100 viewBox */
export const LINE_PTS = BARS.map((b, i) => [SLOT * (i + 0.5), valToY(b.v)] as const);

export const LINE_D = LINE_PTS.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join(' ');

export const AREA_D = `${LINE_D} L${(SLOT * (BARS.length - 0.5)).toFixed(3)} 100 L${(SLOT * 0.5).toFixed(3)} 100 Z`;