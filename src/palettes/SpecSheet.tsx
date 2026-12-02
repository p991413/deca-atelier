import { Icon, ICON_RAIL, ICON_STYLES } from '../components/Icon';
import type { Palette } from './data';

export function SpecSheet({ p }: { p: Palette }) {
  return (
    <section className="psheet">
      <div className="psheet__head">
        <div>
          <h2 className="psheet__title">系统说明 · {p.domain}</h2>
          <p className="psheet__sub" style={{ marginTop: '0.6rem' }}>
            色板、字阶、图标与状态都从同一组令牌派生。下面每一块都可以直接拷进产品。
          </p>
        </div>
        <span className="section__count t-mono">{p.mode === 'dark' ? 'DARK SURFACE' : 'LIGHT SURFACE'}</span>
      </div>

      <div className="psheet__themed">
        <div className="psheet__block" id="pal-roles">
          <div className="psheet__label"><b>色板角色</b><span>主色铺底 · 辅助色收边 · 强调色只出现在动作上</span></div>
          <div className="psheet__cols">
            <div className="role">
              {[
                { hex: p.trio[0], name: '主色 承载', use: '页面底层与大面积区块，不参与强调' },
                { hex: p.trio[1], name: '辅助色 边框', use: '卡片描边、分隔线、次级按钮' },
                { hex: p.trio[2], name: '强调色 高亮', use: '主按钮、当前值、唯一需要被看见的数' },
              ].map((r) => (
                <div className="role__row" key={r.name}>
                  <span className="role__chip" style={{ background: r.hex }} />
                  <span>
                    <span className="role__name" style={{ display: 'block' }}>{r.name}</span>
                    <span className="role__use" style={{ display: 'block' }}>{r.use}</span>
                  </span>
                  <span className="role__hex">{r.hex.toUpperCase()}</span>
                </div>
              ))}
            </div>

            <div>
              <div className="spec-type__big">Aa 数据 24</div>
              <div className="spec-type__row">
                <span>字族</span>
                <code>{p.display === 'mono' ? 'JetBrains Mono / PingFang SC' : p.display === 'serif' ? 'Songti SC / 衬线' : 'General Sans / PingFang SC'}</code>
              </div>
              <div className="spec-type__row">
                <span>字距 · 圆角</span>
                <code>{p.tracking} · {p.radius}px</code>
              </div>
              <div className="spec-type__row">
                <span>数字</span>
                <code className="t-num">1,284,930.06</code>
              </div>
              <div className="spec-type__row">
                <span>正文行高</span>
                <code>1.62 · 62ch</code>
              </div>
            </div>
          </div>
        </div>

        <div className="psheet__block" id="pal-icons">
          <div className="psheet__label"><b>图标系统</b><span>同一套几何，五种笔触，按场景取用</span></div>
          <div className="icons">
            {ICON_STYLES.map((s) => (
              <div className="icons__group" key={s.key}>
                <div className="icons__name">{s.label}</div>
                <div className="icons__note">{s.note}</div>
                <div className="icons__row">
                  {ICON_RAIL.map((n) => (
                    <Icon key={n} name={n} style={s.key} size={22} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="psheet__block" id="pal-comps">
          <div className="psheet__label"><b>组件状态</b><span>按钮、输入、徽标、开关与进度</span></div>
          <div className="comps">
            <div>
              <div className="comp__title">按钮</div>
              <div className="comp__row">
                <button className="pbtn pbtn--primary">主要操作</button>
                <button className="pbtn pbtn--secondary">次要</button>
                <button className="pbtn pbtn--ghost">取消</button>
                <button className="pbtn pbtn--secondary" disabled>不可用</button>
              </div>
            </div>
            <div>
              <div className="comp__title">输入与状态</div>
              <div className="comp__row">
                <span className="pfield">输入内容</span>
                <span className="pfield pfield--focus">聚焦中</span>
              </div>
              <div className="comp__row" style={{ marginTop: '0.6rem' }}>
                <span className="pbadge pbadge--ok"><i />正常</span>
                <span className="pbadge pbadge--warn"><i />待处理</span>
                <span className="pbadge pbadge--bad"><i />异常</span>
              </div>
            </div>
            <div>
              <div className="comp__title">控件</div>
              <div className="comp__row">
                <span className="ptoggle" />
                <span className="ptoggle ptoggle--off" />
                <span className="pcheck pcheck--on">
                  <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden>
                    <path d="M1.5 6.5 4.5 9.5 10.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                </span>
                <span className="pcheck" />
              </div>
              <div className="pprogress" style={{ marginTop: '0.8rem' }}><i style={{ width: '68%' }} /></div>
            </div>
          </div>
        </div>

        <div className="psheet__block" id="pal-cases">
          <div className="psheet__label"><b>参考案例</b><span>这套配色落到真实业务上的三个样子</span></div>
          <div className="cases">
            {p.cases.map((c) => (
              <div className="case-card" key={c.title}>
                <span className="case-card__org">{c.org}</span>
                <span className="case-card__title">{c.title}</span>
                <span className="case-card__note">{c.note}</span>
                <span className="case-card__metric">{c.metric}</span>
                <span className="case-card__tip"><i />案例查看</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}