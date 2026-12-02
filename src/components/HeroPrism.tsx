import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** 3D value noise, used to give the sphere a hand-formed pebble silhouette */
function hash(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}

function envTexture(renderer: THREE.WebGLRenderer) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#040506';
  ctx.fillRect(0, 0, c.width, c.height);

  // studio: dark sky, bright horizon, one soft window — chrome needs a floor to reflect
  const floor = ctx.createLinearGradient(0, 250, 0, 512);
  floor.addColorStop(0, 'rgba(150,160,170,0.62)');
  floor.addColorStop(0.55, 'rgba(50,58,66,0.28)');
  floor.addColorStop(1, 'rgba(4,6,8,1)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 250, 1024, 262);

  ctx.filter = 'blur(7px)';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(0, 245, 1024, 9);

  ctx.filter = 'blur(30px)';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(150, 30, 190, 190);
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fillRect(470, 66, 420, 26);
  ctx.filter = 'blur(55px)';
  ctx.fillStyle = 'rgba(160,255,200,0.13)';
  ctx.fillRect(600, 300, 380, 200);
  ctx.fillStyle = 'rgba(255,190,130,0.12)';
  ctx.fillRect(720, -20, 260, 200);
  ctx.filter = 'none';

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
  return env;
}

export function HeroPrism() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environment = envTexture(renderer);

    const camera = new THREE.PerspectiveCamera(34, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 6.4);

    const group = new THREE.Group();
    scene.add(group);

    // ── the stone
    const geo = new THREE.SphereGeometry(1, 160, 160);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = noise3(v.x * 1.6, v.y * 1.6, v.z * 1.6) - 0.5;
      const n2 = noise3(v.x * 4.2 + 9, v.y * 4.2, v.z * 4.2) - 0.5;
      const r = 1 + n * 0.1 + n2 * 0.028;
      v.multiplyScalar(r);
      pos.setXYZ(i, v.x, v.y * 0.94, v.z);
    }
    geo.computeVertexNormals();

    const stone = new THREE.Mesh(
      geo,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#eef2f6'),
        metalness: 1,
        roughness: 0.055,
        iridescence: 0.85,
        iridescenceIOR: 1.7,
        iridescenceThicknessRange: [180, 900],
        envMapIntensity: 1.55,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
      }),
    );
    group.add(stone);

    // ── specimen rings
    const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16 });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.0035, 6, 320), ringMat);
    ringA.rotation.set(Math.PI / 2.32, 0.12, 0);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.003, 6, 280), ringMat.clone());
    ringB.material.opacity = 0.1;
    ringB.rotation.set(Math.PI / 1.72, -0.4, 0.3);
    group.add(ringA, ringB);

    const pointer = { x: 0, y: 0 };
    const smooth = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const onResize = () => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    let raf = 0;
    const clock = new THREE.Clock();
    const render = () => {
      const t = clock.getElapsedTime();
      smooth.x += (pointer.x - smooth.x) * 0.045;
      smooth.y += (pointer.y - smooth.y) * 0.045;

      if (!reduce) {
        group.rotation.y = t * 0.14 + smooth.x * 0.4;
        group.rotation.x = Math.sin(t * 0.22) * 0.09 + smooth.y * 0.22;
        group.position.y = Math.sin(t * 0.5) * 0.045;
        ringA.rotation.z = t * 0.06;
        ringB.rotation.z = -t * 0.045;
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      geo.dispose();
      scene.environment?.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
      renderer.dispose();
      el.innerHTML = '';
    };
  }, []);

  return <div ref={host} style={{ position: 'absolute', inset: 0 }} aria-hidden />;
}