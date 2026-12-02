import {
  ARCS,
  C,
  circumference,
  R_CORE,
  R_SAT,
  R_SQ,
  R_TICK_OUT,
  SAT_COUNT,
  SQ_COUNT,
  tickLen,
  VIEW,
  WAVE_D,
} from './animeSpec';

const angles = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => (360 / n) * i + offset);

/**
 * 曼陀罗本体。纯标记：每个会动的部件挂一个 `data-an`，
 * 由 AnimePage 里的那一条 timeline 统一驱动。
 */
export function AnimeMandala({ ticks }: { ticks: number }) {
  return (
    <svg className="ax-svg" viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="动态曼陀罗">
      <defs>
        <clipPath id="axWaveClip">
          <circle cx={C} cy={C} r={R_TICK_OUT - 4} />
        </clipPath>
      </defs>

      <g className="ax-world" data-an="world">
        {/* ① 装配：刻度环的基线 + 刻度 */}
        <circle
          className="ax-rail"
          data-an="rail"
          cx={C}
          cy={C}
          r={R_TICK_OUT}
          transform={`rotate(-90 ${C} ${C})`}
          strokeDasharray={circumference(R_TICK_OUT).toFixed(2)}
          strokeDashoffset={circumference(R_TICK_OUT).toFixed(2)}
        />
        <g className="ax-tickring" data-an="tickring">
          {angles(ticks).map((a, i) => (
            <g key={`t${i}`} transform={`rotate(${a} ${C} ${C})`}>
              <g className="ax-tick" data-an="tick">
                <line
                  className={`ax-tk${i % 6 === 0 ? ' ax-tk--major' : ''}`}
                  data-an="tickline"
                  x1={C}
                  y1={C - R_TICK_OUT}
                  x2={C}
                  y2={C - R_TICK_OUT + tickLen(i)}
                />
              </g>
            </g>
          ))}
        </g>

        {/* ② 绽放：三组同心弧 */}
        {ARCS.map((a, i) => {
          const circ = circumference(a.r);
          const draw = circ * a.sweep;
          return (
            <g key={`r${i}`} className="ax-rot" data-an="rot">
              <g className="ax-rip" data-an="rip">
                <circle
                  className={`ax-arc ${a.cls}`}
                  data-an="arc"
                  data-sweep={a.sweep}
                  cx={C}
                  cy={C}
                  r={a.r}
                  transform={`rotate(${a.start} ${C} ${C})`}
                  strokeDasharray={`${draw.toFixed(2)} ${circ.toFixed(2)}`}
                  strokeDashoffset={draw.toFixed(2)}
                />
              </g>
            </g>
          );
        })}

        {/* ③ 24 个方块 */}
        <g className="ax-sqring" data-an="sqring">
          {angles(SQ_COUNT).map((a, i) => (
            <g key={`s${i}`} transform={`rotate(${a} ${C} ${C})`}>
              <rect className="ax-sq" data-an="sq" x={C - 3} y={C - R_SQ - 3} width="6" height="6" />
            </g>
          ))}
        </g>

        {/* ④ 12 个卫星点 */}
        <g className="ax-sats" data-an="sats">
          {angles(SAT_COUNT, 15).map((a, i) => (
            <g key={`p${i}`} transform={`rotate(${a} ${C} ${C})`}>
              <circle className="ax-sat" data-an="sat" cx={C} cy={C - R_SAT} r="2.6" />
            </g>
          ))}
        </g>

        {/* 中心：细圆 + 十字准星 */}
        <g className="ax-core" data-an="core">
          <circle className="ax-core__c" cx={C} cy={C} r={R_CORE} />
          <line className="ax-core__x" x1={C - 78} y1={C} x2={C + 78} y2={C} />
          <line className="ax-core__x" x1={C} y1={C - 78} x2={C} y2={C + 78} />
        </g>

        {/* 涟漪：两道从中心扩出去的环 + 一条横穿罗盘的正弦波 */}
        <circle className="ax-pulse" data-an="pulse" cx={C} cy={C} r={ARCS[0].r} />
        <circle className="ax-pulse" data-an="pulse" cx={C} cy={C} r={ARCS[0].r} />
        <path className="ax-wave" data-an="wave" d={WAVE_D} clipPath="url(#axWaveClip)" />
      </g>

      {/* 收束后留下的那一点（不在 world 里，所以不会被一起缩掉） */}
      <circle className="ax-seedring" data-an="seedring" cx={C} cy={C} r="13" />
      <circle className="ax-seed" data-an="seed" cx={C} cy={C} r="4.4" />
    </svg>
  );
}