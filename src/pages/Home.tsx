import { useEffect, useRef } from 'react';
import { HeroPrism } from '../components/HeroPrism';
import { modules } from '../modules';
import { palettes } from '../palettes/data';
import type { Navigate } from '../hooks/useRoute';

function useReveal() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = el.querySelectorAll<HTMLElement>('.reveal');
    if (!items.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.06 },
    );
    items.forEach((i) => io.observe(i));
    return () => io.disconnect();
  }, []);
  return ref;
}

function Clock() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const tick = () => {
      if (!ref.current) return;
      const d = new Date();
      ref.current.textContent = d.toLocaleTimeString('zh-CN', { hour12: false });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return <span ref={ref} className="t-num" />;
}

export function Home({ navigate }: { navigate: Navigate }) {
  const root = useReveal();

  return (
    <main ref={root as React.RefObject<HTMLElement>}>
      <section className="hero">
        <div className="hero__glow" aria-hidden />
        <div className="hero__stage">
          <HeroPrism />
        </div>

        <div className="hero__body">
          <h1 className="hero__title">
            <span className="hero__line"><span>颜色不是装饰，</span></span>
            <span className="hero__line"><span>颜色是房间。</span></span>
          </h1>
          <p className="hero__sub">
            十套行业配色，是十间可以走进去的房间——招聘、产线、航运、电商、调度。六个实时引擎，负责把光打准。
          </p>
          <div className="hero__actions">
            <a className="btn-pill" href="#/palette" onClick={(e) => { e.preventDefault(); navigate('/palette'); }}>
              进入配色方案
              <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden>
                <path d="M1 6.5h10M7 2l4.5 4.5L7 11" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </a>
            <a className="btn-ghost" href="#/three" onClick={(e) => { e.preventDefault(); navigate('/three'); }}>
              看六个引擎
            </a>
          </div>

          <dl className="hero__spec t-mono">
            <div><dt>配色</dt><dd>10</dd></div>
            <div><dt>实时引擎</dt><dd>06</dd></div>
            <div><dt>图片素材</dt><dd>0</dd></div>
          </dl>


        </div>

        <div className="spectrum" role="list" aria-label="十套配色">
          {palettes.map((p) => (
            <button
              key={p.id}
              role="listitem"
              className="spectrum__cell"
              style={{ background: p.base, color: p.text }}
              onClick={() => navigate(`/palette/${p.id}`)}
              aria-label={`${p.name}，${p.domain}`}
            >
              <span className="spectrum__idx" style={{ color: p.text3 }}>
                {String(p.id).padStart(2, '0')}
              </span>
              <span className="spectrum__title">{p.domain}</span>
              <span className="spectrum__name" style={{ color: p.text2 }}>{p.name}</span>
              <span className="spectrum__dot" style={{ background: p.accent, position: 'absolute', top: 12, right: 12 }} />
            </button>
          ))}
        </div>
      </section>

      <section className="section wrap">
        <div className="section__head reveal">
          <div>
            <h2 className="section__title">展厅目录</h2>
            <p className="section__lead" style={{ marginTop: '0.7rem' }}>
              七个展区。每一个都真的在算，不是录像，不是截图。
            </p>
          </div>
          <span className="section__count">07 EXHIBITS</span>
        </div>

        <div>
          {modules.map((m, i) => (
            <a
              key={m.path}
              className="idx-row"
              href={`#${m.path}`}
              onClick={(e) => { e.preventDefault(); navigate(m.path); }}
            >
              <span className="idx-row__no">{String(i + 1).padStart(2, '0')}</span>
              <span className="idx-row__name">
                {m.name}
                <span className="idx-row__lat">{m.latin}</span>
              </span>
              <span className="idx-row__desc">{m.desc}</span>
              <span className="idx-row__go">
                进入 <i />
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="section wrap" style={{ paddingTop: 0 }}>
        <div className="section__head reveal">
          <div>
            <h2 className="section__title">十间房间</h2>
            <p className="section__lead" style={{ marginTop: '0.7rem' }}>
              主色铺底、辅助色收边、强调色只落在动作上。同一套组件规范，换十次行业，长成十个样子。
            </p>
          </div>
          <span className="section__count">10 PALETTES</span>
        </div>

        <div className="pal-grid reveal">
          {palettes.map((p) => (
            <button key={p.id} className="pal-card" onClick={() => navigate(`/palette/${p.id}`)}>
              <span
                className="pal-card__chip"
                style={{
                  background: `linear-gradient(90deg, ${p.base} 0 62%, ${p.trio[1]} 62% 82%, ${p.accent} 82% 100%)`,
                  border: `1px solid ${p.support}`,
                }}
              />
              <span>
                <span className="pal-card__name" style={{ display: 'block' }}>{p.name}</span>
                <span className="pal-card__domain" style={{ display: 'block' }}>{p.domain}</span>
              </span>
              <span className="pal-card__foot">
                <span>{String(p.id).padStart(2, '0')} / 10</span>
                <span>{p.accent.toUpperCase()}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="section wrap" style={{ paddingTop: 0 }}>
        <div className="section__head reveal">
          <div>
            <h2 className="section__title">这套展厅怎么做的</h2>
            <p className="section__lead" style={{ marginTop: '0.7rem' }}>
              没有一张位图，没有一支视频，没有预渲染的 GIF。你看到的每一帧，都是打开页面之后才算出来的。
            </p>
          </div>
          <span className="section__count">CRAFT</span>
        </div>

        <div className="notes reveal">
          <div>
            <h3 className="note__t">配色是变量，不是样式</h3>
            <p className="note__d">每套配色编译成一组 CSS 自定义属性。换行业只换变量，组件一行不改。</p>
          </div>
          <div>
            <h3 className="note__t">实时优先</h3>
            <p className="note__d">玻璃折射、刚体碰撞、合成器包络，都在你打开的这一秒开始运行。</p>
          </div>
          <div>
            <h3 className="note__t">零图片资产</h3>
            <p className="note__d">木纹、大理石、图标、图表全部由坐标与噪声生成，首屏不需要等图。</p>
          </div>
          <div>
            <h3 className="note__t">默认可用</h3>
            <p className="note__d">键盘焦点、对比度、减弱动态偏好，按标准做，不做成开关。</p>
          </div>
        </div>
      </section>

      <footer className="foot">
        <div className="wrap foot__grid">
          <div>
            <div className="foot__mark">DECA</div>
            <p className="foot__line">
              十色展厅 · 前端能力展<br />
              本机运行，不加载外部字体、图片或追踪脚本。
            </p>
          </div>
          <div className="foot__meta">
            <div>本机时间<b><Clock /></b></div>
            <div>技术栈<b>React 19 · Three · Web Audio</b></div>
            <div>配色<b>10 sets / 30 hex</b></div>
          </div>
        </div>
      </footer>
    </main>
  );
}