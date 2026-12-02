import { useState } from 'react';
import { ExhibitFrame } from '../components/ExhibitFrame';
import { AmmoStage, type AmmoStats } from '../components/AmmoStage';
import '../styles/ammo.css';
import { SketchSiege } from '../components/SketchSiege';

const GRAVITY_TIERS = [0.5, 1, 2];
const REST_TIERS = [0.2, 0.55, 0.9];

const EMPTY: AmmoStats = {
  bodies: 48,
  awake: 48,
  gravity: 9.8,
  step: 1 / 60,
  frameMs: 0,
  contacts: 0,
  pops: 0,
};

/** 系统要求减少动效时，爆米花默认关掉 */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function AmmoPage() {
  const [gravity, setGravity] = useState(1);
  const [restitution, setRestitution] = useState(0.55);
  const [slow, setSlow] = useState(false);
  const [paused, setPaused] = useState(false);
  const [popcorn, setPopcorn] = useState(() => !prefersReducedMotion());
  const [dropSignal, setDropSignal] = useState(0);
  const [stats, setStats] = useState<AmmoStats>(EMPTY);

  return (
    <ExhibitFrame
      index="05"
      title="物理引擎"
      latin="Ammo.js"
      lead="重力、碰撞、摩擦与反弹，全部由 Bullet 的 WASM 版本算出，不是关键帧。"
      meta={[
        { k: '刚体', v: '48' },
        { k: '求解', v: '60 Hz' },
        { k: '内核', v: 'Bullet 2.0' },
      ]}
      stage={
        <AmmoStage
          gravityScale={gravity}
          restitution={restitution}
          timeScale={slow ? 0.25 : 1}
          paused={paused}
          popcorn={popcorn}
          dropSignal={dropSignal}
          onStats={setStats}
        />
      }
      split={
        <>
          <b>玻璃箱 6 × 6 × 6</b>
          拖动旋转、滚轮缩放；点一下箱内任意位置，从那一点向外打一次冲量。
        </>
      }
      hud={
        <div className="ammo-hud">
          <div className="ammo-hud__row">
            <span className="ammo-hud__k">刚体</span>
            <span className="ammo-hud__v">{stats.bodies}</span>
          </div>
          <div className="ammo-hud__row">
            <span className="ammo-hud__k">唤醒</span>
            <span className="ammo-hud__v">{String(stats.awake).padStart(2, '0')}</span>
          </div>
          <div className="ammo-hud__row">
            <span className="ammo-hud__k">重力</span>
            <span className="ammo-hud__v">−{stats.gravity.toFixed(2)}</span>
          </div>
          <div className="ammo-hud__row">
            <span className="ammo-hud__k">步长</span>
            <span className="ammo-hud__v">{(stats.step * 1000).toFixed(1)} ms</span>
          </div>
          <div className="ammo-hud__row">
            <span className="ammo-hud__k">帧</span>
            <span className="ammo-hud__v">{stats.frameMs.toFixed(1)} ms</span>
          </div>
          <div className="ammo-hud__row">
            <span className="ammo-hud__k">弹起</span>
            <span className="ammo-hud__v">{stats.pops}</span>
          </div>
        </div>
      }
      dock={
        <>
          <button className="ex-btn" type="button" onClick={() => setDropSignal((n) => n + 1)}>
            重新投放
          </button>
          <span className="ex-dock__label">重力</span>
          {GRAVITY_TIERS.map((g) => (
            <button
              key={g}
              className="ex-btn"
              type="button"
              data-on={gravity === g}
              onClick={() => setGravity(g)}
            >
              {g}×
            </button>
          ))}
          <span className="ex-dock__label">弹性</span>
          {REST_TIERS.map((r) => (
            <button
              key={r}
              className="ex-btn"
              type="button"
              data-on={restitution === r}
              onClick={() => setRestitution(r)}
            >
              {r}
            </button>
          ))}
          <span className="ammo-dock__sep" aria-hidden="true" />
          <button
            className="ex-btn"
            type="button"
            data-on={slow}
            onClick={() => setSlow((v) => !v)}
          >
            慢动作
          </button>
          <button
            className="ex-btn"
            type="button"
            data-on={popcorn}
            onClick={() => setPopcorn((v) => !v)}
          >
            爆米花
          </button>
          <button
            className="ex-btn"
            type="button"
            data-on={paused}
            onClick={() => setPaused((v) => !v)}
          >
            暂停
          </button>
        </>
      }
      extra={
        <section className="wrap sketch-block">
          <header className="sketch-block__head">
            <span className="sketch-block__t">线条素描 · 攻城</span>
            <span className="sketch-block__m">44 块砖（金字塔）· 长按蓄力 · Bullet 求解坍塌</span>
          </header>
          <SketchSiege />
          <p className="sketch-block__note">
            同一套 Bullet 内核，换一种画法：白线画在黑纸上，砖块的黑面挡住身后的线，所以三维感来自遮挡关系而不是明暗。
            底部控制条：坚硬度决定炮弹的质量，炮口角度决定方向，按住发射键蓄力、松手开火；命中会顿帧 90ms，炮弹碎成线屑。
          </p>
        </section>
      }
      notes={[
        {
          k: 'SHAPE',
          t: '碰撞体是近似的',
          d: '二十面体按球算、环面按圆柱算，只有方盒用的是真的 box shape。',
        },
        {
          k: 'SOLVER',
          t: '固定步长 + 插值',
          d: '物理只走 1/60 固定步，画面在两步之间插值；慢动作放慢的是物理时间，不是帧率。',
        },
        {
          k: 'IMPULSE',
          t: '冲量不是力',
          d: '点击箱内与爆米花弹起都是 applyCentralImpulse，白色闪光来自求解器给的接触冲量。',
        },
        {
          k: 'CLEANUP',
          t: '离开就拆台',
          d: '卸载时移除刚体、销毁 Bullet 对象、断开 RAF 与 ResizeObserver，显存不留残渣。',
        },
      ]}
    />
  );
}