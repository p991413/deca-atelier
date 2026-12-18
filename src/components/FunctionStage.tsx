import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { CompiledExpr } from '../lib/mathExpr';
import { compileExpr } from '../lib/mathExpr';

export type FnItem = {
  id: string;
  expr: string;
  color: string;
  visible: boolean;
};

export type CompiledItem = FnItem & {
  fn: CompiledExpr | null;
  error: string | null;
};

export type Style3D = 'hybrid' | 'surface' | 'wire';

const GRID_3D = 64; // 65x65 采样点，兼顾曲面细腻度与实时 60fps 演化

type SurfaceEntry = {
  id: string;
  color: string;
  mesh: THREE.Mesh;
  wire: THREE.LineSegments;
  geo: THREE.BufferGeometry;
  wireGeo: THREE.BufferGeometry;
  baseColor: THREE.Color;
  darkColor: THREE.Color;
  brightColor: THREE.Color;
};

function buildIsoIndices(n: number) {
  // 仅保留横纵正交网格线（跳过斜对角线），观感更像精密等高线测绘
  const step = 2;
  const idx: number[] = [];
  const stride = n + 1;
  for (let iy = 0; iy <= n; iy += step) {
    for (let ix = 0; ix < n; ix++) {
      const a = iy * stride + ix;
      idx.push(a, a + 1);
    }
  }
  for (let ix = 0; ix <= n; ix += step) {
    for (let iy = 0; iy < n; iy++) {
      const a = iy * stride + ix;
      idx.push(a, a + stride);
    }
  }
  return idx;
}

function axisSprite(text: string, color: string) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.font = '500 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.78 });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.45, 0.45, 1);
  return { sp, tex, mat };
}

export function Function3DStage({
  items,
  domain,
  style3d,
  animate,
  resetTick,
  onFps,
}: {
  items: CompiledItem[];
  domain: number;
  style3d: Style3D;
  animate: boolean;
  resetTick: number;
  onFps: (fps: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ items, domain, style3d, animate });
  stateRef.current = { items, domain, style3d, animate };
  const resetViewRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    resetViewRef.current?.();
  }, [resetTick]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, el.clientWidth / el.clientHeight, 0.1, 200);

    let yaw = 0.68;
    let pitch = 0.52;
    let zoom = 1;
    let targetZoom = 1;
    let yawVel = 0;

    const updateCam = () => {
      const dist = 11.4 * zoom;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist,
      );
      camera.lookAt(0, 0.15, 0);
    };
    updateCam();

    resetViewRef.current = () => {
      yaw = 0.68;
      pitch = 0.52;
      targetZoom = 1;
      yawVel = 0;
    };

    scene.add(new THREE.AmbientLight(0xd6e9ff, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(6, 10, 5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x70c8ff, 0.65);
    rimLight.position.set(-7, -3, -6);
    scene.add(rimLight);

    // 坐标系底盘参考网格（归一化到 [-4, 4] 世界空间）
    const WORLD_R = 4.0;
    const floorGrid = new THREE.GridHelper(WORLD_R * 2, 16, 0x2f5f7a, 0x132430);
    floorGrid.position.y = -2.2;
    (floorGrid.material as THREE.Material).transparent = true;
    (floorGrid.material as THREE.Material).opacity = 0.55;
    scene.add(floorGrid);

    // XYZ 坐标轴线（Z_math 垂直向上，Y_math 沿屏幕纵深）
    const axisGeo = new THREE.BufferGeometry();
    axisGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          -WORLD_R - 0.3, 0, 0, WORLD_R + 0.3, 0, 0,
          0, -2.2, 0, 0, 2.8, 0,
          0, 0, -WORLD_R - 0.3, 0, 0, WORLD_R + 0.3,
        ],
        3,
      ),
    );
    axisGeo.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        [
          0.56, 0.85, 1.0, 0.56, 0.85, 1.0,
          1.0, 1.0, 1.0, 1.0, 1.0, 1.0,
          1.0, 0.82, 0.66, 1.0, 0.82, 0.66,
        ],
        3,
      ),
    );
    const axisMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38 });
    scene.add(new THREE.LineSegments(axisGeo, axisMat));

    const lblX = axisSprite('X', 'rgba(143,217,255,0.85)');
    lblX.sp.position.set(WORLD_R + 0.65, 0, 0);
    const lblY = axisSprite('Y', 'rgba(255,210,168,0.85)');
    lblY.sp.position.set(0, 0, WORLD_R + 0.65);
    const lblZ = axisSprite('Z', 'rgba(255,255,255,0.85)');
    lblZ.sp.position.set(0, 3.1, 0);
    scene.add(lblX.sp, lblY.sp, lblZ.sp);

    // 共享网格拓扑（三角形 + 正交等高线）
    const vertsPerSurf = (GRID_3D + 1) * (GRID_3D + 1);
    const triIdx: number[] = [];
    const stride = GRID_3D + 1;
    for (let iy = 0; iy < GRID_3D; iy++) {
      for (let ix = 0; ix < GRID_3D; ix++) {
        const a = iy * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        triIdx.push(a, c, b, b, c, d);
      }
    }
    const isoIdx = buildIsoIndices(GRID_3D);

    const surfaces = new Map<string, SurfaceEntry>();

    const getOrCreateSurface = (item: CompiledItem): SurfaceEntry => {
      const existing = surfaces.get(item.id);
      if (existing) {
        if (existing.color !== item.color) {
          existing.color = item.color;
          existing.baseColor.set(item.color);
          existing.darkColor.copy(existing.baseColor).multiplyScalar(0.22);
          existing.brightColor.copy(existing.baseColor).lerp(new THREE.Color('#ffffff'), 0.48);
          (existing.wire.material as THREE.LineBasicMaterial).color.set(item.color);
        }
        return existing;
      }

      const pos = new Float32Array(vertsPerSurf * 3);
      const col = new Float32Array(vertsPerSurf * 3);
      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(pos, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const colAttr = new THREE.BufferAttribute(col, 3);
      colAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('color', colAttr);
      geo.setIndex(triIdx);

      const meshMat = new THREE.MeshPhongMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.44,
        shininess: 48,
        specular: new THREE.Color('#ffffff'),
        depthWrite: true,
      });
      const mesh = new THREE.Mesh(geo, meshMat);
      scene.add(mesh);

      const wireGeo = new THREE.BufferGeometry();
      wireGeo.setAttribute('position', posAttr);
      wireGeo.setIndex(isoIdx);
      const wireMat = new THREE.LineBasicMaterial({
        color: item.color,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const wire = new THREE.LineSegments(wireGeo, wireMat);
      scene.add(wire);

      const baseColor = new THREE.Color(item.color);
      const darkColor = baseColor.clone().multiplyScalar(0.22);
      const brightColor = baseColor.clone().lerp(new THREE.Color('#ffffff'), 0.48);

      const entry: SurfaceEntry = {
        id: item.id,
        color: item.color,
        mesh,
        wire,
        geo,
        wireGeo,
        baseColor,
        darkColor,
        brightColor,
      };
      surfaces.set(item.id, entry);
      return entry;
    };

    const vars = { x: 0, y: 0, r: 0, t: 0 };
    const tmpCol = new THREE.Color();

    const updateSurfaces = (t: number) => {
      const { items: curItems, domain: dom, style3d: st } = stateRef.current;
      const activeIds = new Set(curItems.map((it) => it.id));

      for (const [id, s] of surfaces.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(s.mesh, s.wire);
          s.geo.dispose();
          s.wireGeo.dispose();
          (s.mesh.material as THREE.Material).dispose();
          (s.wire.material as THREE.Material).dispose();
          surfaces.delete(id);
        }
      }

      const scaleXY = WORLD_R / Math.max(0.5, dom);
      const scaleZ = Math.min(1.35, 3.6 / Math.max(1.5, dom));
      const zClamp = 3.6;

      curItems.forEach((item) => {
        const entry = getOrCreateSurface(item);
        const show = item.visible && item.fn !== null;
        entry.mesh.visible = show && st !== 'wire';
        entry.wire.visible = show && st !== 'surface';

        const meshMat = entry.mesh.material as THREE.MeshPhongMaterial;
        meshMat.opacity = st === 'surface' ? 0.86 : 0.42;

        if (!show || !item.fn) return;

        const posAttr = entry.geo.getAttribute('position') as THREE.BufferAttribute;
        const colAttr = entry.geo.getAttribute('color') as THREE.BufferAttribute;
        const pArr = posAttr.array as Float32Array;
        const cArr = colAttr.array as Float32Array;

        let zMin = Infinity;
        let zMax = -Infinity;
        let ptr = 0;

        for (let iy = 0; iy <= GRID_3D; iy++) {
          const my = ((iy / GRID_3D) * 2 - 1) * dom;
          for (let ix = 0; ix <= GRID_3D; ix++) {
            const mx = ((ix / GRID_3D) * 2 - 1) * dom;
            vars.x = mx;
            vars.y = my;
            vars.r = Math.hypot(mx, my);
            vars.t = t;
            let mz = item.fn(vars);
            if (!Number.isFinite(mz)) mz = 0;
            const wz = Math.max(-zClamp, Math.min(zClamp, mz * scaleZ));
            if (wz < zMin) zMin = wz;
            if (wz > zMax) zMax = wz;

            pArr[ptr] = mx * scaleXY;
            pArr[ptr + 1] = wz;
            pArr[ptr + 2] = my * scaleXY;
            ptr += 3;
          }
        }

        const span = Math.max(0.25, zMax - zMin);
        for (let i = 0; i < vertsPerSurf; i++) {
          const u = Math.max(0, Math.min(1, (pArr[i * 3 + 1] - zMin) / span));
          if (u < 0.5) tmpCol.copy(entry.darkColor).lerp(entry.baseColor, u * 2);
          else tmpCol.copy(entry.baseColor).lerp(entry.brightColor, (u - 0.5) * 2);
          cArr[i * 3] = tmpCol.r;
          cArr[i * 3 + 1] = tmpCol.g;
          cArr[i * 3 + 2] = tmpCol.b;
        }

        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
        entry.geo.computeVertexNormals();
      });
    };

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      yawVel = 0;
      el.style.cursor = 'grabbing';
    };
    const onUp = () => {
      dragging = false;
      el.style.cursor = 'grab';
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      yaw -= dx * 0.0065;
      yawVel = -dx * 0.002;
      pitch = Math.max(-1.15, Math.min(1.25, pitch + dy * 0.0055));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetZoom = Math.max(0.55, Math.min(1.9, targetZoom + e.deltaY * 0.0007));
    };

    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);

    let lastNow = performance.now();
    let fpsAcc = 0;
    let fpsN = 0;
    let simT = 0;

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;
      fpsAcc += 1 / Math.max(0.001, dt);
      fpsN += 1;
      if (fpsN >= 20) {
        onFps(Math.round(fpsAcc / fpsN));
        fpsAcc = 0;
        fpsN = 0;
      }

      if (stateRef.current.animate) simT += dt;
      updateSurfaces(simT);

      if (!dragging) {
        yaw += yawVel + (stateRef.current.animate ? dt * 0.14 : 0);
        yawVel *= 0.93;
      }
      zoom += (targetZoom - zoom) * 0.14;
      updateCam();
      renderer.render(scene, camera);
    };
    render();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      resetViewRef.current = null;

      for (const s of surfaces.values()) {
        s.geo.dispose();
        s.wireGeo.dispose();
        (s.mesh.material as THREE.Material).dispose();
        (s.wire.material as THREE.Material).dispose();
      }
      surfaces.clear();
      floorGrid.geometry.dispose();
      (floorGrid.material as THREE.Material).dispose();
      axisGeo.dispose();
      axisMat.dispose();
      [lblX, lblY, lblZ].forEach((l) => { l.tex.dispose(); l.mat.dispose(); });
      renderer.dispose();
      el.innerHTML = '';
    };
  }, [onFps]);

  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}

/* ── 2D 多函数实时曲线画布 ───────────────────────────────── */

function niceStep(range: number) {
  const rough = range / 8;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const f = rough / pow10;
  if (f < 1.5) return pow10;
  if (f < 3.5) return 2 * pow10;
  if (f < 7.5) return 5 * pow10;
  return 10 * pow10;
}

export function Function2DStage({
  items,
  domain,
  animate,
  resetTick,
  onFps,
}: {
  items: CompiledItem[];
  domain: number;
  animate: boolean;
  resetTick: number;
  onFps: (fps: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ items, domain, animate });
  stateRef.current = { items, domain, animate };
  const [readout, setReadout] = useState<{ x: number; vals: { color: string; y: number }[] } | null>(null);
  const viewRef = useRef({ cx: 0, cy: 0, spanX: domain * 2 });

  useEffect(() => {
    viewRef.current = { cx: 0, cy: 0, spanX: domain * 2 };
  }, [domain, resetTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 1;
    let h = 1;
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect || !rect.width) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const pointer = { inside: false, px: 0, py: 0 };
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = 'grabbing';
    };
    const onUp = () => {
      dragging = false;
      canvas.style.cursor = 'crosshair';
    };
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      pointer.px = e.clientX - rect.left;
      pointer.py = e.clientY - rect.top;

      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        const scale = viewRef.current.spanX / Math.max(1, w);
        viewRef.current.cx -= dx * scale;
        viewRef.current.cy += dy * scale;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };
    const onLeave = () => {
      pointer.inside = false;
      setReadout(null);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0011);
      viewRef.current.spanX = Math.max(1.5, Math.min(80, viewRef.current.spanX * factor));
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove, { passive: true });

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);

    let lastNow = performance.now();
    let fpsAcc = 0;
    let fpsN = 0;
    let simT = 0;
    let tickUi = 0;
    const vars = { x: 0, t: 0 };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!visible || w < 4 || h < 4) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;
      fpsAcc += 1 / Math.max(0.001, dt);
      fpsN += 1;
      if (fpsN >= 20) {
        onFps(Math.round(fpsAcc / fpsN));
        fpsAcc = 0;
        fpsN = 0;
      }

      if (stateRef.current.animate) simT += dt;

      const { cx, cy, spanX } = viewRef.current;
      const pxPerUnit = w / spanX;
      const spanY = h / pxPerUnit;
      const xMin = cx - spanX / 2;
      const xMax = cx + spanX / 2;
      const yMin = cy - spanY / 2;
      const yMax = cy + spanY / 2;

      const toPx = (wx: number) => (wx - cx) * pxPerUnit + w / 2;
      const toPy = (wy: number) => h / 2 - (wy - cy) * pxPerUnit;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);

      // 网格与刻度
      const step = niceStep(spanX);
      ctx.lineWidth = 1;
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';

      const gxStart = Math.ceil(xMin / step) * step;
      for (let gx = gxStart; gx <= xMax; gx += step) {
        const x = toPx(gx);
        const isZero = Math.abs(gx) < step * 1e-4;
        ctx.strokeStyle = isZero ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.065)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();

        if (!isZero) {
          const ly = Math.max(8, Math.min(h - 18, toPy(0) + 6));
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.fillText(Number(gx.toFixed(3)).toString(), x, ly);
        }
      }

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const gyStart = Math.ceil(yMin / step) * step;
      for (let gy = gyStart; gy <= yMax; gy += step) {
        const y = toPy(gy);
        const isZero = Math.abs(gy) < step * 1e-4;
        ctx.strokeStyle = isZero ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.065)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();

        if (!isZero) {
          const lx = Math.max(32, Math.min(w - 8, toPx(0) - 8));
          ctx.fillStyle = 'rgba(255,255,255,0.34)';
          ctx.fillText(Number(gy.toFixed(3)).toString(), lx, y);
        }
      }

      // 绘制每条激活的函数曲线
      const samples = Math.min(1100, Math.max(360, Math.round(w * 0.9)));
      const activeItems = stateRef.current.items.filter((it) => it.visible && it.fn);

      activeItems.forEach((item, idx) => {
        if (!item.fn) return;
        ctx.save();
        ctx.strokeStyle = item.color;
        ctx.lineWidth = idx === 0 ? 2.2 : 1.85;
        ctx.shadowColor = item.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();

        let penDown = false;
        let prevY = 0;

        for (let i = 0; i <= samples; i++) {
          const u = i / samples;
          const wx = xMin + u * spanX;
          vars.x = wx;
          vars.t = simT;
          const wy = item.fn(vars);
          if (!Number.isFinite(wy) || Math.abs(wy - cy) > spanY * 3.5) {
            penDown = false;
            continue;
          }
          const py = toPy(wy);
          const px = toPx(wx);
          // 间断点检测（如 tan(x) 垂直渐近线）
          if (penDown && Math.abs(wy - prevY) > spanY * 0.85) {
            penDown = false;
          }
          if (!penDown) {
            ctx.moveTo(px, py);
            penDown = true;
          } else {
            ctx.lineTo(px, py);
          }
          prevY = wy;
        }
        ctx.stroke();
        ctx.restore();
      });

      // 鼠标十字准星与交点读数
      if (pointer.inside) {
        const hoverX = cx + (pointer.px - w / 2) / pxPerUnit;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pointer.px, 0);
        ctx.lineTo(pointer.px, h);
        ctx.stroke();
        ctx.setLineDash([]);

        const vals: { color: string; y: number }[] = [];
        activeItems.forEach((item) => {
          if (!item.fn) return;
          vars.x = hoverX;
          vars.t = simT;
          const yVal = item.fn(vars);
          if (!Number.isFinite(yVal)) return;
          vals.push({ color: item.color, y: yVal });
          const py = toPy(yVal);
          if (py >= -20 && py <= h + 20) {
            ctx.fillStyle = '#000';
            ctx.strokeStyle = item.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pointer.px, py, 4.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        });

        tickUi++;
        if (tickUi % 2 === 0) setReadout({ x: hoverX, vals });
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
    };
  }, [onFps]);

  return (
    <>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      {readout && (
        <div className="fn-readout">
          <span>x = <b>{readout.x.toFixed(2)}</b></span>
          {readout.vals.map((v, i) => (
            <span key={i}>
              <i style={{ background: v.color }} />
              <b>{v.y.toFixed(2)}</b>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

/* ── 画廊卡片迷你矢量预览（2D 曲线 / 3D 等角投影网格） ──────── */

export function MiniPlotThumb({
  mode,
  exprs,
  colors,
}: {
  mode: '3d' | '2d';
  exprs: string[];
  colors: string[];
}) {
  const paths = useMemo(() => {
    const W = 240;
    const H = 112;

    if (mode === '2d') {
      const compiled = exprs.map((e) => compileExpr(e, ['x', 't']));
      return compiled.map((res, idx) => {
        if (!res.ok) return { d: '', color: colors[idx] || '#8fd9ff' };
        let d = '';
        let pen = false;
        let prevY = 0;
        const N = 80;
        for (let i = 0; i <= N; i++) {
          const x = ((i / N) * 2 - 1) * 4.5;
          const y = res.fn({ x, t: 0.6 });
          if (!Number.isFinite(y) || Math.abs(y) > 5) {
            pen = false;
            continue;
          }
          if (pen && Math.abs(y - prevY) > 3.2) pen = false;
          const px = (i / N) * W;
          const py = H / 2 - (y / 3.2) * (H * 0.42);
          d += `${pen ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`;
          pen = true;
          prevY = y;
        }
        return { d, color: colors[idx] || '#8fd9ff' };
      });
    }

    // 3D 等角投影网格线框
    const compiled = compileExpr(exprs[0] || '0', ['x', 'y', 'r', 't']);
    if (!compiled.ok) return [];
    const M = 16;
    const dom = 3.2;
    const proj = (x: number, y: number, z: number): [number, number] => {
      const sx = (x - y) * 0.86;
      const sy = (x + y) * 0.42 - z * 0.72;
      return [W / 2 + sx * 19, H / 2 + 4 + sy * 15];
    };

    let d = '';
    const sampleZ = (mx: number, my: number) => {
      const v = compiled.fn({ x: mx, y: my, r: Math.hypot(mx, my), t: 0.5 });
      return Number.isFinite(v) ? Math.max(-2.2, Math.min(2.2, v)) : 0;
    };

    for (let iy = 0; iy <= M; iy += 2) {
      const my = ((iy / M) * 2 - 1) * dom;
      for (let ix = 0; ix <= M; ix++) {
        const mx = ((ix / M) * 2 - 1) * dom;
        const [px, py] = proj(mx, my, sampleZ(mx, my));
        d += `${ix === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      }
    }
    for (let ix = 0; ix <= M; ix += 2) {
      const mx = ((ix / M) * 2 - 1) * dom;
      for (let iy = 0; iy <= M; iy++) {
        const my = ((iy / M) * 2 - 1) * dom;
        const [px, py] = proj(mx, my, sampleZ(mx, my));
        d += `${iy === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      }
    }
    return [{ d, color: colors[0] || '#8fd9ff' }];
  }, [mode, exprs, colors]);

  return (
    <svg className="fn-thumb" viewBox="0 0 240 112" aria-hidden>
      <line x1="0" y1="56" x2="240" y2="56" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
      <line x1="120" y1="0" x2="120" y2="112" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
      {paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill="none"
          stroke={p.color}
          strokeWidth={mode === '3d' ? 0.9 : 1.6}
          strokeOpacity={mode === '3d' ? 0.65 : 0.92}
        />
      ))}
    </svg>
  );
}
