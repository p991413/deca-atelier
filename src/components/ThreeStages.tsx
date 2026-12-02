import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/* ─────────────────────────────────────────────────────────────
   三个补充舞台：粒子潮汐 / 棱镜隧道 / 点云塑形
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

/* ── 2. 时光隧道：圆柱体内的光斑向纵深流动 ───────────────── */

const TUNNEL_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TUNNEL_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uDir;       // +1 迎面来，-1 往远处去
  uniform vec2 uPointer;
  uniform vec2 uRes;
  varying vec2 vUv;
  varying vec3 vPos;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    float aspect = uRes.x / max(uRes.y, 1.0);
    // 圆周方向 56 格，纵向 30 段；pointer 的横向位置让整条隧道轻微扭转
    float u = vUv.x * 56.0 + uPointer.x * 0.9;
    float v = vUv.y * 30.0 - uTime * uSpeed * 7.0 * uDir;

    vec2 cell = vec2(fract(u), fract(v));
    vec2 id = floor(vec2(u, v));
    float rnd = hash(id);

    // 每格里一颗光斑，大小随机；沿纵向拉长一点，像在流
    vec2 d = cell - 0.5;
    d.y *= 0.55;
    float spot = smoothstep(0.34, 0.02, length(d)) * step(0.35, rnd);

    // 亮度随距离衰减（远端收进黑里）
    float depth = vUv.y;
    float fade = smoothstep(0.0, 0.18, depth) * (1.0 - smoothstep(0.62, 1.0, depth));

    // 隧道的肋：每隔一段一圈细环 + 纵向导轨，给圆柱真实的结构感
    float rib = smoothstep(0.972, 1.0, abs(sin(vUv.y * 64.0))) * 0.22;
    float rail = smoothstep(0.988, 1.0, abs(sin(vUv.x * 6.2831853 * 6.0))) * 0.16;
    // 近处边缘压暗，让内壁有弧度
    float vign = smoothstep(1.0, 0.35, length(gl_FragCoord.xy / uRes - 0.5) * 1.35);

    vec3 cold = vec3(0.42, 0.80, 1.0);
    vec3 warm = vec3(1.0, 0.82, 0.62);
    vec3 tint = mix(cold, warm, rnd * 0.55);

    vec3 col = tint * spot * 1.5 + vec3(0.55, 0.80, 1.0) * (rib + rail);
    col += vec3(0.05, 0.15, 0.26) * (0.35 + 0.65 * (1.0 - depth));  // 内壁底色
    col *= fade * (0.35 + 0.65 * vign);

    // 中心一点远光
    vec2 c = gl_FragCoord.xy / uRes - 0.5;
    col += vec3(0.62, 0.86, 1.0) * exp(-dot(c * vec2(aspect, 1.0), c * vec2(aspect, 1.0)) * 42.0) * 0.42;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function TunnelStage({ speed }: { speed: number }) {
  const params = useRef({ speed });
  params.current = { speed };

  const host = useStage((el) => {
    const renderer = baseRenderer(el, 1.4);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(58, el.clientWidth / el.clientHeight, 0.1, 200);
    camera.position.set(0, 0, 0);

    const uniforms = {
      uTime: { value: 0 },
      uSpeed: { value: 1 },
      uDir: { value: 1 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uRes: { value: new THREE.Vector2(el.clientWidth, el.clientHeight) },
    };

    const geo = new THREE.CylinderGeometry(2.3, 2.3, 70, 64, 1, true);
    geo.rotateX(Math.PI / 2); // 轴沿 z；uv.y 沿长度
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: TUNNEL_VERT,
      fragmentShader: TUNNEL_FRAG,
      side: THREE.BackSide,
    });
    const tunnel = new THREE.Mesh(geo, mat);
    tunnel.position.z = -33; // 从相机身后一点点开始，一直伸到 -68
    scene.add(tunnel);

    // 指针：横向扭转 + 纵向决定流向
    const ptr = new THREE.Vector2(0, 0);
    const target = new THREE.Vector2(0, 0);
    let dirSmooth = 1;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.set(
        Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)),
        Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2)),
      );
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
      ptr.lerp(target, 0.05);

      // 纵向位置决定流向：上 → 迎面来，下 → 往远处去
      const wantDir = -ptr.y >= 0 ? 1 : -1;
      dirSmooth += (wantDir - dirSmooth) * 0.06;

      uniforms.uTime.value = t;
      uniforms.uSpeed.value += (params.current.speed - uniforms.uSpeed.value) * 0.08;
      uniforms.uDir.value = dirSmooth;
      uniforms.uPointer.value.copy(ptr);

      // 横向位置让隧道轻轻扭转，像在转向
      tunnel.rotation.z = ptr.x * 0.18;
      camera.rotation.y = -ptr.x * 0.1;
      camera.rotation.x = ptr.y * 0.06;

      renderer.render(scene, camera);
    };
    render();

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      uniforms.uRes.value.set(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      geo.dispose();
      mat.dispose();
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