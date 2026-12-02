import { useEffect, useRef } from 'react';
import * as THREE from 'three/webgpu';
import { float, mix, uniform } from 'three/tsl';
import { MATS } from '../lib/tslMaterials';
import '../styles/tsl.css';

/* ─────────────────────────────────────────────────────────────
   潮玩材质台
   官方搪胶公仔是授权资产，这里用代码捏了一个同类造型：
   大脑袋、尖耳朵、露齿笑、短手短脚。六种程序化材质贴在它身上，
   拖动可以旋转，脚下的小球是材质样本。
   ───────────────────────────────────────────────────────────── */

function softPoolTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(150,200,255,0.55)');
  g.addColorStop(0.45, 'rgba(90,150,220,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function ToyStage({
  selected,
  rough,
  spin,
  onSelect,
  onRenderer,
}: {
  selected: number;
  rough: number;
  spin: boolean;
  onSelect: (i: number) => void;
  onRenderer: (r: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ selected, rough, spin });
  state.current = { selected, rough, spin };
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let raf = 0;

    const renderer = new THREE.WebGPURenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0.18, 0.24, 5.0);
    camera.lookAt(0.1, 0.1, 0);

    const fit = () => {
      const aspect = el.clientWidth / el.clientHeight || 1.6;
      const halfH = Math.tan((camera.fov * Math.PI) / 360);
      const need = 2.5 / (2 * halfH * Math.min(1.2, aspect));
      camera.position.z = Math.max(4.4, need);
      camera.lookAt(0.1, 0.1, 0);
    };
    fit();

    const roughUniform = uniform(0.5);

    /* ── 灯光：主光 + 冷补光 + 暖轮廓 ── */
    const key = new THREE.DirectionalLight(0xffffff, 3.1);
    key.position.set(2.6, 4.2, 4.4);
    const fill = new THREE.DirectionalLight(0xa9c8ff, 1.5);
    fill.position.set(-4.2, -0.6, 2.6);
    const rim = new THREE.DirectionalLight(0xffd4a6, 2.3);
    rim.position.set(-1.2, 2.2, -4.4);
    scene.add(key, fill, rim, new THREE.AmbientLight(0x3d4a58, 1.35));

    /* ── 材质：六份节点材质，全部只建一次 ── */
    const materials = MATS.map((preset) => {
      const built = preset.build();
      const mat = new THREE.MeshStandardNodeMaterial();
      mat.colorNode = built.color as never;
      mat.roughnessNode = mix(built.roughness as never, float(0.92), roughUniform as never);
      mat.metalness = built.metalness;
      return mat;
    });

    const darkMat = new THREE.MeshStandardNodeMaterial({ color: 0x090a0c, roughness: 0.32, metalness: 0.2 });
    const toothMat = new THREE.MeshStandardNodeMaterial({ color: 0xf3ede2, roughness: 0.5, metalness: 0 });
    const glossMat = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.1 });

    /* ── 潮玩本体 ── */
    const toy = new THREE.Group();
    toy.position.set(0.42, 0.02, 0);
    scene.add(toy);

    const bodyParts: THREE.Mesh[] = [];
    const addPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number],
      tintable = true,
    ) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      if (rot) mesh.rotation.set(...rot);
      if (scale) mesh.scale.set(...scale);
      toy.add(mesh);
      if (tintable) bodyParts.push(mesh);
      return mesh;
    };

    // 头
    addPart(new THREE.SphereGeometry(0.5, 64, 48), materials[0], [0, 0.47, 0], undefined, [1.05, 0.97, 1]);
    // 耳朵
    addPart(new THREE.ConeGeometry(0.125, 0.44, 26), materials[0], [-0.22, 0.9, -0.02], [0.12, 0, 0.34], undefined, true);
    addPart(new THREE.ConeGeometry(0.125, 0.44, 26), materials[0], [0.22, 0.9, -0.02], [0.12, 0, -0.34], undefined, true);
    // 内耳
    addPart(new THREE.ConeGeometry(0.064, 0.26, 20), darkMat, [-0.215, 0.87, 0.03], [0.14, 0, 0.26], undefined, false);
    addPart(new THREE.ConeGeometry(0.064, 0.26, 20), darkMat, [0.215, 0.87, 0.03], [0.14, 0, -0.26], undefined, false);
    // 口鼻
    addPart(new THREE.SphereGeometry(0.23, 48, 36), materials[0], [0, 0.33, 0.36], undefined, [1.12, 0.8, 0.92]);
    // 身体
    addPart(new THREE.SphereGeometry(0.37, 48, 36), materials[0], [0, -0.26, 0], undefined, [1.02, 1.04, 0.94]);
    // 手臂
    addPart(new THREE.CapsuleGeometry(0.08, 0.26, 8, 16), materials[0], [-0.37, -0.18, 0.04], [0, 0, 0.55]);
    addPart(new THREE.CapsuleGeometry(0.08, 0.26, 8, 16), materials[0], [0.37, -0.18, 0.04], [0, 0, -0.55]);
    // 脚
    addPart(new THREE.SphereGeometry(0.135, 32, 24), materials[0], [-0.16, -0.58, 0.06], undefined, [1, 0.82, 1.18]);
    addPart(new THREE.SphereGeometry(0.135, 32, 24), materials[0], [0.16, -0.58, 0.06], undefined, [1, 0.82, 1.18]);
    // 尾巴
    addPart(new THREE.SphereGeometry(0.1, 24, 18), materials[0], [0, -0.4, -0.34], undefined, [1, 1, 1.2]);

    // 眼睛：黑珠 + 一点高光
    addPart(new THREE.SphereGeometry(0.058, 24, 20), darkMat, [-0.158, 0.53, 0.428], undefined, undefined, false);
    addPart(new THREE.SphereGeometry(0.058, 24, 20), darkMat, [0.158, 0.53, 0.428], undefined, undefined, false);
    addPart(new THREE.SphereGeometry(0.017, 12, 10), glossMat, [-0.143, 0.548, 0.472], undefined, undefined, false);
    addPart(new THREE.SphereGeometry(0.017, 12, 10), glossMat, [0.176, 0.548, 0.472], undefined, undefined, false);
    // 鼻子
    addPart(new THREE.SphereGeometry(0.034, 16, 12), darkMat, [0, 0.4, 0.55], undefined, [1.2, 0.9, 0.8], false);

    // 露齿笑：暗色口腔 + 一排小牙
    addPart(new THREE.SphereGeometry(0.16, 32, 24), darkMat, [0, 0.3, 0.535], undefined, [1.0, 0.5, 0.22], false);
    for (let i = 0; i < 6; i++) {
      addPart(
        new THREE.BoxGeometry(0.026, 0.04, 0.012),
        toothMat,
        [-0.0775 + i * 0.031, 0.303, 0.578],
        undefined,
        undefined,
        false,
      );
    }

    /* ── 脚下的材质样本 ── */
    const swatches = new THREE.Group();
    swatches.position.set(0.42, -0.62, 0.6);
    scene.add(swatches);

    const swatchMeshes: THREE.Mesh[] = [];
    const hits: THREE.Mesh[] = [];
    const hitMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    MATS.forEach((_, i) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 24), materials[i]);
      mesh.position.set((i - (MATS.length - 1) / 2) * 0.34, 0, 0);
      swatches.add(mesh);
      swatchMeshes.push(mesh);

      // 小球的点击热区比本体大一点，手机上也好点
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), hitMat);
      hit.position.copy(mesh.position);
      swatches.add(hit);
      hits.push(hit);
    });

    /* ── 脚下的光池，把玩具“放”在地上 ── */
    const poolTex = softPoolTexture();
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 1.5),
      new THREE.MeshBasicNodeMaterial({ map: poolTex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0.42, -0.7, 0.1);
    scene.add(pool);

    /* ── 拖拽旋转 + 小球点击 ── */
    let yaw = 0.16;
    let pitch = -0.04;
    let vel = 0;
    let dragging = false;
    let moved = 0;
    let lastX = 0;
    let lastY = 0;
    let pop = 0;
    let applied = -1; // 首帧就应用当前材质

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const pick = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(hits, false)[0];
      if (hit) {
        const idx = hits.indexOf(hit.object as THREE.Mesh);
        if (idx >= 0) selectRef.current(idx);
      }
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      moved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      vel = 0;
      el.style.cursor = 'grabbing';
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      moved += Math.abs(dx) + Math.abs(dy);
      yaw += dx * 0.0062;
      pitch = Math.max(-0.6, Math.min(0.6, pitch + dy * 0.005));
      vel = dx * 0.0018;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      el.style.cursor = 'grab';
      if (moved < 6) pick(e.clientX, e.clientY);
    };

    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);

    /* ── 循环 ── */
    const tick = () => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);

      const sel = state.current.selected;
      if (sel !== applied) {
        // 换材质：所有可着色部件一起换，玩具像被“换皮”
        applied = sel;
        bodyParts.forEach((p) => { p.material = materials[sel]; });
        pop = 1;
      }

      roughUniform.value = state.current.rough;

      if (!dragging) {
        if (state.current.spin) yaw += 0.0045 + vel;
        else yaw += vel;
        vel *= 0.93;
      }
      toy.rotation.y = yaw;
      toy.rotation.x = pitch;

      pop *= 0.9;
      toy.scale.setScalar(1 + pop * 0.045);

      // 样本球：选中的抬起来一点
      swatchMeshes.forEach((m, i) => {
        const target = i === sel ? 1.34 : 1;
        const cur = m.scale.x;
        const next = cur + (target - cur) * 0.16;
        m.scale.setScalar(next);
        const ty = i === sel ? 0.07 : 0;
        m.position.y += (ty - m.position.y) * 0.16;
      });

      renderer.render(scene, camera);
    };

    renderer.init().then(() => {
      if (disposed) return;
      const backend = (renderer as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend;
      onRenderer(backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2');
      tick();
    });

    const onResize = () => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      fit();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else (m as THREE.Material).dispose();
        }
      });
      materials.forEach((m) => m.dispose());
      darkMat.dispose(); toothMat.dispose(); glossMat.dispose(); hitMat.dispose();
      poolTex.dispose();
      renderer.dispose();
      el.innerHTML = '';
    };
  }, [onRenderer]);

  return <div ref={host} style={{ position: 'absolute', inset: 0, touchAction: 'none' }} />;
}