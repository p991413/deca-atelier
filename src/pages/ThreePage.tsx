import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ExhibitFrame } from '../components/ExhibitFrame';
import { WaveStage, TunnelStage, MorphStage } from '../components/ThreeStages';
import { GlobeStage, GLOBE_TOTAL } from '../components/GlobeStage';
import '../styles/three.css';

type Opts = { bloom: number; spin: boolean; dust: boolean };

const PETALS = 9;
const FILAMENTS = 7;
const STEPS = 68;

function buildSculpture() {
  const pts: number[] = [];
  const cols: number[] = [];

  const warm = new THREE.Color('#ffd2a8');
  const cool = new THREE.Color('#8fd9ff');
  const white = new THREE.Color('#ffffff');

  for (let p = 0; p < PETALS; p++) {
    const a0 = (p / PETALS) * Math.PI * 2;
    for (let f = 0; f < FILAMENTS; f++) {
      const v = (f - (FILAMENTS - 1) / 2) / ((FILAMENTS - 1) / 2); // -1..1 across the petal
      const tint = p % 5 === 0 ? warm : cool;
      const jitter = Math.sin(p * 3.1 + f * 1.7) * 0.03;

      let prev: THREE.Vector3 | null = null;
      for (let s = 0; s <= STEPS; s++) {
        const u = s / STEPS;
        const r = 2.05 * Math.pow(u, 0.78);
        const halfWidth = 0.86 * Math.pow(u, 0.86);
        const lat = (v + jitter) * halfWidth;
        const cup = 0.46 * v * v * u;
        const angle = a0 + u * 0.34;
        const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const lateral = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
        const pos = radial.multiplyScalar(r).add(lateral.multiplyScalar(lat));
        pos.y = 0.95 * Math.pow(u, 1.75) + 0.5 * Math.sin(u * Math.PI) - cup + 0.1 * Math.abs(v) * u;
        pos.y -= 0.5;
        if (prev) {
          pts.push(prev.x, prev.y, prev.z, pos.x, pos.y, pos.z);
          const c1 = white.clone().lerp(tint, Math.min(1, u * 1.4));
          const c2 = white.clone().lerp(tint, Math.min(1, (u + 0.02) * 1.4));
          cols.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
        }
        prev = pos;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return geo;
}

function buildDust() {
  const n = 900;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 2.6 + Math.random() * 3.4;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.7;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
}

function ThreeStage({ opts, onFps }: { opts: Opts; onFps: (n: number) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const spinRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(1.1, 2.4, 5.4);
    camera.lookAt(0, 0.55, 0);

    const group = new THREE.Group();
    group.position.y = 0.15;
    scene.add(group);
    spinRef.current = group;

    const geo = buildSculpture();
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sculpture = new THREE.LineSegments(geo, mat);
    group.add(sculpture);

    const inner = new THREE.LineSegments(geo.clone(), new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    inner.scale.setScalar(0.52);
    inner.rotation.y = 0.42;
    group.add(inner);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 32, 32),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }),
    );
    group.add(halo);

    const dustGeo = buildDust();
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: '#bcd9ff', size: 0.016, transparent: true, opacity: 0.34,
        blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
      }),
    );
    scene.add(dust);

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    composer.setSize(el.clientWidth, el.clientHeight);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(el.clientWidth, el.clientHeight), 0.78, 0.62, 0.34);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const pointer = { x: 0, y: 0 };
    const smooth = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    let pulse = 0;
    const onClick = () => { pulse = 1; };
    el.addEventListener('pointerdown', onClick);

    const onResize = () => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      composer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    let raf = 0;
    let last = performance.now();
    let fpsAcc = 0;
    let fpsN = 0;
    const clock = new THREE.Clock();

    const render = () => {
      const now = performance.now();
      const dt = Math.min(64, now - last);
      last = now;
      fpsAcc += 1000 / Math.max(1, dt);
      fpsN += 1;
      if (fpsN >= 24) { onFps(Math.round(fpsAcc / fpsN)); fpsAcc = 0; fpsN = 0; }

      const t = clock.getElapsedTime();
      const o = optsRef.current;
      smooth.x += (pointer.x - smooth.x) * 0.05;
      smooth.y += (pointer.y - smooth.y) * 0.05;

      if (o.spin && !reduce) {
        group.rotation.y = t * 0.16 + smooth.x * 0.28;
        group.rotation.x = 0.1 + Math.sin(t * 0.24) * 0.04 + smooth.y * 0.1;
      } else {
        group.rotation.y = smooth.x * 0.3;
        group.rotation.x = -0.06 + smooth.y * 0.18;
      }
      group.position.y = 0.15 + Math.sin(t * 0.5) * 0.045;
      halo.scale.setScalar(1 + Math.sin(t * 1.6) * 0.06);
      halo.position.y = 0.0;
      dust.visible = o.dust;
      dust.rotation.y = -t * 0.02;

      pulse *= 0.94;
      bloom.strength = o.bloom + pulse * 1.5;

      composer.render();
      raf = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerdown', onClick);
      geo.dispose(); mat.dispose(); dustGeo.dispose();
      (dust.material as THREE.Material).dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          Array.isArray(m) ? m.forEach((x) => x.dispose()) : m.dispose();
        }
      });
      composer.dispose();
      renderer.dispose();
      el.innerHTML = '';
      spinRef.current = null;
    };
  }, [onFps]);

  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}

export function ThreePage() {
  const [bloom, setBloom] = useState(0.78);
  const [spin, setSpin] = useState(true);
  const [dust, setDust] = useState(true);
  const [fps, setFps] = useState(60);
  const [waveSpeed, setWaveSpeed] = useState(1);
  const [waveAmp, setWaveAmp] = useState(1);
  const [chroma, setChroma] = useState(1);
  const [shape, setShape] = useState<0 | 1 | 2>(1);
  const [globeSpeed, setGlobeSpeed] = useState(1);
  const [globeDensity, setGlobeDensity] = useState(0.86);

  return (
    <ExhibitFrame
      index="02"
      title="三维"
      latin="Three.js"
      lead="五个舞台，全部实时：丝线光刻花、粒子潮汐、棱镜隧道、点云塑形、全球航线。拖动或滚动，它们才会开始动。"
      meta={[{ k: '丝线', v: `${PETALS * FILAMENTS}` }, { k: '顶点', v: `${PETALS * FILAMENTS * STEPS * 2}` }, { k: '渲染', v: 'WebGL 2' }]}
      hud={<><span>FPS <b>{fps}</b></span><span>BLOOM <b>{bloom.toFixed(2)}</b></span><span>DPR <b>{Math.min(window.devicePixelRatio, 1.6).toFixed(1)}</b></span></>}
      split={<><b>光刻花</b>参数化丝线 + 泛光后处理，无任何贴图。</>}
      stage={<ThreeStage opts={{ bloom, spin, dust }} onFps={setFps} />}
      extra={
        <div className="th-wrap">
          <div className="th-chapter wrap">
            <span className="th-chapter__no">02 — 05</span>
            <h2 className="th-chapter__t">另外四个舞台</h2>
            <p className="th-chapter__d">都是零贴图、零模型：一块画布只做一件事，滚到眼前才开始运行。</p>
          </div>

          <div className="th-row wrap">
            <section className="th-block">
              <header className="th-head">
                <span className="th-head__t">粒子潮汐</span>
                <span className="th-head__m">22,000 点 · 顶点位移</span>
              </header>
              <div className="th-stage"><WaveStage speed={waveSpeed} amp={waveAmp} /></div>
              <div className="th-ctrl">
                <span className="th-ctrl__k">波速</span>
                {[0.5, 1, 1.8].map((v) => (
                  <button key={v} className="th-chip" data-on={waveSpeed === v} onClick={() => setWaveSpeed(v)}>{v}×</button>
                ))}
                <span className="th-ctrl__k">振幅</span>
                {[0.5, 1, 1.7].map((v) => (
                  <button key={v} className="th-chip" data-on={waveAmp === v} onClick={() => setWaveAmp(v)}>{v}</button>
                ))}
                <span className="th-hint">移动指针 → 涟漪</span>
              </div>
            </section>

            <section className="th-block">
              <header className="th-head">
                <span className="th-head__t">棱镜隧道</span>
                <span className="th-head__m">全屏片元着色 · 无色散几何</span>
              </header>
              <div className="th-stage"><TunnelStage chroma={chroma} /></div>
              <div className="th-ctrl">
                <span className="th-ctrl__k">色散</span>
                {[0, 1, 2.4].map((v) => (
                  <button key={v} className="th-chip" data-on={chroma === v} onClick={() => setChroma(v)}>{v === 0 ? '关' : v === 1 ? '弱' : '强'}</button>
                ))}
                <span className="th-hint">移动指针 → 视差</span>
              </div>
            </section>
          </div>

          <div className="th-row th-row--tall wrap">
            <section className="th-block">
              <header className="th-head">
                <span className="th-head__t">点云塑形</span>
                <span className="th-head__m">14,000 点 · 三态变形</span>
              </header>
              <div className="th-stage th-stage--tall"><MorphStage shape={shape} /></div>
              <div className="th-ctrl">
                <span className="th-ctrl__k">形态</span>
                {[
                  ['球', 0],
                  ['环结', 1],
                  ['立方', 2],
                ].map(([l, v]) => (
                  <button key={l as string} className="th-chip" data-on={shape === v} onClick={() => setShape(v as 0 | 1 | 2)}>{l as string}</button>
                ))}
                <span className="th-hint">在画布上左右拖动 → 旋转</span>
              </div>
            </section>

            <section className="th-block th-block--globe">
              <header className="th-head">
                <span className="th-head__t">全球航线</span>
                <span className="th-head__m">{GLOBE_TOTAL.cities} 座城市 · {GLOBE_TOTAL.arcs} 条航线 · 夜地球</span>
              </header>
              <div className="th-stage th-stage--tall">
                <GlobeStage density={globeDensity} speed={globeSpeed} />
                <div className="globe-tip">拖动旋转 · 滚轮缩放</div>
              </div>

              <div className="globe-bar">
                <label className="globe-ctl">
                  <span className="globe-ctl__k">连线密度</span>
                  <input
                    className="globe-range"
                    type="range"
                    min={10}
                    max={100}
                    step={1}
                    value={Math.round(globeDensity * 100)}
                    onChange={(e) => setGlobeDensity(Number(e.target.value) / 100)}
                    aria-label="连线密度"
                  />
                  <b className="globe-ctl__v">{Math.round(globeDensity * 100)}%</b>
                </label>

                <div className="globe-stats">
                  <span><b>{Math.max(6, Math.round(6 + globeDensity * (GLOBE_TOTAL.arcs - 6)))}</b> 条连线</span>
                  <span><b>{Math.max(10, Math.round(10 + globeDensity * (GLOBE_TOTAL.cities - 10)))}</b> 个节点</span>
                </div>

                <label className="globe-ctl">
                  <span className="globe-ctl__k">脉冲速度</span>
                  <input
                    className="globe-range"
                    type="range"
                    min={0.2}
                    max={3}
                    step={0.1}
                    value={globeSpeed}
                    onChange={(e) => setGlobeSpeed(Number(e.target.value))}
                    aria-label="脉冲速度"
                  />
                  <b className="globe-ctl__v">{globeSpeed.toFixed(1)}×</b>
                </label>

                <button
                  className="globe-reset"
                  onClick={() => {
                    setGlobeDensity(0.86);
                    setGlobeSpeed(1);
                  }}
                >
                  重置默认
                </button>
              </div>
            </section>
          </div>
        </div>
      }
      dock={
        <>
          <button className="ex-btn" data-on={spin} onClick={() => setSpin((v) => !v)}>自动旋转</button>
          <span className="ex-dock__label">泛光</span>
          {[['弱', 0.45], ['中', 0.78], ['强', 1.35]].map(([l, v]) => (
            <button key={l as string} className="ex-btn" data-on={bloom === (v as number)} onClick={() => setBloom(v as number)}>{l as string}</button>
          ))}
          <button className="ex-btn" data-on={dust} onClick={() => setDust((v) => !v)}>尘埃</button>
        </>
      }
      notes={[
        { k: 'GEOMETRY', t: '参数化花瓣', d: '极坐标曲线叠加扭转，九片花瓣共 63 条丝线，一次生成，不加载模型。' },
        { k: 'POST', t: '泛光后处理', d: 'UnrealBloom 提取高亮区域再模糊叠加，光才有重量。' },
        { k: 'VERTEX', t: '潮汐在 GPU 上算', d: '22,000 个点的位移全在顶点着色器里完成，CPU 每帧只更新一个时间。' },
        { k: 'FRAGMENT', t: '隧道没有几何体', d: '整块画面是一个片元着色器：极坐标 + 噪声 + 色散偏移。' },
        { k: 'MORPH', t: '点云三态插值', d: '每个点带三组坐标，球 / 环结 / 立方之间用一次 mix 完成变形。' },
        { k: 'ORBIT', t: '航线是大圆弧', d: '两城之间抬起控制点画二次贝塞尔；再用贴球面的窄带渲染——WebGL 线宽恒为 1px，只有条带才能发光。' },
        { k: 'IDLE', t: '离屏即停', d: '每个舞台用 IntersectionObserver 自查，滚出视口就停掉 requestAnimationFrame。' },
        { k: 'INPUT', t: '指针与拖拽', d: '视差、涟漪、旋转都来自同一个指针向量，阻尼不同，手感才不一样。' },
      ]}
    />
  );
}