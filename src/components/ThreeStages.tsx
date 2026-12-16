import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ─────────────────────────────────────────────────────────────
   三个补充舞台：粒子潮汐 / 旋度流丝 / 点云塑形
   都只看自己那一块视口，滚出屏幕就停渲染。
   ───────────────────────────────────────────────────────────── */

export function useStage(init: (el: HTMLDivElement) => (() => void) | void, deps: unknown[]) {
  const host = useRef<HTMLDivElement>(null);
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let visible = true;
    let started = false;

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        start();
      },
      { rootMargin: '120px' },
    );
    io.observe(el);

    function start() {
      if (started || !visible || !host.current) return;
      started = true;
      const fn = init(host.current);
      cleanup.current = typeof fn === 'function' ? fn : null;
    }

    return () => {
      io.disconnect();
      cleanup.current?.();
      cleanup.current = null;
      if (el) el.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return host;
}

export function baseRenderer(el: HTMLElement, dpr = 1.4) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, dpr));
  renderer.setSize(el.clientWidth, el.clientHeight);
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);
  return renderer;
}

/* ── 1. 粒子潮汐 ───────────────────────────────────────────── */

const waveVert = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  uniform vec2 uPointer;
  attribute float aSeed;
  varying float vH;
  varying float vFade;

  void main() {
    vec3 p = position;
    float t = uTime;

    float swell = sin(p.x * 0.55 + t * 0.9 + aSeed * 0.6) * 0.42;
    swell += sin(p.z * 0.72 - t * 0.62 + aSeed * 1.7) * 0.3;
    swell += sin(length(p.xz) * 0.85 - t * 1.5) * 0.22;

    // pointer ripple
    vec2 d = p.xz - uPointer;
    float dist = length(d);
    swell += exp(-dist * 0.55) * sin(dist * 3.4 - t * 3.2) * 0.55;

    p.y = swell * uAmp;
    vH = swell;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist2 = -mv.z;
    vFade = smoothstep(38.0, 6.0, dist2) * smoothstep(0.0, 4.0, dist2);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.1 + max(swell, 0.0) * 4.2) * (34.0 / max(dist2, 1.0));
  }
`;

const waveFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  varying float vH;
  varying float vFade;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.06, d);
    vec3 c = mix(uLow, uHigh, clamp(vH * 0.7 + 0.45, 0.0, 1.0));
    gl_FragColor = vec4(c, a * vFade * 0.9);
  }
`;

export function WaveStage({ speed, amp }: { speed: number; amp: number }) {
  const params = useRef({ speed, amp });
  params.current = { speed, amp };

  const host = useStage((el) => {
    const renderer = baseRenderer(el);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, el.clientWidth / el.clientHeight, 0.1, 200);
    camera.position.set(0, 7.6, 13.5);
    camera.lookAt(0, -0.6, 0);

    const COUNT_X = 156;
    const COUNT_Z = 96;
    const total = COUNT_X * COUNT_Z;
    const pos = new Float32Array(total * 3);
    const seed = new Float32Array(total);
    let i = 0;
    for (let x = 0; x < COUNT_X; x++) {
      for (let z = 0; z < COUNT_Z; z++) {
        pos[i * 3] = (x / (COUNT_X - 1) - 0.5) * 34;
        pos[i * 3 + 1] = 0;
        pos[i * 3 + 2] = (z / (COUNT_Z - 1) - 0.5) * 21;
        seed[i] = Math.sin(x * 12.9898 + z * 78.233) * 0.5 + 0.5;
        i++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

    const uniforms = {
      uTime: { value: 0 },
      uAmp: { value: 1 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uLow: { value: new THREE.Color('#0a2a3a') },
      uHigh: { value: new THREE.Color('#bfe9ff') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: waveVert,
      fragmentShader: waveFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);

    const ptr = new THREE.Vector2(0, 0);
    const target = new THREE.Vector2(0, 0);
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width - 0.5) * 26;
      target.y = ((e.clientY - r.top) / r.height - 0.5) * 16;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    let raf = 0;
    let visible = true;
    const clock = new THREE.Clock();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;
      const t = clock.getElapsedTime();
      ptr.lerp(target, 0.06);
      uniforms.uTime.value = t * params.current.speed;
      uniforms.uAmp.value += (params.current.amp - uniforms.uAmp.value) * 0.08;
      uniforms.uPointer.value.copy(ptr);
      camera.position.x = ptr.x * 0.22;
      camera.position.y = 7.6 + ptr.y * 0.06;
      camera.lookAt(ptr.x * 0.1, -0.6, 0);
      renderer.render(scene, camera);
    };
    render();

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      geo.dispose(); mat.dispose(); renderer.dispose();
    };
  }, []);

  return <div ref={host} className="th-canvas" />;
}

/* ── 2. 旋度流丝：三维矢量场光丝 + 泛光后处理 ───────────────── */

function evalFlowField(
  x: number,
  y: number,
  z: number,
  t: number,
  mode: 0 | 1 | 2,
  out: [number, number, number],
) {
  if (mode === 0) {
    // 3D Beltrami / ABC 旋度流 + 球域软束缚
    const k = 1.25;
    const ph = t * 0.28;
    const ph2 = t * 0.19;
    let vx = 0.85 * Math.sin(k * z + ph) + 0.65 * Math.cos(k * y + ph2) + 0.34 * Math.sin(2.05 * y - ph);
    let vy = 0.85 * Math.sin(k * x + ph) + 0.65 * Math.cos(k * z + ph2) + 0.34 * Math.sin(2.05 * z + ph);
    let vz = 0.85 * Math.sin(k * y + ph) + 0.65 * Math.cos(k * x + ph2) + 0.34 * Math.sin(2.05 * x - ph);
    vx += -z * 0.24;
    vz += x * 0.24;
    const r = Math.hypot(x, y, z);
    if (r > 1.72) {
      const pull = (r - 1.72) * 1.15 / r;
      vx -= x * pull;
      vy -= y * pull;
      vz -= z * pull;
    }
    out[0] = vx;
    out[1] = vy;
    out[2] = vz;
    return;
  }

  if (mode === 1) {
    // Aizawa 奇异吸引子（三维环面苹果结）
    const ax = x / 1.45;
    const ay = z / 1.45;
    const az = y / 1.45 + 0.72;
    const a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, f = 0.1;
    let vx = ((az - b) * ax - d * ay) * 0.48;
    let vz = (d * ax + (az - b) * ay) * 0.48;
    let vy = (c + a * az - (az * az * az) / 3 - (ax * ax + ay * ay) * (1 + e * az) + f * az * ax * ax * ax) * 0.48;
    const r = Math.hypot(x, y, z);
    if (r > 2.8) {
      const pull = (r - 2.8) * 1.4 / r;
      vx -= x * pull;
      vy -= y * pull;
      vz -= z * pull;
    }
    out[0] = vx;
    out[1] = vy;
    out[2] = vz;
    return;
  }

  // 磁偶极环面螺旋涡旋
  const R0 = 1.42;
  const r0 = 0.62;
  const rXZ = Math.max(0.16, Math.hypot(x, z));
  const nx = x / rXZ;
  const nz = z / rXZ;
  const dr = rXZ - R0;
  const tubeR = Math.max(0.12, Math.hypot(dr, y));
  const wave = 1 + 0.28 * Math.sin(Math.atan2(z, x) * 3 - t * 0.9);
  const tor = 1.18 * wave;
  const pol = 1.38;
  const pull = -(tubeR - r0) * 1.25 / tubeR;

  out[0] = -nz * tor + nx * (-y / tubeR) * pol + dr * nx * pull;
  out[1] = (dr / tubeR) * pol + y * pull;
  out[2] = nx * tor + nz * (-y / tubeR) * pol + dr * nz * pull;
}

const HEAD_VERT = /* glsl */ `
  attribute vec3 aColor;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = 18.0 / max(-mv.z, 1.0);
  }
`;

const HEAD_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor * (0.9 + core * 0.8), core * core);
  }
`;

export function FlowStage({ speed, mode }: { speed: number; mode: 0 | 1 | 2 }) {
  const params = useRef({ speed, mode });
  params.current = { speed, mode };

  const host = useStage((el) => {
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0.4, 5.4);
    camera.lookAt(0, 0, 0);

    const group = new THREE.Group();
    scene.add(group);

    const TRAILS = 220;
    const LEN = 48; // 每条轨迹的节点数
    const SEGS = LEN - 1;

    // 每条丝线的历史点缓冲: TRAILS * LEN * 3，以及生命周期 age / life
    const history = new Float32Array(TRAILS * LEN * 3);
    const ages = new Float32Array(TRAILS);
    const lives = new Float32Array(TRAILS);
    const vel: [number, number, number] = [0, 0, 0];

    const spawnTrail = (i: number, staggeredAge: boolean) => {
      const u = Math.random();
      const v = Math.random();
      const th = u * Math.PI * 2;
      const ph = Math.acos(2 * v - 1);
      const r = 0.55 + Math.random() * 1.45;
      const sx = r * Math.sin(ph) * Math.cos(th);
      const sy = r * Math.cos(ph);
      const sz = r * Math.sin(ph) * Math.sin(th);
      const base = i * LEN * 3;
      for (let s = 0; s < LEN; s++) {
        const idx = base + s * 3;
        history[idx] = sx;
        history[idx + 1] = sy;
        history[idx + 2] = sz;
      }
      lives[i] = 2.6 + Math.random() * 2.2;
      ages[i] = staggeredAge ? Math.random() * lives[i] : 0;
    };

    const stepTrail = (i: number, simT: number, adv: number) => {
      const base = i * LEN * 3;
      for (let s = 0; s < SEGS; s++) {
        const dst = base + s * 3;
        const src = dst + 3;
        history[dst] = history[src];
        history[dst + 1] = history[src + 1];
        history[dst + 2] = history[src + 2];
      }
      const head = base + SEGS * 3;
      let hx = history[head];
      let hy = history[head + 1];
      let hz = history[head + 2];
      evalFlowField(hx, hy, hz, simT, params.current.mode, vel);
      hx += vel[0] * adv;
      hy += vel[1] * adv;
      hz += vel[2] * adv;
      if (!Number.isFinite(hx + hy + hz) || Math.hypot(hx, hy, hz) > 4.2) {
        spawnTrail(i, false);
      } else {
        history[head] = hx;
        history[head + 1] = hy;
        history[head + 2] = hz;
      }
    };

    for (let i = 0; i < TRAILS; i++) spawnTrail(i, true);

    // 预热 56 步，首帧即呈现舒展均匀的立体流丝
    for (let step = 0; step < 56; step++) {
      const simT = step * 0.015;
      for (let i = 0; i < TRAILS; i++) stepTrail(i, simT, 0.016);
    }

    const linePos = new Float32Array(TRAILS * SEGS * 2 * 3);
    const lineCol = new Float32Array(TRAILS * SEGS * 2 * 3);
    const baseLineCol = new Float32Array(TRAILS * SEGS * 2 * 3);
    const headPos = new Float32Array(TRAILS * 3);
    const headCol = new Float32Array(TRAILS * 3);
    const baseHeadCol = new Float32Array(TRAILS * 3);

    const deepCool = new THREE.Color('#061d33');
    const midCool = new THREE.Color('#66ccff');
    const deepWarm = new THREE.Color('#381a0c');
    const midWarm = new THREE.Color('#ffd2a8');
    const white = new THREE.Color('#ffffff');
    const tmp = new THREE.Color();

    for (let i = 0; i < TRAILS; i++) {
      const isWarm = i % 5 === 0;
      const deep = isWarm ? deepWarm : deepCool;
      const mid = isWarm ? midWarm : midCool;

      for (let s = 0; s < SEGS; s++) {
        const u0 = s / SEGS;
        const u1 = (s + 1) / SEGS;
        const o = (i * SEGS + s) * 6;

        for (let k = 0; k < 2; k++) {
          const u = k === 0 ? u0 : u1;
          const fade = Math.pow(u, 1.65);
          if (u < 0.76) {
            tmp.copy(deep).lerp(mid, u / 0.76);
          } else {
            tmp.copy(mid).lerp(white, (u - 0.76) / 0.24);
          }
          baseLineCol[o + k * 3] = tmp.r * fade;
          baseLineCol[o + k * 3 + 1] = tmp.g * fade;
          baseLineCol[o + k * 3 + 2] = tmp.b * fade;
        }
      }

      baseHeadCol[i * 3] = isWarm ? 1.0 : 0.85;
      baseHeadCol[i * 3 + 1] = isWarm ? 0.9 : 0.96;
      baseHeadCol[i * 3 + 2] = isWarm ? 0.78 : 1.0;
    }

    const syncGeometry = () => {
      for (let i = 0; i < TRAILS; i++) {
        const lifeT = ages[i] / lives[i];
        // 出生淡入、临近重生淡出，避免突兀闪现或汇成亮斑
        const env = Math.min(1, lifeT * 4.2) * Math.min(1, (1 - lifeT) * 3.2);
        const base = i * LEN * 3;
        for (let s = 0; s < SEGS; s++) {
          const h0 = base + s * 3;
          const h1 = h0 + 3;
          const o = (i * SEGS + s) * 6;
          linePos[o] = history[h0];
          linePos[o + 1] = history[h0 + 1];
          linePos[o + 2] = history[h0 + 2];
          linePos[o + 3] = history[h1];
          linePos[o + 4] = history[h1 + 1];
          linePos[o + 5] = history[h1 + 2];

          for (let c = 0; c < 6; c++) lineCol[o + c] = baseLineCol[o + c] * env;
        }
        const head = base + SEGS * 3;
        headPos[i * 3] = history[head];
        headPos[i * 3 + 1] = history[head + 1];
        headPos[i * 3 + 2] = history[head + 2];
        headCol[i * 3] = baseHeadCol[i * 3] * env;
        headCol[i * 3 + 1] = baseHeadCol[i * 3 + 1] * env;
        headCol[i * 3 + 2] = baseHeadCol[i * 3 + 2] * env;
      }
    };
    syncGeometry();

    const lineGeo = new THREE.BufferGeometry();
    const linePosAttr = new THREE.BufferAttribute(linePos, 3);
    linePosAttr.setUsage(THREE.DynamicDrawUsage);
    const lineColAttr = new THREE.BufferAttribute(lineCol, 3);
    lineColAttr.setUsage(THREE.DynamicDrawUsage);
    lineGeo.setAttribute('position', linePosAttr);
    lineGeo.setAttribute('color', lineColAttr);

    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    group.add(lines);

    const headGeo = new THREE.BufferGeometry();
    const headPosAttr = new THREE.BufferAttribute(headPos, 3);
    headPosAttr.setUsage(THREE.DynamicDrawUsage);
    const headColAttr = new THREE.BufferAttribute(headCol, 3);
    headColAttr.setUsage(THREE.DynamicDrawUsage);
    headGeo.setAttribute('position', headPosAttr);
    headGeo.setAttribute('aColor', headColAttr);

    const headMat = new THREE.ShaderMaterial({
      vertexShader: HEAD_VERT,
      fragmentShader: HEAD_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const heads = new THREE.Points(headGeo, headMat);
    group.add(heads);

    // 远景微尘
    const DUST = 420;
    const dustArr = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) {
      const r = 2.2 + Math.random() * 2.8;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      dustArr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      dustArr[i * 3 + 1] = r * Math.cos(ph) * 0.78;
      dustArr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustArr, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#9fd8ff',
      size: 0.018,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    composer.setSize(el.clientWidth, el.clientHeight);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(el.clientWidth, el.clientHeight),
      0.72,
      0.56,
      0.22,
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    let yaw = 0.25;
    let pitch = 0.14;
    let yawVel = 0;
    let pulse = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      yawVel = 0;
      el.style.cursor = 'grabbing';
    };
    const onUp = () => {
      if (dragging && !moved) pulse = 1;
      dragging = false;
      el.style.cursor = 'grab';
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      yaw += dx * 0.007;
      yawVel = dx * 0.002;
      pitch = Math.max(-0.85, Math.min(0.85, pitch + dy * 0.005));
      lastX = e.clientX;
      lastY = e.clientY;
    };

    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });

    let raf = 0;
    let visible = true;
    const clock = new THREE.Clock();
    let simTime = 1.04;
    let speedSmooth = 1;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;

      const rawDt = Math.min(0.04, clock.getDelta());
      speedSmooth += (params.current.speed - speedSmooth) * 0.08;
      pulse *= 0.94;

      const stepDt = rawDt * (1.25 * speedSmooth + pulse * 1.4);
      simTime += stepDt;
      const adv = Math.min(0.022, stepDt * 0.72);

      for (let i = 0; i < TRAILS; i++) {
        ages[i] += rawDt * (0.7 + speedSmooth * 0.45);
        if (ages[i] >= lives[i]) {
          spawnTrail(i, false);
        } else {
          stepTrail(i, simTime, adv);
          stepTrail(i, simTime + stepDt * 0.5, adv);
        }
      }

      syncGeometry();
      linePosAttr.needsUpdate = true;
      lineColAttr.needsUpdate = true;
      headPosAttr.needsUpdate = true;
      headColAttr.needsUpdate = true;

      if (!dragging) {
        yaw += yawVel + rawDt * 0.14;
        yawVel *= 0.94;
      }
      group.rotation.y = yaw;
      group.rotation.x = pitch;
      dust.rotation.y = -simTime * 0.03;
      bloom.strength = 0.72 + pulse * 1.05;

      composer.render();
    };
    render();

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      composer.setSize(el.clientWidth, el.clientHeight);
      bloom.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      lineGeo.dispose();
      lineMat.dispose();
      headGeo.dispose();
      headMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  return <div ref={host} className="th-canvas" />;
}

/* ── 3. 点云塑形 ───────────────────────────────────────────── */

const morphVert = /* glsl */ `
  uniform float uTime;
  uniform float uMix;
  uniform float uSize;
  attribute vec3 aB;
  attribute vec3 aC;
  attribute float aSeed;
  varying float vMix;
  varying float vSeed;

  void main() {
    vSeed = aSeed;
    float m = clamp(uMix, 0.0, 2.0);
    vec3 p = position;
    if (m < 1.0) p = mix(position, aB, smoothstep(0.0, 1.0, m));
    else p = mix(aB, aC, smoothstep(0.0, 1.0, m - 1.0));

    float pulse = 0.5 + 0.5 * sin(uTime * 1.4 + aSeed * 6.28);
    p *= 1.0 + pulse * 0.012;

    vMix = m;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (26.0 / max(-mv.z, 1.0)) * (0.75 + aSeed * 0.6);
  }
`;

const morphFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uA;
  uniform vec3 uB;
  varying float vMix;
  varying float vSeed;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    vec3 c = vMix < 1.0 ? mix(uA, uB, vMix) : mix(uB, uA, vMix - 1.0);
    c = mix(c, vec3(0.62, 0.82, 1.0), vSeed * 0.45);
    gl_FragColor = vec4(c, a * (0.6 + vSeed * 0.4));
  }
`;

function sampleSphere(n: number, out: Float32Array) {
  for (let i = 0; i < n; i++) {
    const u = Math.random(), v = Math.random();
    const th = 2 * Math.PI * u;
    const ph = Math.acos(2 * v - 1);
    const r = 2.1;
    out[i * 3] = r * Math.sin(ph) * Math.cos(th);
    out[i * 3 + 1] = r * Math.cos(ph);
    out[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
}

function sampleKnot(n: number, out: Float32Array) {
  // a tube around a (2,3) torus knot so it reads as a volume, not a wire
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 * 3;
    const p = 2, q = 3;
    const r = 1.15 + Math.cos(q * t) * 0.46;
    const cx = r * Math.cos(p * t);
    const cy = r * Math.sin(p * t);
    const cz = Math.sin(q * t) * 0.95;

    // random point inside a small sphere around the curve
    const u = Math.random(), v = Math.random();
    const th = 2 * Math.PI * u;
    const ph = Math.acos(2 * v - 1);
    const rad = 0.3 * Math.cbrt(Math.random());
    out[i * 3] = cx + rad * Math.sin(ph) * Math.cos(th);
    out[i * 3 + 1] = cy + rad * Math.cos(ph);
    out[i * 3 + 2] = cz + rad * Math.sin(ph) * Math.sin(th);
  }
}

function sampleCube(n: number, out: Float32Array) {
  for (let i = 0; i < n; i++) {
    // hollow shell so the form reads as a wireframe-ish volume
    const face = i % 6;
    const a = Math.random() * 2 - 1;
    const b = Math.random() * 2 - 1;
    const s = 1.72;
    const wobble = 1 + (Math.random() - 0.5) * 0.03;
    const v = [
      [s, a * s, b * s],
      [-s, a * s, b * s],
      [a * s, s, b * s],
      [a * s, -s, b * s],
      [a * s, b * s, s],
      [a * s, b * s, -s],
    ][face];
    out[i * 3] = v[0] * wobble;
    out[i * 3 + 1] = v[1] * wobble;
    out[i * 3 + 2] = v[2] * wobble;
  }
}

export function MorphStage({ shape }: { shape: 0 | 1 | 2 }) {
  const target = useRef(shape);
  target.current = shape;

  const host = useStage((el) => {
    const renderer = baseRenderer(el);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 1.0, 6.4);
    camera.lookAt(0, 0, 0);

    const COUNT = 14000;
    const a = new Float32Array(COUNT * 3);
    const b = new Float32Array(COUNT * 3);
    const c = new Float32Array(COUNT * 3);
    sampleSphere(COUNT, a);
    sampleKnot(COUNT, b);
    sampleCube(COUNT, c);

    const seeds = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) seeds[i] = Math.random();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    geo.setAttribute('aB', new THREE.BufferAttribute(b, 3));
    geo.setAttribute('aC', new THREE.BufferAttribute(c, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const uniforms = {
      uTime: { value: 0 },
      uMix: { value: 0 },
      uSize: { value: 1.5 },
      uA: { value: new THREE.Color('#8fd9ff') },
      uB: { value: new THREE.Color('#ffffff') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: morphVert,
      fragmentShader: morphFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cloud = new THREE.Points(geo, mat);
    scene.add(cloud);

    let drag = 0;
    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; };
    const onUp = () => { dragging = false; };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      drag += (e.clientX - lastX) * 0.006;
      lastX = e.clientX;
    };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });

    let raf = 0;
    let visible = true;
    const clock = new THREE.Clock();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;
      const t = clock.getElapsedTime();
      uniforms.uTime.value = t;
      uniforms.uMix.value += (target.current - uniforms.uMix.value) * 0.045;
      cloud.rotation.y = drag + t * 0.16;
      cloud.rotation.x = Math.sin(t * 0.3) * 0.16;
      renderer.render(scene, camera);
    };
    render();

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      geo.dispose(); mat.dispose(); renderer.dispose();
    };
  }, []);

  return <div ref={host} className="th-canvas" />;
}