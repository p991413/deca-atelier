import { useMemo } from 'react';
import type { Palette } from '../data';
import { fmt, noise, useCounter, useLerpSeries, useLive, wobble } from '../live';
import '../../styles/screen9.css';

/* ────────────────────────────────────────────────
   9 · 碳黑 + 石墨灰 + 酸黄绿 — 暗黑电商 BI 看板
   静态稿 = tick 0；打开「实时数据」后每 2.2s 推一帧。
   ──────────────────────────────────────────────── */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* — 30 点 GMV 迷你序列 — */

function makeSpark(seedInit: number, n: number): number[] {
  let seed = seedInit;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const trend = 118 + i * 1.9;
    const wave = Math.sin(i / 3.4) * 6 + Math.sin(i / 1.7) * 3.2;
    out.push(Math.round((trend + wave + (rnd() - 0.5) * 9) * 10) / 10);
  }
  return out;
}

const SPARK = makeSpark(20261212, 30);
const SPARK_VB = { w: 300, h: 72 };
const SPARK_PAD = 5;
const S_MIN = Math.min(...SPARK);
const S_MAX = Math.max(...SPARK);

/** 每推一帧左移一格，末尾追加一个新点（跑赢趋势，撞顶后贴顶） */
function sparkAt(k: number): number[] {
  if (k <= 0) return SPARK;
  const n = Math.min(k, 400);
  let s = SPARK.slice();
  for (let i = 1; i <= n; i += 1) {
    const last = s[s.length - 1];
    const next = clamp(last + (noise(i, 31) - 0.34) * 13 + 0.9, S_MIN, S_MAX);
    s = [...s.slice(1), Math.round(next * 10) / 10];
  }
  return s;
}

const sparkX = (i: number, n: number) => SPARK_PAD + (i / (n - 1)) * (SPARK_VB.w - SPARK_PAD * 2);
const sparkY = (v: number) =>
  SPARK_VB.h - SPARK_PAD - ((v - S_MIN) / (S_MAX - S_MIN)) * (SPARK_VB.h - SPARK_PAD * 2 - 6);

const sparkLine = (a: number[]) =>
  a.map((v, i) => `${sparkX(i, a.length).toFixed(1)},${sparkY(v).toFixed(1)}`).join(' ');

const sparkArea = (a: number[]) =>
  `M ${sparkX(0, a.length).toFixed(1)} ${SPARK_VB.h} L ${a
    .map((v, i) => `${sparkX(i, a.length).toFixed(1)} ${sparkY(v).toFixed(1)}`)
    .join(' L ')} L ${sparkX(a.length - 1, a.length).toFixed(1)} ${SPARK_VB.h} Z`;

/* — 实时订单 — */

type Order = { id: string; t: string; city: string; item: string; amount: string };

const T_ORD = 21 * 3600 + 4 * 60 + 38; // 21:04:38

function clock(total: number): string {
  const s = ((Math.round(total) % 86400) + 86400) % 86400;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

const ORDERS: Order[] = [
  { id: 'o0', t: '21:04:38', city: '杭州', item: '雾灰羊绒混纺大衣', amount: '1,299' },
  { id: 'o1', t: '21:04:31', city: '成都', item: '真丝衬衫 · 象牙白', amount: '899' },
  { id: 'o2', t: '21:04:26', city: '深圳', item: '降噪耳机 Air Lite', amount: '1,099' },
  { id: 'o3', t: '21:04:19', city: '南京', item: '复古跑鞋 · 米白', amount: '649' },
  { id: 'o4', t: '21:04:12', city: '武汉', item: '智能保温杯 500ml', amount: '169' },
  { id: 'o5', t: '21:04:05', city: '西安', item: '羊毛围巾 · 石墨黑', amount: '259' },
  { id: 'o6', t: '21:03:58', city: '苏州', item: '折叠伞 · 碳素黑', amount: '149' },
  { id: 'o7', t: '21:03:51', city: '长沙', item: '羽绒马甲 · 云灰', amount: '759' },
  { id: 'o8', t: '21:03:44', city: '青岛', item: '香氛蜡烛 · 雪松', amount: '229' },
  { id: 'o9', t: '21:03:37', city: '厦门', item: '轻量单肩包', amount: '699' },
  { id: 'o10', t: '21:03:29', city: '重庆', item: '无线充电底座', amount: '199' },
  { id: 'o11', t: '21:03:22', city: '天津', item: '羊毛袜 · 三双装', amount: '89' },
];

const CITY_POOL = ['杭州', '成都', '深圳', '南京', '武汉', '西安', '苏州', '长沙', '青岛', '厦门', '重庆', '天津', '合肥', '福州', '昆明'];
const ITEM_POOL = [
  { item: '雾灰羊绒混纺大衣', amount: '1,299' },
  { item: '真丝衬衫 · 象牙白', amount: '899' },
  { item: '降噪耳机 Air Lite', amount: '1,099' },
  { item: '复古跑鞋 · 米白', amount: '649' },
  { item: '智能保温杯 500ml', amount: '169' },
  { item: '羊毛围巾 · 石墨黑', amount: '259' },
  { item: '折叠伞 · 碳素黑', amount: '149' },
  { item: '羽绒马甲 · 云灰', amount: '759' },
  { item: '香氛蜡烛 · 雪松', amount: '229' },
  { item: '轻量单肩包', amount: '699' },
];

/** 每推一帧在最上面插一条新单，最早的一条挤出，永远 12 行 */
function feedAt(k: number): Order[] {
  return Array.from({ length: 12 }, (_, i) => {
    const n = k - i; // 越大越新
    if (n <= 0) return ORDERS[-n];
    const item = ITEM_POOL[Math.floor(noise(n, 11) * ITEM_POOL.length) % ITEM_POOL.length];
    const city = CITY_POOL[Math.floor(noise(n, 17) * CITY_POOL.length) % CITY_POOL.length];
    return { id: `f${n}`, t: clock(T_ORD + n * 7), city, item: item.item, amount: item.amount };
  });
}

/* — 商品结构 — */

type Product = {
  name: string;
  cat: string;
  sold: number;
  cvr: number;
  stock: number;
  units: number;
  /** 库位数：让“件数”和“库存条百分比”同源，不会一个涨一个跌 */
  capacity: number;
  tone: string;
};

const PRODUCTS: Product[] = [
  { name: '雾灰羊绒混纺大衣', cat: '外套 · 女装', sold: 812, cvr: 3.9, stock: 62, units: 1240, capacity: 2000, tone: 'a' },
  { name: '降噪耳机 Air Lite', cat: '数码 · 音频', sold: 1284, cvr: 2.6, stock: 38, units: 760, capacity: 2000, tone: 'b' },
  { name: '复古跑鞋 · 米白', cat: '鞋履 · 运动', sold: 963, cvr: 4.4, stock: 71, units: 2180, capacity: 3070, tone: 'c' },
  { name: '真丝衬衫 · 象牙白', cat: '衬衫 · 女装', sold: 574, cvr: 2.1, stock: 19, units: 386, capacity: 2030, tone: 'd' },
  { name: '智能保温杯 500ml', cat: '家居 · 日用', sold: 2106, cvr: 5.2, stock: 88, units: 5420, capacity: 6160, tone: 'e' },
];

/* — 人群同期群 — */

const COHORTS: { week: string; vals: (number | null)[] }[] = [
  { week: '10.27', vals: [100, 41.2, 30.6, 24.8, 21.1, 18.6, 16.4] },
  { week: '11.03', vals: [100, 39.8, 29.1, 23.4, 20.2, 17.9, 15.8] },
  { week: '11.10', vals: [100, 43.6, 32.4, 26.2, 22.5, 19.8, 17.1] },
  { week: '11.17', vals: [100, 46.1, 34.8, 27.9, 23.8, 20.4, null] },
  { week: '11.24', vals: [100, 48.7, 36.2, 29.4, 25.1, null, null] },
  { week: '12.01', vals: [100, 52.3, 38.9, 31.7, null, null, null] },
];

const COHORT_COLS = ['W0', 'W1', 'W2', 'W3', 'W4', 'W5', 'W6'];

/* — 漏斗（宽度按 √ 压缩，右侧为真实转化率）— */

type Stage = { stage: string; v: number; rate: string };

const FUNNEL_BASE: Stage[] = [
  { stage: '曝光', v: 6815000, rate: '—' },
  { stage: '点击', v: 817800, rate: '12.0%' },
  { stage: '加购', v: 218300, rate: '26.7%' },
  { stage: '支付', v: 100209, rate: '45.9%' },
];
const F_MAX = FUNNEL_BASE[0].v;
const funnelW = (v: number) => 8 + 92 * Math.pow(Math.min(1, v / F_MAX), 0.45);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export function Screen9({ p }: { p: Palette }) {
  const { live, tick, reduced } = useLive();
  const k = live ? tick : 0;

  /* GMV：每帧稳定增长，数字用 useCounter 平滑 */
  const gmvTarget = 4128.6 + k * 3.1 + (k === 0 ? 0 : noise(k, 3) * 0.9);
  const gmvEased = useCounter(gmvTarget, 760);
  const gmv = reduced ? gmvTarget : gmvEased;
  const orders = Math.round((gmv * 10000) / 412);
  const goal = (gmv / 5000) * 100;

  /* sparkline：追加新点 + rAF 插值 */
  const sparkTarget = useMemo(() => sparkAt(k), [k]);
  const sparkEased = useLerpSeries(sparkTarget, 760);
  const spark = reduced ? sparkTarget : sparkEased;
  const sparkLast = spark[spark.length - 1];

  const feed = useMemo(() => feedAt(k), [k]);

  const products = useMemo(
    () =>
      PRODUCTS.map((it, i) => {
        if (k === 0) return it;
        // 销量涨、库存件数跌、库存条百分比跟着件数走
        const units = Math.max(90, Math.round(it.units - k * (3 + i) * 1.6));
        return {
          ...it,
          sold: Math.round(it.sold + k * (2 + i) + noise(k, i + 40) * 3),
          cvr: Math.round(clamp(wobble(it.cvr, k, i + 5, 0.06), 1.5, 6.4) * 10) / 10,
          units,
          stock: Math.round(clamp((units / it.capacity) * 100, 5, 97)),
        };
      }),
    [k],
  );

  const cohorts = useMemo(
    () =>
      COHORTS.map((row, ri) => ({
        week: row.week,
        vals: row.vals.map((v, ci) => {
          if (v === null || ci === 0 || k === 0) return v;
          return Math.round(clamp(v + (noise(k * 3 + ci, ri + 60) - 0.5) * 3, 8, 54));
        }),
      })),
    [k],
  );

  const funnel = useMemo<Stage[]>(() => {
    if (k === 0) return FUNNEL_BASE;
    const expo = Math.round(orders / 0.0147);
    const r1 = clamp(wobble(0.12, k, 41, 0.008), 0.117, 0.123);
    const r2 = clamp(wobble(0.267, k, 42, 0.01), 0.262, 0.272);
    const clicks = Math.round(expo * r1);
    const carts = Math.round(clicks * r2);
    return [
      { stage: '曝光', v: expo, rate: '—' },
      { stage: '点击', v: clicks, rate: pct(clicks / expo) },
      { stage: '加购', v: carts, rate: pct(carts / clicks) },
      { stage: '支付', v: orders, rate: pct(orders / carts) },
    ];
  }, [k, orders]);

  return (
    <div className="s9" data-mode={p.mode} data-live={live}>
      {/* 页头条 */}
      <div className="s9-top">
        <div className="s9-top__l">
          <span className="s9-eyebrow">双 12 大促 · 第 2 天 · 全渠道</span>
          <h2 className="s9-top__title">实时战报</h2>
        </div>
        <div className="s9-top__r">
          <div className="s9-seg" role="group" aria-label="统计口径">
            <button data-on="true">今日</button>
            <button data-on="false">近 7 天</button>
            <button data-on="false">大促累计</button>
          </div>
          <span className="s9-top__sync">21:04 更新 · 3s</span>
          <button className="s9-btn s9-btn--primary">导出战报</button>
        </div>
      </div>

      {/* GMV */}
      <section className="s9-card s9-gmv">
        <header className="s9-card__head">
          <h3>累计 GMV</h3>
          <span>截至 21:04</span>
        </header>

        <div className="s9-gmv__body">
          <div className="s9-gmv__main">
            <div className="s9-gmv__num">
              <i>¥</i>
              {fmt(gmv, 1)}
              <em>万</em>
            </div>
            <div className="s9-gmv__delta">
              <svg viewBox="0 0 10 9" aria-hidden="true">
                <path d="M5 0 L9.4 8 L0.6 8 Z" fill="currentColor" />
              </svg>
              <b>+18.4%</b>
              <span>较昨日同时段</span>
            </div>
          </div>

          <div className="s9-gmv__spark">
            <svg viewBox={`0 0 ${SPARK_VB.w} ${SPARK_VB.h}`} role="img" aria-label="近 30 分钟 GMV 走势">
              <defs>
                <linearGradient id="s9-spark-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: 'var(--p-accent)', stopOpacity: 0.26 }} />
                  <stop offset="100%" style={{ stopColor: 'var(--p-accent)', stopOpacity: 0 }} />
                </linearGradient>
              </defs>
              <path d={sparkArea(spark)} fill="url(#s9-spark-grad)" />
              <polyline className="s9-spark__line" points={sparkLine(spark)} />
              <circle
                className="s9-spark__dot"
                cx={sparkX(spark.length - 1, spark.length)}
                cy={sparkY(sparkLast)}
                r={3}
              />
            </svg>
            <span className="s9-gmv__sparkcap">近 30 分钟 · 每 2 分钟一点</span>
          </div>
        </div>

        <div className="s9-gmv__goal">
          <div className="s9-gmv__goalrow">
            <span>目标 5,000 万 · 剩余 41 小时</span>
            <b>{goal.toFixed(1)}%</b>
          </div>
          <div className="s9-track">
            <i style={{ width: `${goal.toFixed(1)}%` }} />
          </div>
        </div>

        <dl className="s9-gmv__meta">
          <div>
            <dt>支付订单</dt>
            <dd>{fmt(orders)}</dd>
          </div>
          <div>
            <dt>客单价</dt>
            <dd>¥412</dd>
          </div>
          <div>
            <dt>支付转化</dt>
            <dd>1.47%</dd>
          </div>
          <div>
            <dt>退货率</dt>
            <dd>4.1%</dd>
          </div>
        </dl>
      </section>

      {/* 实时订单流 */}
      <section className="s9-card s9-orders">
        <header className="s9-card__head">
          <h3>实时订单</h3>
          <span>近 60 秒 128 单</span>
        </header>

        <div className="s9-orders__viewport">
          <div className="s9-orders__track">
            {[0, 1].map((dup) => (
              <div className="s9-orders__set" key={dup} aria-hidden={dup === 1}>
                {feed.map((o, i) => (
                  <div
                    className={`s9-order${i === 0 && k > 0 ? ' s9-order--in' : ''}`}
                    key={`${dup}-${o.id}`}
                  >
                    <span className="s9-order__t">{o.t}</span>
                    <span className="s9-order__city">{o.city}</span>
                    <span className="s9-order__item">{o.item}</span>
                    <span className="s9-order__amt">¥{o.amount}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="s9-orders__foot">
          <span>客单价 ¥412</span>
          <span>退货 4.1%</span>
          <span>已在 2,184 个城市成交</span>
        </div>
      </section>

      {/* 商品结构 */}
      <section className="s9-card s9-table">
        <header className="s9-card__head">
          <h3>商品结构 · TOP 5</h3>
          <span>按 GMV 排序</span>
        </header>

        <div className="s9-thead">
          <span />
          <span>商品</span>
          <span className="s9-r">销量</span>
          <span className="s9-r">转化率</span>
          <span className="s9-r">库存</span>
        </div>

        <div className="s9-tbody">
          {products.map((it) => (
            <div className="s9-row" key={it.name}>
              <span className={`s9-thumb s9-thumb--${it.tone}`} aria-hidden="true" />
              <span className="s9-cell">
                <b>{it.name}</b>
                <i>{it.cat}</i>
              </span>
              <span className="s9-num">{fmt(it.sold)}</span>
              <span className={`s9-num${it.cvr >= 4 ? ' s9-num--up' : ''}`}>{it.cvr.toFixed(1)}%</span>
              <span className="s9-stock">
                <span className="s9-stock__val">{fmt(it.units)}</span>
                <span className="s9-track s9-track--thin">
                  <i style={{ width: `${it.stock}%` }} data-low={it.stock < 25 ? 'true' : 'false'} />
                </span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 同期群热力图 */}
      <section className="s9-card s9-cohort">
        <header className="s9-card__head">
          <h3>人群同期群 · 复购留存</h3>
          <span>首购周分组</span>
        </header>

        <div className="s9-cohort__grid">
          <span className="s9-cohort__corner" />
          {COHORT_COLS.map((c) => (
            <span className="s9-cohort__col" key={c}>
              {c}
            </span>
          ))}

          {cohorts.map((row) => (
            <div className="s9-cohort__row" key={row.week}>
              <span className="s9-cohort__week">{row.week}</span>
              {row.vals.map((v, i) => {
                // W0 是同期群基数，不做热力，避免整列亮绿抢走重点
                const base = i === 0;
                const cls =
                  v === null ? ' s9-heat--empty' : base ? ' s9-heat--base' : v >= 55 ? ' s9-heat--hot' : '';
                return (
                  <span
                    className={`s9-heat${cls}`}
                    key={`${row.week}-${i}`}
                    style={
                      v === null || base
                        ? undefined
                        : {
                            backgroundColor: `color-mix(in srgb, var(--p-accent) ${(
                              6 +
                              v * 0.84
                            ).toFixed(1)}%, transparent)`,
                          }
                    }
                  >
                    {v === null ? '' : v.toFixed(0)}
                  </span>
                );
              })}
            </div>
          ))}
        </div>

        <div className="s9-cohort__foot">
          <span>本周新增人群 W1 留存 {cohorts[5].vals[1]?.toFixed(1) ?? '52.3'}%，高于上月同期 4.6pt</span>
          <span className="s9-scale">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      </section>

      {/* 漏斗 */}
      <section className="s9-card s9-funnel">
        <header className="s9-card__head">
          <h3>转化漏斗 · 曝光到支付</h3>
          <span>大促累计 45 小时 · 条形按到达量 √ 压缩</span>
        </header>

        <div className="s9-funnel__rows">
          {funnel.map((f, i) => (
            <div className="s9-funnel__row" key={f.stage}>
              <span className="s9-funnel__stage">{f.stage}</span>
              <span className="s9-funnel__bar">
                <i style={{ width: `${funnelW(f.v)}%` }} data-first={i === 0 ? 'true' : 'false'} />
              </span>
              <span className="s9-funnel__val">{fmt(f.v)}</span>
              <span
                className={`s9-funnel__rate${i === funnel.length - 1 ? ' s9-funnel__rate--key' : ''}`}
              >
                {f.rate}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}