import type { Palette } from '../data';
import { useLive, useLerpSeries, wobble, noise } from '../live';
import '../../styles/screen2.css';

/* ── 数据模型 ─────────────────────────────────────────────────
   人名牌与公司是稳定的；只有数字、宽度与时间随 tick 变化。
   t = 0 时所有派生值必须逐字等于静态设计稿。
   ─────────────────────────────────────────────────────────── */

type Foot =
  | { kind: 'hours'; v: number; tail: string }
  | { kind: 'days'; v: number; tail: string }
  | { kind: 'today'; v: number; tail: string }
  | { kind: 'tomorrow'; v: number; tail: string }
  | { kind: 'text'; text: string };

type Cand = {
  name: string;
  co: string;
  yrs: string;
  tags: string[];
  score: number;
  foot: Foot;
};

type Hint = { pre: string; v: number; suf: string; digits: number; j: number };

type Col = { stage: string; count: number; j: number; hint: Hint; people: Cand[] };

const steps = [
  { name: '初筛', on: false },
  { name: '一面', on: false },
  { name: '终面', on: true },
  { name: 'Offer', on: false },
];

const cols: Col[] = [
  {
    stage: '初筛',
    count: 42,
    j: 3,
    hint: { pre: '新进 ', v: 6, suf: '', digits: 0, j: 1 },
    people: [
      { name: '沈亦然', co: '蔚来汽车', yrs: '6 年', tags: ['TypeScript', '中台'], score: 4.2, foot: { kind: 'hours', v: 2, tail: '待电话初筛' } },
      { name: '郭雨桐', co: '叮咚买菜', yrs: '4 年', tags: ['React', '组件库'], score: 4.0, foot: { kind: 'days', v: 1, tail: '问卷已发' } },
      { name: '罗嘉', co: '独立开发者', yrs: '5 年', tags: ['Vue', '可视化'], score: 3.8, foot: { kind: 'days', v: 1, tail: '内推自 陆青' } },
    ],
  },
  {
    stage: '一面',
    count: 18,
    j: 2,
    hint: { pre: '今日 ', v: 2, suf: ' 场', digits: 0, j: 1 },
    people: [
      { name: '何思远', co: '字节跳动', yrs: '7 年', tags: ['Node', '基建'], score: 4.4, foot: { kind: 'today', v: 11 * 60, tail: '周牧' } },
      { name: '梁澈', co: '小红书', yrs: '5 年', tags: ['TypeScript', '性能'], score: 4.1, foot: { kind: 'today', v: 13 * 60 + 30, tail: '周牧' } },
      { name: '孟繁', co: '携程', yrs: '6 年', tags: ['微前端'], score: 3.9, foot: { kind: 'tomorrow', v: 10 * 60, tail: '待确认' } },
    ],
  },
  {
    stage: '终面',
    count: 7,
    j: 1,
    hint: { pre: '停留 ', v: 3.2, suf: ' 天', digits: 1, j: 0.25 },
    people: [
      { name: '陈屿', co: '蚂蚁集团', yrs: '8 年', tags: ['架构', '带过 7 人'], score: 4.8, foot: { kind: 'text', text: '待排期' } },
      { name: '周子矜', co: '商汤科技', yrs: '6 年', tags: ['工程化', '跨端'], score: 4.6, foot: { kind: 'today', v: 15 * 60, tail: '会议中' } },
    ],
  },
  {
    stage: 'Offer',
    count: 3,
    j: 1,
    hint: { pre: '接受率 ', v: 67, suf: '%', digits: 0, j: 2 },
    people: [
      { name: '林知遥', co: '腾讯', yrs: '9 年', tags: ['团队管理'], score: 4.7, foot: { kind: 'text', text: '已接受 · 12/08 入职' } },
      { name: '苏铭', co: '得物', yrs: '6 年', tags: ['React Native'], score: 4.3, foot: { kind: 'text', text: '昨天发出 · 待到岗' } },
    ],
  },
];

const funnel = [
  { stage: '收到投递', base: 486, rate: 1.3, indent: 0 },
  { stage: '初筛通过', base: 168, rate: 0.8, indent: 6 },
  { stage: '一面通过', base: 52, rate: 0.45, indent: 12 },
  { stage: '终面通过', base: 11, rate: 0.22, indent: 18 },
  { stage: '已接受 offer', base: 8, rate: 0.16, indent: 24 },
];

type Slot = {
  t: string;
  dur: string;
  cand: string;
  who: string;
  kind: string;
  meta: string;
  state: 'done' | 'live' | 'next';
};

const agenda: Slot[] = [
  { t: '09:30', dur: '30 分钟', cand: '沈亦然', who: '韩枫', kind: '电话初筛', meta: '线上 · 30 分钟 · 已通过', state: 'done' },
  { t: '11:00', dur: '60 分钟', cand: '何思远', who: '周牧 / 唐晚', kind: '技术一面', meta: '会议室 A3 · 录音已归档', state: 'done' },
  { t: '13:30', dur: '45 分钟', cand: '梁澈', who: '周牧', kind: '技术一面', meta: '线上 · Zoom 3 · 15 分钟后开始', state: 'next' },
  { t: '15:00', dur: '90 分钟', cand: '周子矜', who: '韩枫 / 陆青', kind: '终面 · 系统设计', meta: '会议室 B · 已进行 38 分钟', state: 'live' },
  { t: '16:30', dur: '45 分钟', cand: '林知遥', who: '陆青', kind: '文化面', meta: '会议室 B · 面试官已确认', state: 'next' },
];

type Row = {
  name: string;
  from: string;
  role: string;
  stage: string;
  score: number;
  when: { day: 'rel' | 'today' | 'yesterday'; mins: number };
};

const rows: Row[] = [
  { name: '陈屿', from: '内推 · 陆青', role: '资深前端工程师', stage: '终面', score: 4.8, when: { day: 'rel', mins: 12 } },
  { name: '周子矜', from: '猎头 · 智联', role: '前端工程师（可视化）', stage: '终面', score: 4.6, when: { day: 'today', mins: 14 * 60 + 20 } },
  { name: '何思远', from: '官网投递', role: '前端基础设施', stage: '一面', score: 4.4, when: { day: 'today', mins: 11 * 60 + 52 } },
  { name: '林知遥', from: '内推 · 唐晚', role: '前端负责人', stage: 'Offer', score: 4.7, when: { day: 'yesterday', mins: 18 * 60 + 40 } },
  { name: '梁澈', from: 'Boss 直聘', role: '资深前端工程师', stage: '一面', score: 3.9, when: { day: 'yesterday', mins: 16 * 60 + 5 } },
];

const flatCards = cols.flatMap((c) => c.people);
const cardIndex = new Map(flatCards.map((c, i) => [c.name, i]));

/* 一帧数值的固定分段，避免每格一个 hook */
const SEG = { counts: 0, scores: 4, funnel: 14, hints: 19, total: 23 };

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (mins: number) => {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(Math.round(m % 60))}`;
};

function footText(f: Foot, t: number): string {
  if (f.kind === 'hours') return `${Math.round(f.v + t * 0.5)} 小时前 · ${f.tail}`;
  if (f.kind === 'days') {
    const d = f.v + Math.floor(t / 3);
    return `${d <= 1 ? '昨天' : `${d} 天前`} · ${f.tail}`;
  }
  if (f.kind === 'today') return `今天 ${hhmm(f.v + t)} · ${f.tail}`;
  if (f.kind === 'tomorrow') return `明天 ${hhmm(f.v + t)} · ${f.tail}`;
  return f.text;
}

function whenText(w: Row['when'], t: number): string {
  if (w.day === 'rel') return `${w.mins + t} 分钟前`;
  return `${w.day === 'today' ? '今天' : '昨天'} ${hhmm(w.mins + t)}`;
}

export function Screen2({ p }: { p: Palette }) {
  const { live, tick, reduced } = useLive();
  const t = live ? tick : 0;

  /* 目标值：t = 0 时严格等于设计稿 */
  const target: number[] = [];
  cols.forEach((c, i) => target.push(t === 0 ? c.count : Math.max(1, Math.round(c.count + (noise(t, 11 + i) - 0.5) * 2 * c.j))));
  flatCards.forEach((c, i) => target.push(t === 0 ? c.score : Math.min(4.99, wobble(c.score, t, 31 + i, 0.02))));
  funnel.forEach((f, i) => target.push(f.base + Math.floor(t * f.rate)));
  cols.forEach((c, i) =>
    target.push(t === 0 ? c.hint.v : c.hint.digits === 0 ? c.hint.v + (noise(t, 51 + i) - 0.5) * 2 * c.hint.j : wobble(c.hint.v, t, 51 + i, 0.05)),
  );

  const lerped = useLerpSeries(target, 720);
  const v = reduced || !live ? target : lerped;

  const counts = v.slice(SEG.counts, SEG.counts + 4);
  const scores = v.slice(SEG.scores, SEG.scores + flatCards.length);
  const fnVals = v.slice(SEG.funnel, SEG.funnel + funnel.length);
  const hints = v.slice(SEG.hints, SEG.total);

  const morning = agenda.filter((a) => a.t < '12:00');
  const afternoon = agenda.filter((a) => a.t >= '12:00');

  const elapsed = Math.min(88, 38 + t);
  const liveMeta = t === 0 ? '会议室 B · 已进行 38 分钟' : `会议室 B · 已进行 ${elapsed} 分钟 · 剩 ${90 - elapsed} 分钟`;

  return (
    <div className="s2" data-mode={p.mode} data-live={live}>
      {/* 当前职位条带 */}
      <section className="s2-hero" aria-label="当前职位">
        <div className="s2-hero__cell s2-hero__job">
          <span className="s2-kicker">在招 · 优先级高</span>
          <h2 className="s2-jobtitle">
            资深前端工程师
            <em>P6</em>
          </h2>
          <p className="s2-jobmeta">产品工程部 · 上海 · 混合办公 · 直属 韩枫</p>
        </div>

        <div className="s2-hero__cell s2-hero__flow">
          <div className="s2-flowhead">
            <span>阶段进度</span>
            <em>本周新增 26 份</em>
          </div>
          <div className="s2-steps">
            {steps.map((s, i) => (
              <span className="s2-stepwrap" key={s.name}>
                {i > 0 && <i className="s2-step__sep" />}
                <span className="s2-step" data-on={s.on}>
                  <b>{Math.round(counts[i])}</b>
                  <span>{s.name}</span>
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="s2-hero__cell s2-hero__act">
          <div className="s2-stack">
            {['陈', '周', '林'].map((n) => (
              <span className="s2-stack__a" key={n}>
                {n}
              </span>
            ))}
            <span className="s2-stack__more">+4</span>
          </div>
          <div className="s2-actmeta">
            <b>{Math.round(counts[2])} 人在终面</b>
            <span>待你确认 2 位</span>
          </div>
          <button className="s2-cta" type="button">
            安排面试
          </button>
        </div>
      </section>

      {/* 看板 + 漏斗 */}
      <div className="s2-mid">
        <section className="s2-board" aria-label="招聘流程看板">
          <div className="s2-sec">
            <b>招聘流程</b>
            <span className="s2-sec__note">
              7 个职位并行 · 最近更新 {3 + t} 分钟前
            </span>
          </div>
          <div className="s2-cols">
            {cols.map((c, ci) => (
              <div className="s2-col" key={c.stage}>
                <div className="s2-col__head">
                  <i />
                  <b>{c.stage}</b>
                  <em>{Math.round(counts[ci])}</em>
                  <span>
                    {c.hint.pre}
                    {hints[ci].toFixed(c.hint.digits)}
                    {c.hint.suf}
                  </span>
                </div>
                <div className="s2-col__body">
                  {c.people.map((x) => (
                    <article className="s2-cand" key={x.name}>
                      <div className="s2-cand__top">
                        <span className="s2-ava">{x.name.slice(0, 1)}</span>
                        <b>{x.name}</b>
                        <span className="s2-cand__score">{scores[cardIndex.get(x.name) ?? 0].toFixed(1)}</span>
                      </div>
                      <p className="s2-cand__co">
                        {x.co} · {x.yrs}
                      </p>
                      <div className="s2-tags">
                        {x.tags.map((tg) => (
                          <span key={tg}>{tg}</span>
                        ))}
                      </div>
                      <p className="s2-cand__foot">{footText(x.foot, t)}</p>
                    </article>
                  ))}
                </div>
                <button className="s2-col__more" type="button">
                  查看其余 {Math.max(0, Math.round(counts[ci]) - c.people.length)} 位
                </button>
              </div>
            ))}
          </div>
        </section>

        <aside className="s2-funnel" aria-label="转化漏斗">
          <div className="s2-sec">
            <b>转化漏斗</b>
            <span className="s2-sec__note">全部在招职位 · 近 30 天</span>
          </div>
          <div className="s2-fn__head">
            <span>环节 · 人数</span>
            <span>环节转化率</span>
          </div>
          <div className="s2-fn">
            {funnel.map((f, i) => {
              const pct = i === 0 ? 100 : Math.min(100, (fnVals[i] / Math.max(1, fnVals[i - 1])) * 100);
              return (
                <div className="s2-fn__row" key={f.stage} style={{ paddingLeft: f.indent }}>
                  <div className="s2-fn__top">
                    <span>{f.stage}</span>
                    <b>{Math.round(fnVals[i])}</b>
                  </div>
                  <div className="s2-fn__bar">
                    <span className="s2-fn__track">
                      <i style={{ width: `${pct}%` }} />
                    </span>
                    <em>{i === 0 ? '基准' : `${pct.toFixed(1)}%`}</em>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="s2-fn__foot">
            <span>平均周期 {21 - Math.min(3, Math.floor(t / 3))} 天</span>
            <b>较上季 −{4 + Math.min(2, Math.floor(t / 5))} 天</b>
          </div>
        </aside>
      </div>

      {/* 今日面试时间线 */}
      <section className="s2-day" aria-label="今日面试">
        <div className="s2-sec">
          <b>今日面试</b>
          <span className="s2-sec__note">5 场 · 4 位面试官 · 已结束 2 场</span>
          <span className="s2-sec__right">会议室 A3 / B 已占用</span>
        </div>
        <div className="s2-lanes">
          {[
            { name: '上午', span: '09:00 – 12:00 · 2 场', foot: '12:00 – 13:30 午休，无面试安排', list: morning },
            { name: '下午', span: '13:30 – 17:15 · 3 场', foot: '17:15 后 2 位面试官可加场', list: afternoon },
          ].map((lane) => (
            <div className="s2-lane" key={lane.name}>
              <div className="s2-lane__head">
                <b>{lane.name}</b>
                <span>{lane.span}</span>
              </div>
              <ul className="s2-tl">
                {lane.list.map((a) => (
                  <li className="s2-tl__row" data-live={a.state === 'live'} key={a.t + a.cand}>
                    <span className="s2-tl__time">
                      <b>{a.t}</b>
                      <span>{a.dur}</span>
                    </span>
                    <span className="s2-tl__rail" data-live={a.state === 'live'} />
                    <span className="s2-tl__main">
                      <span className="s2-tl__line">
                        <b>{a.cand}</b>
                        <span className="s2-tl__x">→</span>
                        <b>{a.who}</b>
                      </span>
                      <span className="s2-tl__meta">{a.state === 'live' ? liveMeta : a.meta}</span>
                    </span>
                    <span className="s2-tl__kind">{a.kind}</span>
                    <span className="s2-tl__state" data-state={a.state}>
                      {a.state === 'live' ? '进行中' : a.state === 'done' ? '已结束' : '待开始'}
                    </span>
                  </li>
                ))}
              </ul>
              <span className="s2-lane__foot">{lane.foot}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 候选人表格 */}
      <section className="s2-table" aria-label="候选人列表">
        <div className="s2-sec">
          <b>候选人</b>
          <span className="s2-sec__note">共 486 人 · 显示最近更新的 5 条</span>
          <button className="s2-link" type="button">
            查看全部
          </button>
        </div>
        <div className="s2-table__scroll">
          <table>
            <thead>
              <tr>
                <th>候选人</th>
                <th className="s2-hide-md">岗位</th>
                <th>阶段</th>
                <th>评分</th>
                <th className="s2-hide-sm">更新时间</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const ci = cardIndex.get(r.name);
                const sc = ci === undefined ? r.score : scores[ci];
                return (
                <tr key={r.name}>
                  <td>
                    <span className="s2-tname">
                      <span className="s2-ava s2-ava--sm">{r.name.slice(0, 1)}</span>
                      <span>
                        <b>{r.name}</b>
                        <i>{r.from}</i>
                      </span>
                    </span>
                  </td>
                  <td className="s2-hide-md">{r.role}</td>
                  <td>
                    <span className="s2-stage" data-stage={r.stage}>
                      {r.stage}
                    </span>
                  </td>
                  <td>
                    <span className="s2-score">
                      <b>{sc.toFixed(1)}</b>
                      <span className="s2-score__bar">
                        <i style={{ width: `${(sc / 5) * 100}%` }} />
                      </span>
                    </span>
                  </td>
                  <td className="s2-hide-sm s2-when">{whenText(r.when, t)}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}