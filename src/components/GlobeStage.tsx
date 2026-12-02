import { useRef } from 'react';
import * as THREE from 'three';
import { baseRenderer, useStage } from './ThreeStages';

/* ─────────────────────────────────────────────────────────────
   全球航线：地球 + 城市闪光点 + 大圆弧航线 + 沿弧飞行的小飞机
   全部程序生成：没有贴图、没有模型文件。
   ───────────────────────────────────────────────────────────── */

type City = { n: string; lat: number; lon: number; hub?: boolean };

const CITIES: City[] = [
  { n: '上海', lat: 31.23, lon: 121.47, hub: true },
  { n: '北京', lat: 39.9, lon: 116.4 },
  { n: '东京', lat: 35.68, lon: 139.69, hub: true },
  { n: '首尔', lat: 37.57, lon: 126.98 },
  { n: '新加坡', lat: 1.35, lon: 103.82, hub: true },
  { n: '曼谷', lat: 13.76, lon: 100.5 },
  { n: '孟买', lat: 19.08, lon: 72.88 },
  { n: '迪拜', lat: 25.2, lon: 55.27, hub: true },
  { n: '莫斯科', lat: 55.75, lon: 37.62 },
  { n: '伊斯坦布尔', lat: 41.01, lon: 28.98 },
  { n: '伦敦', lat: 51.51, lon: -0.13, hub: true },
  { n: '巴黎', lat: 48.86, lon: 2.35 },
  { n: '法兰克福', lat: 50.11, lon: 8.68 },
  { n: '纽约', lat: 40.71, lon: -74.01, hub: true },
  { n: '洛杉矶', lat: 34.05, lon: -118.24, hub: true },
  { n: '芝加哥', lat: 41.88, lon: -87.63 },
  { n: '圣保罗', lat: -23.55, lon: -46.63 },
  { n: '开罗', lat: 30.04, lon: 31.24 },
  { n: '内罗毕', lat: -1.29, lon: 36.82 },
  { n: '悉尼', lat: -33.87, lon: 151.21, hub: true },
];

const ROUTE_NAMES: [string, string][] = [
  ['上海', '洛杉矶'],
  ['上海', '伦敦'],
  ['上海', '新加坡'],
  ['东京', '纽约'],
  ['东京', '悉尼'],
  ['北京', '莫斯科'],
  ['新加坡', '迪拜'],
  ['新加坡', '悉尼'],
  ['迪拜', '伦敦'],
  ['迪拜', '纽约'],
  ['伦敦', '纽约'],
  ['伦敦', '圣保罗'],
  ['巴黎', '开罗'],
  ['法兰克福', '芝加哥'],
  ['洛杉矶', '东京'],
  ['内罗毕', '迪拜'],
];

const R = 2.0;

function toVec(lat: number, lon: number, r = R) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
}

/** a great-circle-ish arc: quadratic bezier lifted above the surface */
function arc(a: THREE.Vector3, b: THREE.Vector3) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const lift = 1.06 + a.distanceTo(b) * 0.11;
  const ctrl = mid.normalize().multiplyScalar(R * lift);
  return new THREE.QuadraticBezierCurve3(a, ctrl, b);
}

function planeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  // nose at top (local +Y), classic top view silhouette
  ctx.moveTo(32, 4);
  ctx.lineTo(36.5, 25);
  ctx.lineTo(58, 35);
  ctx.lineTo(58, 40.5);
  ctx.lineTo(36.5, 35.5);
  ctx.lineTo(35.5, 52);
  ctx.lineTo(43, 58);
  ctx.lineTo(43, 61.5);
  ctx.lineTo(32, 58);
  ctx.lineTo(21, 61.5);
  ctx.lineTo(21, 58);
  ctx.lineTo(28.5, 52);
  ctx.lineTo(27.5, 35.5);
  ctx.lineTo(6, 40.5);
  ctx.lineTo(6, 35);
  ctx.lineTo(27.5, 25);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function GlobeStage({ speed }: { speed: number }) {
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const host = useStage((el) => {
    const renderer = baseRenderer(el, 1.5);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0.9, 6.1);
    camera.lookAt(0, 0, 0);

    // portrait stages are narrow: pull the camera back until the sphere fits whichever side is tighter
    const fit = () => {
      const a = camera.aspect || 1;
      const halfH = Math.tan((camera.fov * Math.PI) / 360);
      const need = (R * 1.06) / (halfH * Math.min(1, a));
      camera.position.z = Math.max(6.1, need);
      camera.lookAt(0, 0, 0);
    };
    fit();

    const group = new THREE.Group();
    group.rotation.z = -0.18;
    group.rotation.y = -2.32; // start with Asia facing the camera
    scene.add(group);

    /* ── the sphere ── */
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(R, 64, 48),
      new THREE.MeshBasicMaterial({ color: '#050a12' }),
    );
    group.add(globe);

    // real latitude / longitude graticule (wireframe of a sphere gives messy diagonals)
    const gridPts: THREE.Vector3[] = [];
    for (let m = 0; m < 12; m++) {
      const lon = m * 30;
      for (let i = 0; i < 90; i++) {
        gridPts.push(toVec(-90 + i * 2, lon, R * 1.002), toVec(-90 + (i + 1) * 2, lon, R * 1.002));
      }
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let i = 0; i < 120; i++) {
        gridPts.push(toVec(lat, -180 + i * 3, R * 1.002), toVec(lat, -180 + (i + 1) * 3, R * 1.002));
      }
    }
    const grid = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(gridPts),
      new THREE.LineBasicMaterial({ color: '#3d8fae', transparent: true, opacity: 0.13 }),
    );
    group.add(grid);

    // atmosphere rim
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.14, 48, 32),
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vN; void main(){ float d = pow(1.0 - abs(dot(vN, vec3(0.0,0.0,1.0))), 2.4); gl_FragColor = vec4(0.30, 0.70, 1.0, d * 0.24); }',
      }),
    );
    group.add(atmo);

    /* ── cities: twinkling points ── */
    const positions: number[] = [];
    const phases: number[] = [];
    const sizes: number[] = [];
    CITIES.forEach((c, i) => {
      const v = toVec(c.lat, c.lon, R * 1.004);
      positions.push(v.x, v.y, v.z);
      phases.push(i * 1.7);
      sizes.push(c.hub ? 17 : 10);
    });
    const cityGeo = new THREE.BufferGeometry();
    cityGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    cityGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    cityGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    const cityMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(window.devicePixelRatio, 1.5) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime;
        uniform float uPx;
        attribute float aPhase;
        attribute float aSize;
        varying float vGlow;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float pulse = 0.68 + 0.32 * sin(uTime * 2.1 + aPhase);
          vGlow = pulse;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPx * (0.75 + pulse * 0.5) * (7.0 / max(-mv.z, 1.0));
        }
      `,
      fragmentShader: `
        precision highp float;
        varying float vGlow;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.0, d);
          float halo = smoothstep(0.5, 0.12, d);
          vec3 c = mix(vec3(0.55, 0.86, 1.0), vec3(1.0), core);
          gl_FragColor = vec4(c, (core * 0.95 + halo * 0.35) * vGlow);
        }
      `,
    });
    const cityPoints = new THREE.Points(cityGeo, cityMat);
    group.add(cityPoints);

    /* ── routes + planes ── */
    const cityIndex = new Map(CITIES.map((c, i) => [c.n, i]));
    const planeTex = planeTexture();
    const routes = ROUTE_NAMES.map(([from, to], i) => {
      const a = toVec(CITIES[cityIndex.get(from)!].lat, CITIES[cityIndex.get(from)!].lon);
      const b = toVec(CITIES[cityIndex.get(to)!].lat, CITIES[cityIndex.get(to)!].lon);
      const curve = arc(a, b);

      // arc line, brighter near the start
      const pts = curve.getPoints(72);
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const colors: number[] = [];
      pts.forEach((_, k) => {
        const t = k / (pts.length - 1);
        const c = new THREE.Color('#2f6f8f').lerp(new THREE.Color('#9fe6ff'), 0.25 + Math.sin(t * Math.PI) * 0.75);
        colors.push(c.r, c.g, c.b);
      });
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false }));
      group.add(line);

      const makePlane = () => {
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.165, 0.165),
          new THREE.MeshBasicMaterial({ map: planeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
        );
        group.add(mesh);
        return mesh;
      };
      const planeA = makePlane();
      const planeB = makePlane();

      const base = i * 0.13 + Math.random() * 0.08;
      const rate = 0.055 + (i % 5) * 0.007;
      return {
        curve,
        planes: [
          { mesh: planeA, offset: base },
          { mesh: planeB, offset: (base + 0.5) % 1 },
        ],
        rate,
      };
    });

    /* ── drag to spin ── */
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let yaw = -2.32;      // accumulated longitude rotation (Asia facing camera)
    let vel = 0;          // inertia after release
    let pitch = 0;
    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; vel = 0; };
    const onUp = () => { dragging = false; };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      yaw += dx * 0.006;
      vel = dx * 0.0022;
      pitch = Math.max(-0.7, Math.min(0.7, pitch + dy * 0.004));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });

    let raf = 0;
    let visible = true;
    const clock = new THREE.Clock();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    const up = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;
      const t = clock.getElapsedTime();
      cityMat.uniforms.uTime.value = t;

      if (!dragging) {
        yaw += vel + 0.0014;
        vel *= 0.94;
      }
      group.rotation.y = yaw;
      group.rotation.x = pitch * 0.6 + Math.sin(t * 0.2) * 0.02;

      routes.forEach((r) => {
        r.planes.forEach((pl) => {
          const prog = (t * r.rate * speedRef.current + pl.offset) % 1;
          const pos = r.curve.getPoint(prog);
          const ahead = r.curve.getPoint(Math.min(1, prog + 0.004));
          const behind = r.curve.getPoint(Math.max(0, prog - 0.004));

          // keep the icon on the visible hemisphere; fade it on the far side
          const facing = pos.clone().normalize().dot(camera.position.clone().sub(pos).normalize());
          pl.mesh.position.copy(pos);
          pl.mesh.visible = facing > -0.05;
          (pl.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, Math.min(1, (facing + 0.15) * 2.2));

          up.copy(pos).normalize();
          fwd.copy(ahead).sub(behind).normalize();
          right.crossVectors(up, fwd).normalize();
          fwd.crossVectors(right, up).normalize();
          basis.makeBasis(right, fwd, up);
          pl.mesh.quaternion.setFromRotationMatrix(basis);
        });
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
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      globe.geometry.dispose(); (globe.material as THREE.Material).dispose();
      grid.geometry.dispose(); (grid.material as THREE.Material).dispose();
      atmo.geometry.dispose(); (atmo.material as THREE.Material).dispose();
      cityGeo.dispose(); cityMat.dispose();
      routes.forEach((r) => {
        r.planes.forEach((pl) => {
          pl.mesh.geometry.dispose();
          (pl.mesh.material as THREE.Material).dispose();
        });
      });
      planeTex.dispose();
      renderer.dispose();
    };
  }, []);

  return <div ref={host} className="th-canvas" />;
}