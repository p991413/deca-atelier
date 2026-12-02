import type { Palette } from '../data';
import { useLive, useCounter, noise } from '../live';
import '../../styles/screen10.css';

const rows = [
  { t: '城市如何记住一场雨', c: '特稿', d: '12-03', s: '待审' },
  { t: '北纬三十度的葡萄季', c: '专题', d: '12-04', s: '在写' },
  { t: '一份写了七年的说明书', c: '人物', d: '12-05', s: '在写' },
  { t: '夜班公交的最后一站', c: '城市', d: '12-02', s: '已交' },
  { t: '关于安静的十二个注脚', c: '随笔', d: '12-06', s: '未开始' },
];

export function Screen10(_: { p: Palette }) {
  const { live, tick } = useLive();
  const delivered = useCounter(live ? 40 + Math.round(noise(tick, 21) * 6) : 42, 760);
  const writing = live ? 5 + Math.round(noise(tick, 22) * 3) : 6;
  const review = live ? 2 + Math.round(noise(tick, 23) * 3) : 3;
  const archived = useCounter(live ? 126 + Math.round(noise(tick, 24) * 5) : 128, 760);
  const total = live ? 66 + Math.round(noise(tick, 25) * 5) : 68;
  const statuses = rows.map((r, i) => {
    if (!live) return r.s;
    const n = noise(tick + i * 3, 31);
    if (n > 0.78) return '待审';
    if (n > 0.62) return '在写';
    return r.s;
  });

  return (
    <div className="s10">
      <header className="s10-head">
        <div>
          <h2 className="s10-title">本周稿件</h2>
          <p className="s10-sub">第 49 周 · 12 月 1 日 — 12 月 7 日 · 三位编辑</p>
        </div>
        <button className="s10-new">新建稿件</button>
      </header>

      <div className="s10-body">
        <section className="s10-main">
          <div className="s10-figure">
            <span className="s10-figure__n">{Math.round(delivered)}</span>
            <span className="s10-figure__l">
              本周已交付
              <em>较上周多 6 篇，其中 3 篇为约稿</em>
            </span>
          </div>
          <div className="s10-meter" aria-hidden>
            <i style={{ width: `${Math.min(100, (delivered / 56) * 100)}%` }} />
          </div>

          <ul className="s10-list">
            {rows.map((r, i) => (
              <li key={r.t} className="s10-row">
                <span className="s10-row__t">{r.t}</span>
                <span className="s10-row__c">{r.c}</span>
                <span className="s10-row__d">{r.d}</span>
                <span className={`s10-row__s s10-row__s--${statuses[i] === '已交' ? 'done' : statuses[i] === '未开始' ? 'idle' : 'live'}`}>{statuses[i]}</span>
              </li>
            ))}
          </ul>

          <footer className="s10-page">
            <span>1 — 5 / 共 {total} 篇</span>
            <span className="s10-page__nav">
              <button disabled>上一页</button>
              <button>下一页</button>
            </span>
          </footer>
        </section>

        <aside className="s10-aside">
          {[
            { k: '在写', v: String(writing).padStart(2, '0') },
            { k: '待审', v: String(review).padStart(2, '0') },
            { k: '已归档', v: String(Math.round(archived)) },
          ].map((s) => (
            <div className="s10-stat" key={s.k}>
              <span className="s10-stat__k">{s.k}</span>
              <span className="s10-stat__v">{s.v}</span>
            </div>
          ))}
          <p className="s10-note">
            本周最长交付耗时 4 天 6 小时，出现在《一份写了七年的说明书》。编辑建议：把采访拆成两次。
          </p>
        </aside>
      </div>
    </div>
  );
}