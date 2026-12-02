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

/* ── 2. 棱镜隧道 ───────────────────────────────────────────── */

const tunnelFrag = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec2 uPointer;
  uniform float uChroma;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float field(vec2 p, float t) {
    float r = length(p) + 0.0001;
    float a = atan(p.y, p.x);
    float ridges = sin(a * 11.0 + 3.2 * sin(r * 4.2 - t * 0.8) + t * 0.4);
    float rings = sin(r * 15.0 - t * 1.5 + ridges * 1.15);
    return 0.5 + 0.5 * rings;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
    vec2 p = uv;
    p += uPointer * 0.22;
    float t = uTime;

    float core = smoothstep(0.04, 0.0, length(p));
    float v0 = field(p * 1.0, t);
    float v1 = field(p * 1.0 + vec2(0.006, 0.0) * uChroma, t);
    float v2 = field(p * 1.0 - vec2(0.006, 0.0) * uChroma, t);

    vec3 col = vec3(
      v1 * 0.42 + 0.03,
      v0 * 0.58 + 0.06,
      v2 * 1.05 + 0.14
    );
    // sharpen the petals, then let the centre bloom
    col = pow(col, vec3(1.35, 1.3, 1.15));
    col *= 0.4 + 0.9 * smoothstep(1.05, 0.02, length(uv));
    col += core * vec3(0.9, 0.96, 1.0) * 2.2;
    col += (hash(gl_FragCoord.xy + t) - 0.5) * 0.02;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function TunnelStage({ chroma }: { chroma: number }) {
  const params = useRef({ chroma });
  params.current = { chroma };

  const host = useStage((el) => {
    const renderer = baseRenderer(el, 1.3);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(el.clientWidth, el.clientHeight) },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uChroma: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: tunnelFrag });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    scene.add(quad);

    const ptr = new THREE.Vector2(0, 0);
    const target = new THREE.Vector2(0, 0);
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.set(((e.clientX - r.left) / r.width - 0.5) * 2, -((e.clientY - r.top) / r.height - 0.5) * 2);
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
      ptr.lerp(target, 0.05);
      uniforms.uTime.value = clock.getElapsedTime();
      uniforms.uPointer.value.copy(ptr);
      uniforms.uChroma.value += (params.current.chroma - uniforms.uChroma.value) * 0.1;
      renderer.render(scene, camera);
    };
    render();

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      uniforms.uRes.value.set(el.clientWidth, el.clientHeight);
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      quad.geometry.dispose(); mat.dispose(); renderer.dispose();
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