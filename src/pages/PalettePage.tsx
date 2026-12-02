import { useEffect, useRef, useState } from 'react';
import { palettes, paletteStyle, type Palette } from '../palettes/data';
import { paletteProducts } from '../palettes/products';
import { SpecSheet } from '../palettes/SpecSheet';
import { screens } from '../palettes/screens';
import type { Navigate } from '../hooks/useRoute';
import { usePaletteTheme } from '../hooks/usePaletteTheme';
import { LiveProvider, LiveToggle, setLiveMode, useLiveMode } from '../palettes/live';

export function PalettePage({ path, navigate }: { path: string; navigate: Navigate }) {
  const raw = Number(path.split('/')[2]);
  const p = palettes.find((x) => x.id === raw) ?? palettes[0];

  usePaletteTheme(p);

  const live = useLiveMode();
  const stripRef = useRef<HTMLDivElement>(null);
  const activeTabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [p.id]);

  useEffect(() => {
    const strip = stripRef.current;
    const el = activeTabRef.current;
    if (!strip || !el) return;
    const target = el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }, [p.id]);

  const product = paletteProducts[p.id];
  const Screen = screens[p.id];

  return (
    <main className="pal" data-mode={p.mode} style={paletteStyle(p)}>
      <div className="wrap pal-head">
        <div className="pal-head__top">
          <div>
            <div className="pal-head__kicker">
              <i />
              配色方案 {String(p.id).padStart(2, '0')} / 10
            </div>
            <h1 className="pal-head__title">{p.name}</h1>
            <p className="pal-head__domain">{p.domain}</p>
            <p className="pal-head__note">{p.note}</p>
          </div>

          <div className="pal-trio" aria-label="三色角色">
            {[p.trio[0], p.trio[1], p.trio[2]].map((hex, i) => (
              <div className="pal-trio__item" key={i}>
                <span className="pal-trio__chip" style={{ background: hex }} />
                <span className="pal-trio__role">{p.trioRole[i]}</span>
                <span className="pal-trio__hex">{hex.toUpperCase()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="pal-tabs">
        <div className="wrap pal-tabs__row">
          <div className="pal-tabs__inner" role="tablist" aria-label="十套配色" ref={stripRef}>
            {palettes.map((x) => (
              <button
                key={x.id}
                ref={x.id === p.id ? activeTabRef : undefined}
                role="tab"
                className="pal-tab"
                data-active={x.id === p.id}
                aria-selected={x.id === p.id}
                onClick={() => navigate(`/palette/${x.id}`)}
              >
                <span className="pal-tab__no">{String(x.id).padStart(2, '0')}</span>
                <span className="pal-tab__dot" style={{ background: x.accent }} />
                {x.domain}
              </button>
            ))}
          </div>
          <LiveToggle live={live} onToggle={() => setLiveMode(!live)} />
        </div>
      </div>

      <div className="wrap">
        <div className="pal-stage" data-live={live} data-mode={p.mode} style={paletteStyle(p)}>
          <div className="pal-stage__label">
            <span><b>{product.name}</b> · {p.domain}</span>
            <span className="pal-stage__tools">
              <span className="pal-stage__meta">
                {p.mode === 'dark' ? 'DARK' : 'LIGHT'} · {p.display.toUpperCase()} TYPE
              </span>
            </span>
          </div>

          <div className="pal-window">
            <div className="pal-window__bar">
              <span className="pal-window__mark">
                <span />
                {product.name}
              </span>
              <div className="pal-window__nav">
                {product.nav.map((n, i) => (
                  <button key={n} data-on={i === product.current}>{n}</button>
                ))}
              </div>
              <div className="pal-window__tools">
                <span className="pal-window__util">{product.util}</span>
                <span className="pal-window__avatar">C</span>
              </div>
            </div>
            <div className="pal-window__body">
              <LiveProvider live={live}>
                <Screen p={p} />
              </LiveProvider>
            </div>
          </div>
        </div>

        <div className="pal-caption">
          <p>
            顶部「实时数据」打开后（只有这一个开关，切换配色也保持状态），屏幕里的数值、图表与列表每 1.5 秒推送一次（外加 0.6 秒一次的高频闪烁与扫描）；关闭即回到静止的设计稿。下方是同色系的系统说明：色板角色、排版节奏、五套图标语言、组件状态与三个参考案例。
          </p>
          <div className="pal-jumps">
            <a href="#pal-roles">色板角色</a>
            <a href="#pal-icons">图标系统</a>
            <a href="#pal-comps">组件状态</a>
            <a href="#pal-cases">案例</a>
          </div>
        </div>

        <SpecSheet p={p} />
      </div>
    </main>
  );
}

export type PaletteScreen = (props: { p: Palette }) => React.ReactElement;