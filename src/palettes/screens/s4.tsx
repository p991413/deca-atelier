import type { Palette } from '../data';
import { useLive } from '../live';
import '../../styles/screen4.css';

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (mins: number) => {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(Math.round(m % 60))}`;
};

function IconCheck() {
  return (
    <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.2 6.4 4.7 8.9 9.9 3.3" />
    </svg>
  );
}

function IconWarn() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <circle cx="6" cy="6" r="4.9" />
      <path d="M6 3.3v3.5" />
      <path d="M6 8.9v.01" />
    </svg>
  );
}

function IconChevron() {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.2 4.8 6 7.6l2.8-2.8" />
    </svg>
  );
}

type FieldProps = {
  id: string;
  label: string;
  value: string;
  helper: string;
  state?: 'ok' | 'error';
  required?: boolean;
  select?: boolean;
  locked?: boolean;
};

function Field({ id, label, value, helper, state, required, select, locked }: FieldProps) {
  return (
    <div className="s4-field" data-state={state ?? 'plain'}>
      <label htmlFor={id}>
        {label}
        {required && <em>必填</em>}
      </label>
      <div className="s4-box">
        <input id={id} defaultValue={value} readOnly={locked} aria-invalid={state === 'error'} />
        {state === 'ok' && (
          <span className="s4-box__mark s4-box__mark--ok">
            <IconCheck />
          </span>
        )}
        {state === 'error' && (
          <span className="s4-box__mark s4-box__mark--bad">
            <IconWarn />
          </span>
        )}
        {select && (
          <span className="s4-box__mark">
            <IconChevron />
          </span>
        )}
        {locked && <span className="s4-box__lock">锁定</span>}
      </div>
      <p className="s4-helper">
        {state === 'error' && <IconWarn />}
        {helper}
      </p>
    </div>
  );
}

const navItems = [
  { name: '合同', hint: '17 字段', on: true },
  { name: '团队', hint: '48 人', on: false },
  { name: '账单', hint: '月付', on: false },
  { name: '通知', hint: '3 条', on: false },
  { name: '权限', hint: '6 角色', on: false },
];

const changes = [
  { who: '林清', what: '修改默认审批人', day: '今天', mins: 14 * 60 + 8, tone: 'bad' as const },
  { who: '你', what: '改编号前缀为 FB-CN-', day: '今天', mins: 11 * 60 + 32, tone: 'plain' as const },
  { who: '系统', what: '迁移模板至 2026 版', day: '昨天', mins: 9 * 60 + 12, tone: 'plain' as const },
];

const rules = [
  { text: '编号前缀不得与现有编号冲突', ok: true },
  { text: '审批人须在职且具备签署权限', ok: false },
  { text: '归档保留期不少于 7 年', ok: true },
];

export function Screen4({ p }: { p: Palette }) {
  const { live, tick, reduced } = useLive();
  const t = live ? tick : 0;

  /* t = 0 时每个值都严格落在设计稿上 */
  const seat = 48 + (t >= 5 ? 1 : 0);
  const load = 96 + (seat - 48) * 2;
  const autosave = 2 + Math.floor(t * 0.7);
  const errCount = Math.floor(t / 3) % 2 === 0 ? 1 : 0;
  const flip = t > 0 && t % 4 === 0 ? Math.floor(t / 4) % 3 : -1;
  const toggles = [true, true, false].map((v, i) => (flip === i ? !v : v));
  const railOffset = Math.floor(t / 2);

  return (
    <div className="s4" data-mode={p.mode} data-live={live} data-reduced={reduced}>
      <aside className="s4-nav" aria-label="设置导航">
        <div className="s4-nav__head">
          <span>设置</span>
          <em>Flowbase</em>
        </div>
        <div className="s4-nav__list">
          {navItems.map((n) => (
            <button
              key={n.name}
              className="s4-nav__item"
              data-on={n.on}
              type="button"
              aria-current={n.on ? 'page' : undefined}
            >
              <i />
              <span>{n.name}</span>
              <em>{n.hint}</em>
            </button>
          ))}
        </div>
        <div className="s4-nav__foot">
          <div className="s4-nav__seat">
            <span>企业版席位</span>
            <b>
              <span className="s4-num">{seat}</span> / 50
            </b>
          </div>
          <span className="s4-nav__bar">
            <i style={{ width: `${load}%` }} />
          </span>
          <p>超出后新成员将无法加入工作区。</p>
        </div>
      </aside>

      <div className="s4-main">
        <div className="s4-scroll">
          <header className="s4-head">
            <div className="s4-crumb">
              设置<i>/</i>合同
            </div>
            <div className="s4-head__row">
              <h2>合同设置</h2>
              <span className="s4-badge">已发布 · v3.2</span>
            </div>
            <p className="s4-head__lead">
              决定新签合同如何生成、审批与归档。变更只对新合同生效。
            </p>
          </header>

          <div className="s4-cols">
            <form className="s4-form" onSubmit={(e) => e.preventDefault()}>
              <section className="s4-group">
                <div className="s4-ghead">
                  <h3>合同基本信息</h3>
                  <span>4 个字段</span>
                  <em>影响新签流程</em>
                </div>
                <div className="s4-grid">
                  <Field id="s4-tpl" label="模板名称" value="标准服务合同 · 2026 版" helper="新建合同时默认套用，可在单份合同里覆盖" required />
                  <Field
                    id="s4-prefix"
                    label="合同编号前缀"
                    value="FB-CN-"
                    helper="可用，与现有 1,284 个编号均不冲突"
                    state="ok"
                    required
                  />
                  <Field
                    key={errCount}
                    id="s4-approver"
                    label="默认审批人"
                    value={errCount === 0 ? '周牧（法务）' : '林清（法务）'}
                    helper={
                      errCount === 0
                        ? '在职且具备签署权限，审批会即时送到'
                        : '该成员已于 11 月 30 日离岗，无法接收审批任务'
                    }
                    state={errCount === 0 ? 'ok' : 'error'}
                    required
                  />
                  <Field id="s4-currency" label="默认币种" value="CNY · 人民币" helper="同时用于账单与发票金额展示" select />
                </div>
              </section>

              <section className="s4-group">
                <div className="s4-ghead">
                  <h3>签署与归档</h3>
                  <span>4 个字段</span>
                  <em>财务与法务联合设定</em>
                </div>
                <div className="s4-grid">
                  <Field id="s4-days" label="签署截止" value="7 天" helper="自发出签署邀请起计算，超时自动作废" />
                  <Field id="s4-keep" label="归档保留期" value="7 年" helper="满足《会计档案管理办法》最低年限" select />
                  <Field id="s4-remind" label="到期提醒" value="提前 30 天" helper="发送给合同负责人与财务对接人" select />
                  <Field id="s4-region" label="存储区域" value="中国大陆（上海）" helper="由数据合规策略锁定，变更需提工单" locked />
                </div>
              </section>

              <section className="s4-group">
                <div className="s4-ghead">
                  <h3>自动化</h3>
                  <span>3 项</span>
                  <em>对全部成员生效</em>
                </div>
                <ul className="s4-switches">
                  <li>
                    <div>
                      <b>签署完成后自动归档</b>
                      <span>存进「合同库」，按编号建立索引并同步到财务</span>
                    </div>
                    <span className="s4-toggle" data-on={toggles[0]} role="switch" aria-checked={toggles[0]}>
                      <i />
                    </span>
                  </li>
                  <li>
                    <div>
                      <b>到期前提醒负责人</b>
                      <span>按上面的「到期提醒」天数推送站内信与邮件</span>
                    </div>
                    <span className="s4-toggle" data-on={toggles[1]} role="switch" aria-checked={toggles[1]}>
                      <i />
                    </span>
                  </li>
                  <li>
                    <div>
                      <b>新合同需法务复核</b>
                      <span>金额超过 50 万元的合同在签署前加一道复核</span>
                    </div>
                    <span className="s4-toggle" data-on={toggles[2]} role="switch" aria-checked={toggles[2]}>
                      <i />
                    </span>
                  </li>
                </ul>
              </section>
            </form>

            <aside className="s4-rail">
              <section className="s4-group">
                <div className="s4-ghead">
                  <h3>签署方式</h3>
                  <span>单选</span>
                  <em>决定默认发起哪条签署链路</em>
                </div>
                <div className="s4-radios">
                  <button className="s4-radio" data-on="true" type="button" aria-pressed={true}>
                    <span className="s4-radio__top">
                      <b>电子签</b>
                      <span className="s4-radio__mark">
                        <IconCheck />
                      </span>
                    </span>
                    <span className="s4-radio__desc">调用法大大接口，平均 4 小时完成，签署记录可溯源。</span>
                    <span className="s4-radio__meta">今年已签 1,142 份</span>
                  </button>
                  <button className="s4-radio" data-on="false" type="button" aria-pressed={false}>
                    <span className="s4-radio__top">
                      <b>纸质盖章</b>
                      <span className="s4-radio__mark" />
                    </span>
                    <span className="s4-radio__desc">邮寄至上海总部法务部，需 3–5 个工作日回执。</span>
                    <span className="s4-radio__meta">今年已签 142 份</span>
                  </button>
                </div>
              </section>

              <section className="s4-card">
                <h4>本次修改</h4>
                <ul className="s4-audit">
                  {changes.map((c) => (
                    <li data-tone={c.tone} key={c.what}>
                      <span className="s4-audit__ava">{c.who.slice(0, 1)}</span>
                      <span className="s4-audit__body">
                        <b>{c.who}</b>
                        <span>{c.what}</span>
                      </span>
                      <em>
                    {c.day} {hhmm(c.mins + railOffset)}
                  </em>
                    </li>
                  ))}
                </ul>
                <p className="s4-card__note">影响 2 条进行中的审批流，保存后需重新指派。</p>
              </section>

              <section className="s4-card">
                <h4>保存前校验</h4>
                <ul className="s4-rules">
                  {rules.map((r, i) => {
                    const ok = i === 1 ? errCount === 0 : r.ok;
                    return (
                      <li data-ok={ok} key={r.text}>
                        <span className="s4-rules__dot">{ok ? <IconCheck /> : <IconWarn />}</span>
                        {r.text}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </aside>
          </div>

          <div className="s4-save">
            <div className="s4-save__state">
              <i className="s4-save__dot" />
              <span>
                已自动保存 <span className="s4-num">{autosave}</span> 分钟前
              </span>
              <span className="s4-save__err" data-quiet={errCount === 0}>
                <span className="s4-num">{errCount}</span> 个字段需要修正
              </span>
            </div>
            <div className="s4-save__actions">
              <button className="s4-btn" type="button">
                取消
              </button>
              <button className="s4-btn s4-btn--primary" type="button">
                保存修改
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}