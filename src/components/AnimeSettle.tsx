import { ARC_R, CHECK_D, CHECK_LEN, C, circum, RING_R, TICK_COUNT, TICK_R, VIEW } from './animeSpec';

const tickPeriod = (2 * Math.PI * TICK_R) / TICK_COUNT;
const tickDash = `${(tickPeriod * 0.1).toFixed(2)} ${(tickPeriod * 0.9).toFixed(2)}`;

/**
 * A · 结算成功 — progress ring → count-up → check → receipt.
 * Pure markup: every moving part is addressed by `data-an` and driven
 * by the single timeline built in AnimePage.
 */
export function AnimeSettle() {
  return (
    <article className="ax-pane ax-pane--a">
      <header className="ax-pane__head">
        <div className="ax-pane__t">
          结算成功<em>SETTLE</em>
        </div>
        <p className="ax-pane__d">一次支付回执的完成</p>
      </header>

      <div className="ax-a-body">
        <div className="ax-a-ringwrap">
          <svg className="ax-a-svg" viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="结算进度环">
            <defs>
              <radialGradient id="axGlow">
                <stop offset="0%" stopColor="#ffb86b" stopOpacity="0.55" />
                <stop offset="46%" stopColor="#ffb86b" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#ffb86b" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g className="ax-a-glow" data-an="glow">
              <circle cx={C} cy={C} r={C} fill="url(#axGlow)" />
            </g>

            <g className="ax-a-ticks">
              <circle cx={C} cy={C} r={TICK_R} strokeDasharray={tickDash} />
            </g>

            <g data-an="ringGroup">
              {RING_R.map((r) => (
                <circle
                  key={r}
                  data-an="ring"
                  className="ax-a-ring"
                  cx={C}
                  cy={C}
                  r={r}
                  transform={`rotate(-90 ${C} ${C})`}
                  strokeDasharray={circum(r)}
                  strokeDashoffset={circum(r)}
                />
              ))}
            </g>

            <g data-an="arcWrap" className="ax-a-arcwrap">
              <circle
                data-an="arc"
                className="ax-a-arc"
                cx={C}
                cy={C}
                r={ARC_R}
                transform={`rotate(-90 ${C} ${C})`}
                strokeDasharray={circum(ARC_R)}
                strokeDashoffset={circum(ARC_R)}
              />
            </g>

            <circle data-an="disc" className="ax-a-disc" cx={C} cy={C} r={ARC_R - 3} />

            <path
              data-an="check"
              className="ax-a-check"
              d={CHECK_D}
              strokeDasharray={CHECK_LEN}
              strokeDashoffset={CHECK_LEN}
            />
          </svg>

          <div className="ax-a-core" data-an="numwrap">
            <span className="ax-a-num" data-an="num">
              0
            </span>
            <span className="ax-a-pct">%</span>
          </div>
        </div>

        <div className="ax-a-receipt" data-an="receipt">
          <div className="ax-a-amt">
            已到账 <b>¥12,860.00</b>
          </div>
          <div className="ax-a-sub">耗时 1.42s · 通道 银联</div>
        </div>
      </div>

      <footer className="ax-a-steps">
        {['提交', '划转', '到账'].map((s, i) => (
          <span className="ax-a-step" data-an="step" key={s}>
            <i data-accent={i === 2 ? 'on' : undefined} />
            {s}
          </span>
        ))}
      </footer>
    </article>
  );
}