import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import {
  abs, float, Fn, fract, length, mix, mx_fractal_noise_float, mx_noise_float,
  positionLocal, sin, smoothstep, uniform, vec3,
} from 'three/tsl';
import { ExhibitFrame } from '../components/ExhibitFrame';
import '../styles/tsl.css';

type Preset = {
  key: string;
  name: string;
  note: string;
  build: () => { color: unknown; roughness: unknown; metalness: number };
};

const MATS: Preset[] = [
  {
    key: 'wood',
    name: '木纹',
    note: '年轮 = 径向距离 + 噪声扰动',
    build: () => {
      const p = positionLocal;
      const r = length(vec3(p.x, p.z, float(0)));
      const warp = mx_noise_float(p.mul(1.6)).mul(0.55);
      const rings = fract(r.mul(7.4).add(warp));
      const band = smoothstep(float(0.34), float(0.52), rings).add(smoothstep(float(0.62), float(0.86), rings)).mul(0.6);
      const grain = mx_noise_float(p.mul(vec3(26, 3.2, 26))).mul(0.18);
      const c = mix(vec3(0.17, 0.09, 0.05), vec3(0.72, 0.45, 0.22), band.add(grain).clamp());
      const roughness = mix(float(0.44), float(0.78), band);
      return { color: c, roughness, metalness: 0.0 };
    },
  },
  {
    key: 'marble',
    name: '大理石',
    note: '纹理由噪声扭折的正弦脉',
    build: () => {
      const p = positionLocal;
      const n1 = mx_fractal_noise_float(p.mul(2.6), float(4), float(2.0), float(0.55));
      const n2 = mx_fractal_noise_float(p.mul(7.4), float(3), float(2.0), float(0.5));
      const warp = sin(p.x.mul(2.2).add(p.y.mul(0.8)).add(n1.mul(5.2)));
      const vein = smoothstep(float(0.9), float(1.0), abs(warp));
      const vein2 = smoothstep(float(0.972), float(1.0), abs(sin(p.y.mul(9.0).add(n2.mul(7.5)))));
      const cloud = n2.mul(0.5).add(0.5).mul(0.12);
      const base = mix(vec3(0.95, 0.955, 0.965), vec3(0.79, 0.815, 0.845), cloud);
      const c = mix(base, vec3(0.38, 0.41, 0.45), vein.mul(0.8).add(vein2.mul(0.4)).clamp());
      return { color: c, roughness: mix(float(0.045), float(0.26), vein), metalness: 0.03 };
    },
  },
  {
    key: 'rust',
    name: '锈蚀',
    note: '噪声阈值决定氧化边界',
    build: () => {
      const p = positionLocal;
      const n = mx_fractal_noise_float(p.mul(3.1), float(5), float(2.0), float(0.6));
      const rust = smoothstep(float(0.18), float(0.62), n);
      const c = mix(vec3(0.24, 0.25, 0.27), vec3(0.62, 0.28, 0.1), rust);
      return { color: c, roughness: mix(float(0.28), float(0.92), rust), metalness: 0.35 };
    },
  },
  {
    key: 'ceramic',
    name: '陶瓷',
    note: '几乎无噪声，只留釉面渐变',
    build: () => {
      const p = positionLocal;
      const g = mx_fractal_noise_float(p.mul(0.9), float(3), float(2.0), float(0.5));
      const c = mix(vec3(0.95, 0.96, 0.97), vec3(0.74, 0.8, 0.85), g);
      return { color: c, roughness: float(0.08), metalness: 0.0 };
    },
  },
  {
    key: 'moire',
    name: '摩尔纹',
    note: '两组高频光栅的干涉',
    build: () => {
      const p = positionLocal;
      const rad = length(vec3(p.x, p.y, float(0)));
      const g1 = sin(rad.mul(46.0));
      const g2 = sin(rad.mul(51.0).add(p.y.mul(1.6)));
      const beat = g1.add(g2).mul(0.25).add(0.5);
      const c = mix(vec3(0.03, 0.035, 0.045), vec3(0.8, 0.86, 0.92), smoothstep(float(0.2), float(0.9), beat));
      return { color: c, roughness: float(0.16), metalness: 0.5 };
    },
  },
  {
    key: 'obsidian',
    name: '黑曜石',
    note: '暗色 + 锐利法线噪声',
    build: () => {
      const p = positionLocal;
      const n = mx_noise_float(p.mul(7.0));
      const c = mix(vec3(0.012, 0.014, 0.02), vec3(0.14, 0.16, 0.2), smoothstep(float(0.55), float(0.95), n));
      return { color: c, roughness: float(0.05), metalness: 0.72 };
    },
  },
];

function TslStage({
  selected,
  rough,
  spin,
  onRenderer,
}: {
  selected: number;
  rough: number;
  spin: boolean;
  onRenderer: (r: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ selected, rough, spin });
  state.current = { selected, rough, spin };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let raf = 0;

    const renderer = new THREE.WebGPURenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.appendChild(renderer.domElement);
    const roughUniform = uniform(0.5);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0.55, 7.3);
    camera.lookAt(0, 0, 0);

    const key = new THREE.DirectionalLight(0xffffff, 3.2);
    key.position.set(3.4, 5.2, 5.4);
    const fill = new THREE.DirectionalLight(0x9fc4ff, 1.5);
    fill.position.set(-5.4, -1.2, 2.6);
    const rim = new THREE.DirectionalLight(0xffd9a8, 2.2);
    rim.position.set(-1.4, 2.4, -5.6);
    scene.add(key, fill, rim, new THREE.AmbientLight(0x404650, 1.2));

    const geo = new THREE.SphereGeometry(0.86, 96, 96);
    const spheres: THREE.Mesh[] = [];
    const mats: THREE.MeshStandardNodeMaterial[] = [];

    MATS.forEach((preset, i) => {
      const built = preset.build();
      const mat = new THREE.MeshStandardNodeMaterial();
      mat.colorNode = built.color as never;
      mat.roughnessNode = mix(built.roughness as never, float(0.92), roughUniform as never);
      mat.metalness = built.metalness;
      mat.transparent = true;
      mat.opacity = 1;
      const mesh = new THREE.Mesh(geo, mat);
      const x = (i - (MATS.length - 1) / 2) * 1.62;
      mesh.position.set(x, 0, -Math.abs(x) * 0.12);
      scene.add(mesh);
      spheres.push(mesh);
      mats.push(mat);
    });

    // a thin halo that travels to whichever material is on stage
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.006, 8, 160),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.0, depthWrite: false }),
    );
    halo.rotation.x = Math.PI / 2.1;
    halo.position.set(0, -1.05, 1.5);
    scene.add(halo);

    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

    const tick = () => {
      if (disposed) return;
      const t = performance.now() / 1000;
      roughUniform.value = state.current.rough;
      const sel = state.current.selected;

      spheres.forEach((s, i) => {
        const isSel = i === sel;
        let tx: number, ty: number, tz: number, ts: number, op: number;

        if (isSel) {
          tx = 0;
          ty = 0.04 + Math.sin(t * 0.9) * 0.035;
          tz = 1.55;
          ts = 1.92;
          op = 1;
        } else {
          // the rest of the collection waits on two side racks
          const others: number[] = [];
          for (let k = 0; k < MATS.length; k++) if (k !== sel) others.push(k);
          const rank = others.indexOf(i);
          const leftSide = rank % 2 === 0;
          const column = others.filter((k, idx) => (idx % 2 === 0) === leftSide);
          const row = column.indexOf(i);
          const spread = (column.length - 1) / 2;
          ty = (spread - row) * 1.06;
          tx = (leftSide ? -1 : 1) * 3.1;
          tz = -0.85;
          ts = 0.33;
          op = 0.55;
        }

        // 缓动就位：位置、缩放、不透明度都走同一条插值，切换材质像镜头推拉
        s.position.x = lerp(s.position.x, tx, 0.075);
        s.position.y = lerp(s.position.y, ty, 0.075);
        s.position.z = lerp(s.position.z, tz, 0.075);
        const nextScale = lerp(s.scale.x, ts, 0.075);
        s.scale.setScalar(nextScale);
        mats[i].opacity = lerp(mats[i].opacity, op, 0.075);
        if (state.current.spin) s.rotation.y = t * (isSel ? 0.16 : 0.1);
      });

      const selMesh = spheres[sel];
      halo.position.x = lerp(halo.position.x, selMesh.position.x, 0.09);
      halo.position.z = lerp(halo.position.z, selMesh.position.z + 0.05, 0.09);
      halo.position.y = lerp(halo.position.y, -1.15 + selMesh.position.y * 0.2, 0.09);
      halo.rotation.z = t * 0.15;
      (halo.material as THREE.MeshBasicMaterial).opacity = lerp(
        (halo.material as THREE.MeshBasicMaterial).opacity,
        0.22,
        0.08,
      );

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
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
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.setAnimationLoop(null);
      geo.dispose();
      spheres.forEach((s) => (s.material as THREE.Material).dispose());
      halo.geometry.dispose();
      (halo.material as THREE.Material).dispose();
      renderer.dispose();
      el.innerHTML = '';
    };
  }, [onRenderer]);

  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}

export function TslPage() {
  const [selected, setSelected] = useState(1);
  const [rough, setRough] = useState(0.5);
  const [spin, setSpin] = useState(true);
  const [backend, setBackend] = useState('…');

  return (
    <ExhibitFrame
      index="06"
      title="表面纹理"
      latin="TSL Textures"
      lead="六种材质，零张贴图：年轮、石脉、锈迹、釉面、摩尔纹与黑曜石，全部由着色器节点算出来。点一个材质，它会被推到台前。"
      meta={[{ k: '材质', v: '6' }, { k: '节点', v: 'TSL' }, { k: '渲染', v: backend }]}
      hud={<><span>BACKEND <b>{backend}</b></span><span>ROUGH <b>{rough.toFixed(2)}</b></span><span>MATERIAL <b>{MATS[selected].name}</b></span></>}
      split={<><b>程序化材质台</b>颜色与粗糙度都是节点，不是贴图。</>}
      stage={<TslStage selected={selected} rough={rough} spin={spin} onRenderer={setBackend} />}
      dock={
        <>
          {MATS.map((m, i) => (
            <button key={m.key} className="ex-btn" data-on={selected === i} onClick={() => setSelected(i)}>{m.name}</button>
          ))}
          <span className="ex-dock__label">粗糙</span>
          {[['釉', 0.18], ['中', 0.5], ['糙', 0.82]].map(([l, v]) => (
            <button key={l as string} className="ex-btn" data-on={Math.abs(rough - (v as number)) < 0.01} onClick={() => setRough(v as number)}>{l as string}</button>
          ))}
          <button className="ex-btn" data-on={spin} onClick={() => setSpin((v) => !v)}>旋转</button>
        </>
      }
      notes={[
        { k: 'NODE', t: '材质是程序', d: '每个材质只有几行节点：径向距离、噪声、阈值、混合，没有一张位图。' },
        { k: 'NOISE', t: '两种噪声就够', d: '分形噪声做宏观起伏，单层噪声做细节颗粒；参数决定它是木头还是锈。' },
        { k: 'BACKEND', t: '同一套节点两种后端', d: 'TSL 编译到 WGSL 或 GLSL，浏览器支持 WebGPU 时走 WebGPU，否则退回 WebGL 2。' },
        { k: 'LIGHT', t: '三点光', d: '主光、冷补光、暖轮廓光，让暗色材质也有可读的边缘。' },
      ]}
    />
  );
}