import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ExhibitFrame } from '../components/ExhibitFrame';
import { WaveStage, FlowStage, MorphStage } from '../components/ThreeStages';
import { GlobeStage, GLOBE_TOTAL } from '../components/GlobeStage';
import '../styles/three.css';

type Opts = { bloom: number; spin: boolean; dust: boolean };

const PETALS = 12;
const FILAMENTS = 9;
const STEPS = 72;

const petalVert = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  attribute float aU;
  attribute float aPetal;
  varying vec3 vColor;
  varying float vU;
  varying float vPetal;

  void main() {
    vColor = color;
    vU = aU;
    vPetal = aPetal;

    vec3 p = position;
    // 花瓣呼吸起伏与轻微螺旋律动
    float breath = sin(uTime * 1.15 - aU * 3.4 + aPetal * 6.2831853) * 0.055 * aU;
    p.y += breath;
    p.xz *= 1.0 + sin(uTime * 0.85 - aU * 2.2) * 0.025 * aU + uPulse * 0.14 * aU;
    p.y -= uPulse * 0.12 * aU * aU;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const petalFrag = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uPulse;
  uniform float uWavePos;
  uniform float uOpacity;
  uniform float uPhase;
  varying vec3 vColor;
  varying float vU;
  varying float vPetal;

  void main() {
    // 从花心向瓣尖奔流的激光脉冲波
    float stream = pow(0.5 + 0.5 * sin(vU * 14.0 - uTime * 3.2 + vPetal * 6.2831853 + uPhase), 5.0);
    float rim = smoothstep(0.68, 1.0, vU) * 0.35;
    float shock = exp(-pow((vU - uWavePos) * 7.5, 2.0)) * uPulse * 2.2;
    float energy = 0.62 + stream * 0.95 + rim + shock;
    gl_FragColor = vec4(vColor * energy, uOpacity * (0.72 + stream * 0.28 + shock * 0.4));
  }
`;

const sparkVert = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  attribute float aSeed;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vec3 p = position;
    float lift = fract(aSeed + uTime * 0.055);
    p.y += (lift - 0.5) * 0.36 * step(0.5, aSeed);
    p.xz *= 1.0 + uPulse * 0.12 * aSeed;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + aSeed * 31.4);
    vAlpha = twinkle * (1.0 - smoothstep(0.8, 1.0, lift) * step(0.5, aSeed));
    gl_PointSize = (11.0 + aSeed * 10.0) * (1.0 + uPulse * 0.45) / max(-mv.z, 1.0);
  }
`;

const sparkFrag = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor * (0.9 + a * 0.6), a * a * vAlpha);
  }
`;

function petalPoint(a0: number, v: number, jitter: number, u: number, out: THREE.Vector3) {
  const r = 2.15 * Math.pow(u, 0.78);
  const halfWidth = 0.78 * Math.pow(u, 0.86);
  const lat = (v + jitter) * halfWidth;
  const cup = 0.48 * v * v * u;
  const angle = a0 + u * 0.36;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  out.set(
    cosA * r - sinA * lat,
    0.96 * Math.pow(u, 1.75) + 0.52 * Math.sin(u * Math.PI) - cup + 0.11 * Math.abs(v) * u - 0.46,
    sinA * r + cosA * lat,
  );
}

function buildSculpture() {
  const pts: number[] = [];
  const cols: number[] = [];
  const us: number[] = [];
  const petals: number[] = [];

  const warm = new THREE.Color('#ffd2a8');
  const cool = new THREE.Color('#8fd9ff');
  const white = new THREE.Color('#ffffff');
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const c1 = new THREE.Color();
  const c2 = new THREE.Color();

  const pushSeg = (a: THREE.Vector3, b: THREE.Vector3, u1: number, u2: number, pNorm: number, tint: THREE.Color) => {
    pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    c1.copy(white).lerp(tint, Math.min(1, u1 * 1.35));
    c2.copy(white).lerp(tint, Math.min(1, u2 * 1.35));
    cols.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
    us.push(u1, u2);
    petals.push(pNorm, pNorm);
  };

  for (let p = 0; p < PETALS; p++) {
    const a0 = (p / PETALS) * Math.PI * 2;
    const pNorm = p / PETALS;
    const tint = p % 4 === 0 ? warm : cool;

    // 纵向光刻丝线
    for (let f = 0; f < FILAMENTS; f++) {
      const v = (f - (FILAMENTS - 1) / 2) / ((FILAMENTS - 1) / 2);
      const jitter = Math.sin(p * 3.1 + f * 1.7) * 0.025;

      for (let s = 0; s <= STEPS; s++) {
        const u = s / STEPS;
        petalPoint(a0, v, jitter, u, pB);
        if (s > 0) pushSeg(pA, pB, (s - 1) / STEPS, u, pNorm, tint);
        pA.copy(pB);
      }
    }

    // 精刻横向等高弧线（勾勒花瓣轮廓与叶脉层次）
    for (const uRing of [0.46, 0.72, 0.94]) {
      for (let f = 0; f < FILAMENTS - 1; f++) {
        const v0 = (f - (FILAMENTS - 1) / 2) / ((FILAMENTS - 1) / 2);
        const v1 = (f + 1 - (FILAMENTS - 1) / 2) / ((FILAMENTS - 1) / 2);
        const j0 = Math.sin(p * 3.1 + f * 1.7) * 0.025;
        const j1 = Math.sin(p * 3.1 + (f + 1) * 1.7) * 0.025;
        petalPoint(a0, v0, j0, uRing, pA);
        petalPoint(a0, v1, j1, uRing, pB);
        pushSeg(pA, pB, uRing, uRing, pNorm, tint);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setAttribute('aU', new THREE.Float32BufferAttribute(us, 1));
  geo.setAttribute('aPetal', new THREE.Float32BufferAttribute(petals, 1));
  return geo;
}

function buildStamen() {
  // 斐波那契黄金角花蕊 + 花冠浮尘火花
  const CORE = 220;
  const SPORES = 260;
  const total = CORE + SPORES;
  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const seed = new Float32Array(total);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const warm = new THREE.Color('#ffd2a8');
  const cool = new THREE.Color('#9ee0ff');
  const tmp = new THREE.Color();

  for (let i = 0; i < CORE; i++) {
    const t = i / CORE;
    const r = 0.44 * Math.sqrt(t);
    const th = i * golden;
    pos[i * 3] = Math.cos(th) * r;
    pos[i * 3 + 1] = -0.38 + (1 - t) * 0.24 + Math.sin(t * 6) * 0.03;
    pos[i * 3 + 2] = Math.sin(th) * r;
    tmp.copy(warm).lerp(cool, t * 0.45);
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
    seed[i] = t * 0.49;
  }

  for (let j = 0; j < SPORES; j++) {
    const i = CORE + j;
    const a = Math.random() * Math.PI * 2;
    const r = 0.7 + Math.random() * 1.7;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = -0.15 + Math.random() * 1.25;
    pos[i * 3 + 2] = Math.sin(a) * r;
    tmp.copy(j % 3 === 0 ? warm : cool);
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
    seed[i] = 0.52 + Math.random() * 0.48;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  return geo;
}

function buildRing(radius: number, segs = 128) {
  const pts: number[] = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    pts.push(Math.cos(a0) * radius, 0, Math.sin(a0) * radius, Math.cos(a1) * radius, 0, Math.sin(a1) * radius);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

function buildDust() {
  const n = 960;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const cool = new THREE.Color('#bcd9ff');
  const warm = new THREE.Color('#ffe0bd');
  for (let i = 0; i < n; i++) {
    const r = 2.6 + Math.random() * 3.6;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.72;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const c = i % 6 === 0 ? warm : cool;
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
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
    renderer.toneMappingExposure = 1.14;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(1.05, 2.35, 5.45);
    camera.lookAt(0, 0.38, 0);

    const group = new THREE.Group();
    group.position.y = 0.22;
    scene.add(group);
    spinRef.current = group;

    const geo = buildSculpture();
    const outerUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uWavePos: { value: 0 },
      uOpacity: { value: 0.68 },
      uPhase: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: outerUniforms,
      vertexShader: petalVert,
      fragmentShader: petalFrag,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sculpture = new THREE.LineSegments(geo, mat);
    group.add(sculpture);

    const innerUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uWavePos: { value: 0 },
      uOpacity: { value: 0.44 },
      uPhase: { value: Math.PI },
    };
    const innerMat = new THREE.ShaderMaterial({
      uniforms: innerUniforms,
      vertexShader: petalVert,
      fragmentShader: petalFrag,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inner = new THREE.LineSegments(geo, innerMat);
    inner.scale.set(0.54, 0.64, 0.54);
    inner.position.y = 0.08;
    inner.rotation.y = Math.PI / PETALS;
    group.add(inner);

    const stamenGeo = buildStamen();
    const stamenUniforms = { uTime: { value: 0 }, uPulse: { value: 0 } };
    const stamenMat = new THREE.ShaderMaterial({
      uniforms: stamenUniforms,
      vertexShader: sparkVert,
      fragmentShader: sparkFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const stamen = new THREE.Points(stamenGeo, stamenMat);
    group.add(stamen);

    const ringGeo1 = buildRing(0.62);
    const ringMat1 = new THREE.LineBasicMaterial({ color: '#9ee0ff', transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring1 = new THREE.LineSegments(ringGeo1, ringMat1);
    ring1.position.y = -0.24;
    ring1.rotation.set(0.24, 0, 0.16);
    group.add(ring1);

    const ringGeo2 = buildRing(0.95);
    const ringMat2 = new THREE.LineBasicMaterial({ color: '#ffd2a8', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring2 = new THREE.LineSegments(ringGeo2, ringMat2);
    ring2.position.y = -0.18;
    ring2.rotation.set(-0.22, 0, -0.18);
    group.add(ring2);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 32, 32),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }),
    );
    halo.position.y = -0.26;
    group.add(halo);

    const dustGeo = buildDust();
    const dustUniforms = { uTime: { value: 0 }, uPulse: { value: 0 } };
    const dustMat = new THREE.ShaderMaterial({
      uniforms: dustUniforms,
      vertexShader: sparkVert,
      fragmentShader: sparkFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    composer.setSize(el.clientWidth, el.clientHeight);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(el.clientWidth, el.clientHeight), 0.78, 0.62, 0.3);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const pointer = { x: 0, y: 0 };
    const smooth = { x: 0, y: 0 };
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    let dragYaw = 0;
    let dragPitch = 0;
    let yawVel = 0;
    let pulse = 0;
    let wavePos = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      yawVel = 0;
      el.style.cursor = 'grabbing';
    };
    const onUp = () => {
      if (dragging && !moved) {
        pulse = 1;
        wavePos = 0;
      }
      dragging = false;
      el.style.cursor = 'grab';
    };
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      dragYaw += dx * 0.0065;
      yawVel = dx * 0.002;
      dragPitch = Math.max(-0.55, Math.min(0.45, dragPitch + dy * 0.0045));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });

    const onResize = () => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      composer.setSize(el.clientWidth, el.clientHeight);
      bloom.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    let last = performance.now();
    let fpsAcc = 0;
    let fpsN = 0;
    const clock = new THREE.Clock();

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;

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

      if (!dragging) {
        dragYaw += yawVel;
        yawVel *= 0.94;
      }

      if (o.spin && !reduce) {
        group.rotation.y = dragYaw + t * 0.16 + smooth.x * 0.24;
        group.rotation.x = dragPitch + 0.08 + Math.sin(t * 0.24) * 0.04 + smooth.y * 0.08;
        inner.rotation.y = Math.PI / PETALS - t * 0.12;
      } else {
        group.rotation.y = dragYaw + smooth.x * 0.26;
        group.rotation.x = dragPitch - 0.04 + smooth.y * 0.14;
      }

      group.position.y = 0.22 + Math.sin(t * 0.55) * 0.04;
      ring1.rotation.y = t * 0.28;
      ring2.rotation.y = -t * 0.22;
      halo.scale.setScalar(1 + Math.sin(t * 1.8) * 0.08 + pulse * 0.45);
      dust.visible = o.dust;
      dust.rotation.y = -t * 0.025;

      if (pulse > 0.004) {
        pulse *= 0.945;
        wavePos = Math.min(1.2, wavePos + (dt * 0.001) * 1.15);
      } else {
        pulse = 0;
      }

      outerUniforms.uTime.value = t;
      outerUniforms.uPulse.value = pulse;
      outerUniforms.uWavePos.value = wavePos;
      innerUniforms.uTime.value = t;
      innerUniforms.uPulse.value = pulse;
      innerUniforms.uWavePos.value = wavePos;
      stamenUniforms.uTime.value = t;
      stamenUniforms.uPulse.value = pulse;
      dustUniforms.uTime.value = t;
      dustUniforms.uPulse.value = pulse;

      bloom.strength = o.bloom + pulse * 1.35;

      composer.render();
    };
    render();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      geo.dispose();
      mat.dispose();
      innerMat.dispose();
      stamenGeo.dispose();
      stamenMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      halo.geometry.dispose();
      (halo.material as THREE.Material).dispose();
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
  const [flowSpeed, setFlowSpeed] = useState(1);
  const [flowMode, setFlowMode] = useState<0 | 1 | 2>(0);
  const [shape, setShape] = useState<0 | 1 | 2>(1);
  const [globeSpeed, setGlobeSpeed] = useState(1);
  const [globeDensity, setGlobeDensity] = useState(0.86);

  return (
    <ExhibitFrame
      index="02"
      title="三维"
      latin="Three.js"
      lead="五个舞台，全部实时：丝线光刻花、粒子潮汐、旋度流丝、点云塑形、全球航线。点击或拖动，它们才会回应。"
      meta={[{ k: '丝线', v: `${PETALS * FILAMENTS}` }, { k: '顶点', v: `${PETALS * (FILAMENTS * STEPS + 3 * (FILAMENTS - 1)) * 2}` }, { k: '渲染', v: 'WebGL 2' }]}
      hud={<><span>FPS <b>{fps}</b></span><span>BLOOM <b>{bloom.toFixed(2)}</b></span><span>DPR <b>{Math.min(window.devicePixelRatio, 1.6).toFixed(1)}</b></span></>}
      split={<><b>光刻花</b>流光着色器丝线 + 斐波那契花蕊 + 泛光后处理，点按花冠触发径向脉冲。</>}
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
                <span className="th-head__t">旋度流丝</span>
                <span className="th-head__m">220 条三维光丝 · 矢量场 / 泛光</span>
              </header>
              <div className="th-stage"><FlowStage speed={flowSpeed} mode={flowMode} /></div>
              <div className="th-ctrl">
                <span className="th-ctrl__k">流速</span>
                {[0.6, 1, 2].map((v) => (
                  <button key={v} className="th-chip" data-on={flowSpeed === v} onClick={() => setFlowSpeed(v)}>{v}×</button>
                ))}
                <span className="th-ctrl__k">流态</span>
                {([
                  ['旋度', 0],
                  ['吸引', 1],
                  ['涡旋', 2],
                ] as [string, 0 | 1 | 2][]).map(([l, v]) => (
                  <button key={l} className="th-chip" data-on={flowMode === v} onClick={() => setFlowMode(v)}>{l}</button>
                ))}
                <span className="th-hint">拖动旋转 · 点按 → 脉冲</span>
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
                <div className="globe-tip">拖动旋转 · 滚轮缩放 · 双击测距</div>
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
          {([['弱', 0.45], ['中', 0.78], ['强', 1.35]] as [string, number][]).map(([l, v]) => (
            <button key={l} className="ex-btn" data-on={bloom === v} onClick={() => setBloom(v)}>{l}</button>
          ))}
          <button className="ex-btn" data-on={dust} onClick={() => setDust((v) => !v)}>尘埃</button>
        </>
      }
      notes={[
        { k: 'GEOMETRY', t: '参数化光刻花', d: '12 片花瓣 108 条丝线叠加精刻叶脉弧，斐波那契花蕊与双环星轨围绕花心，点击触发径向脉冲波。' },
        { k: 'POST', t: '泛光后处理', d: 'UnrealBloom 提取高亮区域再模糊叠加，光才有重量。' },
        { k: 'VERTEX', t: '潮汐在 GPU 上算', d: '22,000 个点的位移全在顶点着色器里完成，CPU 每帧只更新一个时间。' },
        { k: 'FLOW', t: '矢量场流丝', d: '220 条轨迹在 Beltrami 旋度、Aizawa 吸引子与偶极涡旋里连续积分，尾部渐变消融并叠加泛光。' },
        { k: 'MORPH', t: '点云三态插值', d: '每个点带三组坐标，球 / 环结 / 立方之间用一次 mix 完成变形。' },
        { k: 'ORBIT', t: '航线是大圆弧', d: '两城之间抬起控制点画二次贝塞尔；再用贴球面的窄带渲染——WebGL 线宽恒为 1px，只有条带才能发光。' },
        { k: 'IDLE', t: '离屏即停', d: '每个舞台用 IntersectionObserver 自查，滚出视口就停掉 requestAnimationFrame。' },
        { k: 'INPUT', t: '指针与拖拽', d: '视差、涟漪、旋转都来自同一个指针向量，阻尼不同，手感才不一样。' },
      ]}
    />
  );
}
