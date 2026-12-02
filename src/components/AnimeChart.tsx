import { AREA_D, BARS, fmtNum, LINE_D, PEAK, PEAK_INDEX, SLOT, valToY, V_MAX } from './animeSpec';

const Y_TICKS = [V_MAX, 6000, 3000, 0];

const yPct = (v: number) => `${valToY(v).toFixed(3)}%`;

/**
 * B · 报表生长 — bars → values → line → dots → axis → peak → breathe.
 * The plot is plain HTML with percentage geometry, so one markup works at
 * every width; the polyline rides a stretched 0–100 viewBox on top.
 */
export function AnimeChart() {
  return (
    <article className="ax-pane ax-pane--b">
      <header className="ax-pane__head">
        <div className="ax-pane__t">
          报表生长<em>CHART</em>
        </div>
        <p className="ax-pane__d">一张周报表的出场</p>
      </header>

      <div className="ax-b-body">
        <div className="ax-b-plot">
          <div className="ax-b-yaxis">
            {Y_TICKS.map((v) => (
              <span key={v} data-an="axis" style={{ top: yPct(v) }}>
                {v ? fmtNum(v) : '0'}
              </span>
            ))}
          </div>

          <div className="ax-b-field">
            <div className="ax-b-grid">
              {[0, 1, 2].map((i) => (
                <i key={i} data-an="axis" style={{ top: `${i * 33.3333}%` }} />
              ))}
            </div>

            <div className="ax-b-bars" data-an="bars">
              {BARS.map((b) => (
                <span className="ax-b-cell" key={b.k}>
                  <i className="ax-b-bar" data-an="bar" style={{ height: `${((b.v / V_MAX) * 100).toFixed(3)}%` }} />
                </span>
              ))}
            </div>

            <svg className="ax-b-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <defs>
                <linearGradient id="axChartFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffb86b" stopOpacity="0.15" />
                  <stop offset="82%" stopColor="#ffb86b" stopOpacity="0" />
                </linearGradient>
                <clipPath id="axChartClip" clipPathUnits="userSpaceOnUse">
                  <rect data-an="reveal" x="0" y="0" width="0" height="100" />
                </clipPath>
              </defs>
              <g clipPath="url(#axChartClip)">
                <path d={AREA_D} fill="url(#axChartFill)" />
                <path
                  d={LINE_D}
                  fill="none"
                  stroke="rgba(255,255,255,.6)"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            </svg>

            {BARS.map((b, i) => (
              <i
                key={`d${b.k}`}
                className={`ax-b-dot${i === PEAK_INDEX ? ' ax-b-dot--peak' : ''}`}
                data-an="dot"
                style={{ left: `${(SLOT * (i + 0.5)).toFixed(3)}%`, top: `${valToY(b.v).toFixed(3)}%` }}
              />
            ))}

            <span
              className="ax-b-ping"
              data-an="ping"
              style={{ left: `${(SLOT * (PEAK_INDEX + 0.5)).toFixed(3)}%`, top: `${valToY(PEAK.v).toFixed(3)}%` }}
            />

            <div className="ax-b-vals">
              {BARS.map((b, i) => (
                <span
                  key={`v${b.k}`}
                  className="ax-b-val"
                  data-an="barval"
                  style={{ left: `${(SLOT * (i + 0.5)).toFixed(3)}%`, bottom: `calc(${((b.v / V_MAX) * 100).toFixed(3)}% + 7px)` }}
                >
                  {fmtNum(b.v)}
                </span>
              ))}
            </div>

            <div className="ax-b-peak" style={{ top: yPct(PEAK.v) }}>
              <span data-an="peak">峰值 {fmtNum(PEAK.v)}</span>
            </div>
          </div>

          <div className="ax-b-xaxis">
            {BARS.map((b) => (
              <span key={b.k} data-an="axis">
                {b.k}
              </span>
            ))}
          </div>
        </div>
      </div>

      <footer className="ax-b-foot">最近 8 周 · 单位 元</footer>
    </article>
  );
}