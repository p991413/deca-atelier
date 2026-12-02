import { useRef } from 'react';
import * as THREE from 'three';
import { baseRenderer, useStage } from './ThreeStages';
import { decodeLand, type Ring } from '../lib/geo';
import landTopo from '../data/land-110m.json';

/* ─────────────────────────────────────────────────────────────
   全球航线 · 夜地球
   陆地轮廓来自 world-atlas 的 110m TopoJSON，运行时栅格化成贴图；
   城市灯、经纬网、大圆弧、流光与涟漪全部由着色器与 canvas 生成。
   ───────────────────────────────────────────────────────────── */

type City = { n: string; lat: number; lon: number; w: number; hub?: boolean; label?: boolean };

const CITIES: City[] = [
  // 东亚 / 东南亚
  { n: '北京', lat: 39.9, lon: 116.41, w: 1, hub: true, label: true },
  { n: '上海', lat: 31.23, lon: 121.47, w: 1, hub: true, label: true },
  { n: '广州', lat: 23.13, lon: 113.26, w: 0.8 },
  { n: '深圳', lat: 22.54, lon: 114.06, w: 0.8 },
  { n: '香港', lat: 22.32, lon: 114.17, w: 0.85 },
  { n: '成都', lat: 30.57, lon: 104.07, w: 0.7 },
  { n: '东京', lat: 35.68, lon: 139.69, w: 1, hub: true, label: true },
  { n: '大阪', lat: 34.69, lon: 135.5, w: 0.7 },
  { n: '首尔', lat: 37.57, lon: 126.98, w: 0.85 },
  { n: '台北', lat: 25.03, lon: 121.57, w: 0.7 },
  { n: '新加坡', lat: 1.35, lon: 103.82, w: 1, hub: true, label: true },
  { n: '吉隆坡', lat: 3.14, lon: 101.69, w: 0.7 },
  { n: '雅加达', lat: -6.21, lon: 106.85, w: 0.8 },
  { n: '曼谷', lat: 13.76, lon: 100.5, w: 0.75 },
  { n: '胡志明市', lat: 10.82, lon: 106.63, w: 0.6 },
  { n: '马尼拉', lat: 14.6, lon: 120.98, w: 0.65 },
  { n: '孟买', lat: 19.08, lon: 72.88, w: 0.9 },
  { n: '新德里', lat: 28.61, lon: 77.21, w: 0.85 },
  { n: '班加罗尔', lat: 12.97, lon: 77.59, w: 0.7 },
  // 中东 / 土耳其
  { n: '迪拜', lat: 25.2, lon: 55.27, w: 1, hub: true, label: true },
  { n: '多哈', lat: 25.29, lon: 51.53, w: 0.6 },
  { n: '利雅得', lat: 24.71, lon: 46.68, w: 0.65 },
  { n: '特拉维夫', lat: 32.09, lon: 34.78, w: 0.6 },
  { n: '伊斯坦布尔', lat: 41.01, lon: 28.98, w: 0.8 },
  // 欧洲
  { n: '伦敦', lat: 51.51, lon: -0.13, w: 1, hub: true, label: true },
  { n: '巴黎', lat: 48.86, lon: 2.35, w: 0.9 },
  { n: '法兰克福', lat: 50.11, lon: 8.68, w: 0.9 },
  { n: '阿姆斯特丹', lat: 52.37, lon: 4.9, w: 0.8 },
  { n: '马德里', lat: 40.42, lon: -3.7, w: 0.7 },
  { n: '米兰', lat: 45.46, lon: 9.19, w: 0.7 },
  { n: '苏黎世', lat: 47.38, lon: 8.54, w: 0.6 },
  { n: '斯德哥尔摩', lat: 59.33, lon: 18.07, w: 0.6 },
  { n: '华沙', lat: 52.23, lon: 21.01, w: 0.55 },
  { n: '莫斯科', lat: 55.76, lon: 37.62, w: 0.8 },
  { n: '都柏林', lat: 53.35, lon: -6.26, w: 0.55 },
  { n: '里斯本', lat: 38.72, lon: -9.14, w: 0.55 },
  // 北美
  { n: '纽约', lat: 40.71, lon: -74.01, w: 1, hub: true, label: true },
  { n: '波士顿', lat: 42.36, lon: -71.06, w: 0.65 },
  { n: '华盛顿', lat: 38.91, lon: -77.04, w: 0.7 },
  { n: '芝加哥', lat: 41.88, lon: -87.63, w: 0.75 },
  { n: '多伦多', lat: 43.65, lon: -79.38, w: 0.65 },
  { n: '旧金山', lat: 37.77, lon: -122.42, w: 0.9 },
  { n: '洛杉矶', lat: 34.05, lon: -118.24, w: 1, hub: true, label: true },
  { n: '西雅图', lat: 47.61, lon: -122.33, w: 0.6 },
  { n: '达拉斯', lat: 32.78, lon: -96.8, w: 0.6 },
  { n: '墨西哥城', lat: 19.43, lon: -99.13, w: 0.7 },
  { n: '迈阿密', lat: 25.76, lon: -80.19, w: 0.65 },
  { n: '温哥华', lat: 49.28, lon: -123.12, w: 0.6 },
  // 南美
  { n: '圣保罗', lat: -23.55, lon: -46.63, w: 0.9, hub: true, label: true },
  { n: '里约', lat: -22.91, lon: -43.17, w: 0.65 },
  { n: '布宜诺斯艾利斯', lat: -34.6, lon: -58.38, w: 0.65 },
  { n: '圣地亚哥', lat: -33.45, lon: -70.67, w: 0.55 },
  { n: '利马', lat: -12.05, lon: -77.04, w: 0.55 },
  { n: '波哥大', lat: 4.71, lon: -74.07, w: 0.55 },
  // 非洲
  { n: '开罗', lat: 30.04, lon: 31.24, w: 0.7 },
  { n: '拉各斯', lat: 6.52, lon: 3.38, w: 0.65 },
  { n: '内罗毕', lat: -1.29, lon: 36.82, w: 0.6 },
  { n: '约翰内斯堡', lat: -26.2, lon: 28.05, w: 0.65 },
  { n: '卡萨布兰卡', lat: 33.57, lon: -7.59, w: 0.5 },
  { n: '亚的斯亚贝巴', lat: 9.03, lon: 38.74, w: 0.5 },
  // 大洋洲
  { n: '悉尼', lat: -33.87, lon: 151.21, w: 0.9, hub: true, label: true },
  { n: '墨尔本', lat: -37.81, lon: 144.96, w: 0.65 },
  { n: '奥克兰', lat: -36.85, lon: 174.76, w: 0.55 },
  { n: '珀斯', lat: -31.95, lon: 115.86, w: 0.5 },
];

const R = 2;
const SEG = 56;
const ARC_TARGET = 112;

const hash = (a: number, b = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const toVec = (lat: number, lon: number, r = R) => {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
};

const VEC = CITIES.map((c) => toVec(c.lat, c.lon, 1));
const angDist = (i: number, j: number) => Math.acos(Math.min(1, Math.max(-1, VEC[i].dot(VEC[j])))) * (180 / Math.PI);

/** 枢纽优先的航线生成：先枢纽长航线，再按哈希补足，保证跨区域密集 */
function buildArcs() {
  const seen = new Set<string>();
  const out: { a: number; b: number; d: number; pri: number }[] = [];
  const add = (i: number, j: number) => {
    if (i === j) return;
    const k = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ a: i, b: j, d: angDist(i, j), pri: hash(i, j) });
  };

  CITIES.forEach((c, i) => {
    if (!c.hub) return;
    const ranked = CITIES
      .map((_, j) => ({ j, score: angDist(i, j) * 0.55 + hash(i, j) * 45 }))
      .filter((x) => x.j !== i)
      .sort((p, q) => q.score - p.score);
    ranked.slice(0, 6).forEach((x) => add(i, x.j));
  });

  let seed = 0;
  while (out.length < ARC_TARGET && seed < 6000) {
    seed++;
    const i = Math.floor(hash(seed, 7) * CITIES.length);
    const j = Math.floor(hash(seed, 13) * CITIES.length);
    if (angDist(i, j) < 12) continue; // 太近的航线视觉上没意义
    add(i, j);
  }
  // 枢纽的航线排在前面，密度滑到低档时留下的都是主干
  return out.sort((p, q) => (VEC[p.a].dot(VEC[p.b]) < VEC[q.a].dot(VEC[q.b]) ? 1 : -1));
}

const ARCS = buildArcs();

export const GLOBE_TOTAL = { cities: CITIES.length, arcs: ARCS.length, links: ARCS.length };

/* ── 贴图：把陆地轮廓与夜景灯光烘到两张 canvas ── */
function bakeEarth(rings: Ring[]) {
  const W = 2048;
  const H = 1024;
  const surface = document.createElement('canvas');
  surface.width = W;
  surface.height = H;
  const s = surface.getContext('2d')!;

  const ocean = s.createLinearGradient(0, 0, 0, H);
  ocean.addColorStop(0, '#04070d');
  ocean.addColorStop(0.45, '#081a29');
  ocean.addColorStop(0.55, '#071624');
  ocean.addColorStop(1, '#04070d');
  s.fillStyle = ocean;
  s.fillRect(0, 0, W, H);

  // 海面细颗粒
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    s.fillStyle = `rgba(80,150,180,${0.02 + Math.random() * 0.03})`;
    s.fillRect(x, y, 1, 1);
  }

  // 陆地
  const path = new Path2D();
  const toXY = (lon: number, lat: number): [number, number] => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
  rings.forEach((ring) => {
    ring.forEach(([lon, lat], i) => {
      const [x, y] = toXY(lon, lat);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    });
    path.closePath();
  });

  s.save();
  s.shadowColor = 'rgba(70,180,210,0.55)';
  s.shadowBlur = 16;
  s.fillStyle = '#0a1a1f';
  s.fill(path);
  s.restore();

  s.fillStyle = '#123033';
  s.fill(path);

  s.strokeStyle = 'rgba(110,200,220,0.20)';
  s.lineWidth = 1.6;
  s.stroke(path);

  // 陆地内部一点凹凸感
  s.save();
  s.clip(path);
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    s.fillStyle = `rgba(90,150,140,${0.015 + Math.random() * 0.03})`;
    s.fillRect(x, y, 1.5, 1.5);
  }
  s.restore();

  /* ── 灯光层 ── */
  const lights = document.createElement('canvas');
  lights.width = W;
  lights.height = H;
  const l = lights.getContext('2d')!;
  l.fillStyle = '#000';
  l.fillRect(0, 0, W, H);
  l.globalCompositeOperation = 'lighter';

  // 用缩小 4 倍的蒙版判断“这点是否在陆地上”
  const mask = document.createElement('canvas');
  mask.width = W / 4;
  mask.height = H / 4;
  const m = mask.getContext('2d')!;
  m.save();
  m.scale(0.25, 0.25);
  m.fillStyle = '#fff';
  m.fill(path);
  m.restore();
  const maskData = m.getImageData(0, 0, mask.width, mask.height).data;
  const onLand = (lon: number, lat: number) => {
    const mx = Math.floor(((lon + 180) / 360) * mask.width);
    const my = Math.floor(((90 - lat) / 180) * mask.height);
    if (mx < 0 || my < 0 || mx >= mask.width || my >= mask.height) return false;
    return maskData[(my * mask.width + mx) * 4 + 3] > 96;
  };

  const dot = (lon: number, lat: number, radius: number, warm: boolean, alpha: number) => {
    const [x, y] = toXY(lon, lat);
    const g = l.createRadialGradient(x, y, 0, x, y, radius);
    const c = warm ? '255,206,140' : '150,220,255';
    g.addColorStop(0, `rgba(${c},${alpha})`);
    g.addColorStop(0.45, `rgba(${c},${alpha * 0.4})`);
    g.addColorStop(1, `rgba(${c},0)`);
    l.fillStyle = g;
    l.beginPath();
    l.arc(x, y, radius, 0, Math.PI * 2);
    l.fill();
  };

  // 城市周边的灯光簇
  CITIES.forEach((c) => {
    const count = Math.round(26 + c.w * 46);
    for (let i = 0; i < count; i++) {
      const dl = (Math.random() - 0.5) * (1.6 + c.w * 2.4);
      const db = (Math.random() - 0.5) * (1.2 + c.w * 1.8);
      if (!onLand(c.lon + dl, c.lat + db)) continue;
      dot(c.lon + dl, c.lat + db, 0.6 + Math.random() * 1.1, Math.random() > 0.35, 0.26 + Math.random() * 0.3);
    }
    dot(c.lon, c.lat, 1.4 + c.w * 2.0, true, 0.42);
  });

  // 大陆内部稀疏的城镇灯
  for (let i = 0; i < 9000; i++) {
    const lon = -180 + Math.random() * 360;
    const lat = -58 + Math.random() * 132;
    if (!onLand(lon, lat)) continue;
    dot(lon, lat, 0.5 + Math.random() * 1.2, Math.random() > 0.45, 0.14 + Math.random() * 0.3);
  }

  const surfTex = new THREE.CanvasTexture(surface);
  surfTex.colorSpace = THREE.SRGBColorSpace;
  surfTex.anisotropy = 8;
  const lightTex = new THREE.CanvasTexture(lights);
  lightTex.colorSpace = THREE.SRGBColorSpace;
  lightTex.anisotropy = 8;
  return { surfTex, lightTex };
}

const ARC_VERT = `
  attribute float aT;
  attribute float aPhase;
  attribute float aSide;
  varying float vT;
  varying float vPhase;
  varying float vSide;
  void main() {
    vT = aT;
    vPhase = aPhase;
    vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARC_FRAG = `
  precision highp float;
  uniform float uTime;
  uniform float uSpeed;
  uniform float uOpacity;
  varying float vT;
  varying float vPhase;
  varying float vSide;
  void main() {
    float head = fract(uTime * uSpeed * 0.07 + vPhase);
    float d1 = head - vT; if (d1 < 0.0) d1 += 1.0;
    float head2 = fract(head + 0.5);
    float d2 = head2 - vT; if (d2 < 0.0) d2 += 1.0;
    float comet = max(exp(-d1 * 20.0), exp(-d2 * 20.0) * 0.8);
    float tail = max(exp(-d1 * 4.0), exp(-d2 * 4.0)) * 0.30;
    float edge = 1.0 - smoothstep(0.25, 1.0, abs(vSide));
    float a = (0.13 + comet * 0.95 + tail) * edge * uOpacity;
    vec3 base = vec3(0.34, 0.70, 0.88);
    vec3 hot = vec3(0.86, 0.97, 1.0);
    vec3 col = mix(base, hot, clamp(comet * 1.3, 0.0, 1.0));
    gl_FragColor = vec4(col * (0.62 + comet * 1.05), a);
  }
`;

const CITY_VERT = `
  uniform float uTime;
  uniform float uPx;
  attribute float aPhase;
  attribute float aSize;
  varying float vPulse;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float pulse = 0.66 + 0.34 * sin(uTime * 2.2 + aPhase);
    vPulse = pulse;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPx * (0.72 + pulse * 0.55) * (5.0 / max(-mv.z, 1.0));
  }
`;

const CITY_FRAG = `
  precision highp float;
  varying float vPulse;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.0, d);
    float halo = smoothstep(0.5, 0.14, d);
    vec3 c = mix(vec3(0.55, 0.86, 1.0), vec3(1.0), core);
    gl_FragColor = vec4(c, (core * 0.95 + halo * 0.4) * vPulse);
  }
`;

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(150,230,255,0.9)');
  g.addColorStop(0.35, 'rgba(90,190,255,0.35)');
  g.addColorStop(1, 'rgba(40,140,220,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function labelSprite(text: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.font = '500 30px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(190,238,255,0.9)';
  ctx.shadowColor = 'rgba(80,190,230,0.8)';
  ctx.shadowBlur = 7;
  ctx.fillText(text, 6, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85 });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.5, 0.125, 1);
  return sprite;
}

export function GlobeStage({ density, speed }: { density: number; speed: number }) {
  const params = useRef({ density, speed });
  params.current = { density, speed };

  const host = useStage((el) => {
    const renderer = baseRenderer(el, 1.5);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 1);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0.85, 6.3);
    camera.lookAt(0, 0, 0);

    const fit = () => {
      const a = camera.aspect || 1;
      const halfH = Math.tan((camera.fov * Math.PI) / 360);
      const need = (R * 1.12) / (halfH * Math.min(1, a));
      camera.position.z = Math.max(6.3, need) * zoom;
      camera.lookAt(0, 0, 0);
    };
    let zoom = 1;
    fit();

    const group = new THREE.Group();
    group.rotation.z = -0.16;
    group.rotation.y = -2.32;
    scene.add(group);

    const rings = decodeLand(landTopo as never);
    const { surfTex, lightTex } = bakeEarth(rings);

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(R, 160, 80),
      new THREE.MeshStandardMaterial({
        map: surfTex,
        emissiveMap: lightTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.85,
        roughness: 0.92,
        metalness: 0.05,
      }),
    );
    group.add(globe);

    scene.add(new THREE.AmbientLight(0x2b4257, 1.1));
    const sun = new THREE.DirectionalLight(0x9fd4ff, 1.5);
    sun.position.set(5, 3, 4);
    scene.add(sun);

    // 经纬网
    const gridPts: THREE.Vector3[] = [];
    for (let m = 0; m < 12; m++) {
      const lon = m * 30;
      for (let i = 0; i < 90; i++) gridPts.push(toVec(-90 + i * 2, lon, R * 1.003), toVec(-90 + (i + 1) * 2, lon, R * 1.003));
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let i = 0; i < 120; i++) gridPts.push(toVec(lat, -180 + i * 3, R * 1.003), toVec(lat, -180 + (i + 1) * 3, R * 1.003));
    }
    const grid = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(gridPts),
      new THREE.LineBasicMaterial({ color: '#3f97b8', transparent: true, opacity: 0.10 }),
    );
    group.add(grid);

    // 大气 Fresnel
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.018, 64, 48),
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vN; void main(){ float f = pow(1.0 - abs(dot(vN, vec3(0.0,0.0,1.0))), 3.4); gl_FragColor = vec4(0.26, 0.70, 1.0, f * 0.42); }',
      }),
    );
    group.add(atmo);

    const haze = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.075, 48, 32),
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vN; void main(){ float f = pow(1.0 - abs(dot(vN, vec3(0.0,0.0,1.0))), 5.0); gl_FragColor = vec4(0.14, 0.48, 0.82, f * 0.28); }',
      }),
    );
    group.add(haze);

    /* ── 城市点 ── */
    const sortedCities = CITIES.map((c, i) => ({ c, i })).sort((a, b) => b.c.w - a.c.w);
    const cityPos: number[] = [];
    const cityPhase: number[] = [];
    const citySize: number[] = [];
    sortedCities.forEach(({ c }, k) => {
      const v = toVec(c.lat, c.lon, R * 1.006);
      cityPos.push(v.x, v.y, v.z);
      cityPhase.push(k * 1.7);
      citySize.push(3.2 + c.w * 3.1 + (c.hub ? 2 : 0));
    });
    const cityGeo = new THREE.BufferGeometry();
    cityGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityPos, 3));
    cityGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(cityPhase, 1));
    cityGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(citySize, 1));
    const cityMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(window.devicePixelRatio, 1.3) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: CITY_VERT,
      fragmentShader: CITY_FRAG,
    });
    const cityPoints = new THREE.Points(cityGeo, cityMat);
    group.add(cityPoints);

    /* ── 枢纽光晕 + 涟漪（每枢纽两层，错开半个周期） ── */
    const halo = haloTexture();
    sortedCities.filter(({ c }) => c.hub).forEach(({ c }) => {
      const n = toVec(c.lat, c.lon, 1);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: '#8fdcff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 }));
      sprite.position.copy(n.clone().multiplyScalar(R * 1.01));
      sprite.scale.setScalar(0.2 + c.w * 0.11);
      group.add(sprite);
    });

    const ripples = sortedCities
      .filter(({ c }) => c.hub)
      .flatMap(({ c }, k) =>
        [0, 0.5].map((phaseOffset, j) => {
          const n = toVec(c.lat, c.lon, 1);
          const mesh = new THREE.Mesh(
            new THREE.RingGeometry(0.012, 0.028, 48),
            new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
          );
          mesh.position.copy(n.clone().multiplyScalar(R * 1.009));
          mesh.lookAt(n.clone().multiplyScalar(R * 3));
          group.add(mesh);
          return { mesh, offset: k * 0.29 + phaseOffset };
        }),
      );

    /* ── 航线：一份几何，着色器里跑流光 ── */
    const pos: number[] = [];
    const aT: number[] = [];
    const aPhase: number[] = [];
    const aSide: number[] = [];
    const WIDTH = 0.0052;
    const tmpTan = new THREE.Vector3();
    const tmpSide = new THREE.Vector3();
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    const vd = new THREE.Vector3();

    const pushVert = (p: THREE.Vector3, t: number, phase: number, side: number) => {
      pos.push(p.x, p.y, p.z);
      aT.push(t);
      aPhase.push(phase);
      aSide.push(side);
    };

    ARCS.forEach((arc, idx) => {
      const a = toVec(CITIES[arc.a].lat, CITIES[arc.a].lon);
      const b = toVec(CITIES[arc.b].lat, CITIES[arc.b].lon);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const lift = 1.04 + a.distanceTo(b) * 0.13;
      const ctrl = mid.normalize().multiplyScalar(R * lift);
      const curve = new THREE.QuadraticBezierCurve3(a, ctrl, b);
      const pts = curve.getPoints(SEG);
      const phase = hash(idx, 3);

      // a thin ribbon instead of a line: webgl lines are always 1px, ribbons can glow
      for (let k = 0; k < SEG; k++) {
        const p0 = pts[k];
        const p1 = pts[k + 1];
        tmpTan.copy(p1).sub(p0).normalize();

        va.copy(p0).normalize();
        tmpSide.crossVectors(tmpTan, va).normalize().multiplyScalar(WIDTH);
        vb.copy(p0).add(tmpSide);
        vc.copy(p0).sub(tmpSide);

        va.copy(p1).normalize();
        tmpSide.crossVectors(tmpTan, va).normalize().multiplyScalar(WIDTH);
        vd.copy(p1).add(tmpSide);

        const t0 = k / SEG;
        const t1 = (k + 1) / SEG;

        pushVert(vc, t0, phase, -1);
        pushVert(vb, t0, phase, 1);
        pushVert(vd, t1, phase, 1);

        pushVert(vc, t0, phase, -1);
        pushVert(vd, t1, phase, 1);
        pushVert(p1.clone().sub(tmpSide), t1, phase, -1);
      }
    });

    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    arcGeo.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
    arcGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(aPhase, 1));
    arcGeo.setAttribute('aSide', new THREE.Float32BufferAttribute(aSide, 1));
    const arcMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSpeed: { value: 1 }, uOpacity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: ARC_VERT,
      fragmentShader: ARC_FRAG,
    });
    const arcs = new THREE.Mesh(arcGeo, arcMat);
    group.add(arcs);

    /* ── 标签（只给最重要的枢纽） ── */
    const labels = sortedCities
      .filter(({ c }) => c.label)
      .map(({ c }) => {
        const sprite = labelSprite(c.n);
        sprite.position.copy(toVec(c.lat, c.lon, R * 1.06));
        group.add(sprite);
        return { sprite, normal: toVec(c.lat, c.lon, 1) };
      });

    /* ── 交互 ── */
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let yaw = -2.32;
    let pitch = 0;
    let vel = 0;

    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; vel = 0; el.style.cursor = 'grabbing'; };
    const onUp = () => { dragging = false; el.style.cursor = 'grab'; };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      yaw += dx * 0.006;
      vel = dx * 0.002;
      pitch = Math.max(-0.85, Math.min(0.85, pitch + dy * 0.004));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = Math.max(0.62, Math.min(1.5, zoom + e.deltaY * 0.0006));
      fit();
    };
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });

    let raf = 0;
    let visible = true;
    const clock = new THREE.Clock();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const camDir = new THREE.Vector3();

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;

      const t = clock.getElapsedTime();
      const sp = params.current.speed;
      const dens = params.current.density;

      if (!dragging) {
        yaw += vel + 0.0009 * sp;
        vel *= 0.94;
      }
      group.rotation.y = yaw;
      group.rotation.x = pitch * 0.7 + Math.sin(t * 0.18) * 0.02;

      const shownCities = Math.max(10, Math.round(10 + dens * (CITIES.length - 10)));
      cityGeo.setDrawRange(0, shownCities);
      const shownArcs = Math.max(6, Math.round(6 + dens * (ARCS.length - 6)));
      arcGeo.setDrawRange(0, shownArcs * SEG * 6);

      cityMat.uniforms.uTime.value = t * sp;
      arcMat.uniforms.uTime.value = t;
      arcMat.uniforms.uSpeed.value = sp;
      arcMat.uniforms.uOpacity.value = 0.5 + dens * 0.5;

      ripples.forEach((r, i) => {
        if (i >= Math.ceil(dens * ripples.length)) {
          r.mesh.visible = false;
          return;
        }
        r.mesh.visible = true;
        const p = (t * 0.42 * sp + r.offset) % 1;
        const sc = 1 + p * 3.4;
        r.mesh.scale.setScalar(sc);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.7 * (0.45 + dens * 0.55);
      });

      camDir.copy(camera.position).normalize();
      labels.forEach(({ sprite, normal }) => {
        const facing = normal.clone().applyEuler(group.rotation).dot(camDir);
        (sprite.material as THREE.SpriteMaterial).opacity = facing > 0.25 ? Math.min(0.9, (facing - 0.25) * 2.4) : 0;
      });

      renderer.render(scene, camera);
    };
    render();

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      fit();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      surfTex.dispose();
      lightTex.dispose();
      globe.geometry.dispose();
      (globe.material as THREE.Material).dispose();
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      atmo.geometry.dispose();
      (atmo.material as THREE.Material).dispose();
      haze.geometry.dispose();
      (haze.material as THREE.Material).dispose();
      cityGeo.dispose();
      cityMat.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      ripples.forEach((r) => { r.mesh.geometry.dispose(); (r.mesh.material as THREE.Material).dispose(); });
      labels.forEach((l) => { (l.sprite.material as THREE.SpriteMaterial).map?.dispose(); (l.sprite.material as THREE.Material).dispose(); });
      halo.dispose();
      renderer.dispose();
    };
  }, []);

  return <div ref={host} className="th-canvas" />;
}