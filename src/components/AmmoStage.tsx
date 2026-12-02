/* Ammo.js 展区舞台：three.js 渲染 + Bullet（WASM）求解的一个玻璃箱。
 *
 * 一个 6×6×6 的线框箱体，48 个刚体在箱内下落、堆叠；点一下箱内，冲量把它们打散。
 * 物理全部由 Ammo 计算，three 只负责把 btTransform 抄到 mesh 上。
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/* ────────────────────────── Ammo 的类型面 ────────────────────────── */

type AmmoVec3 = {
  x(): number;
  y(): number;
  z(): number;
  setValue(x: number, y: number, z: number): void;
};
type AmmoQuat = {
  x(): number;
  y(): number;
  z(): number;
  w(): number;
  setValue(x: number, y: number, z: number, w: number): void;
};
type AmmoTransform = {
  setIdentity(): void;
  getOrigin(): AmmoVec3;
  getRotation(): AmmoQuat;
  setOrigin(v: AmmoVec3): void;
  setRotation(q: AmmoQuat): void;
};
type AmmoMotionState = {
  getWorldTransform(t: AmmoTransform): void;
  setWorldTransform(t: AmmoTransform): void;
};
type AmmoShape = {
  calculateLocalInertia(mass: number, inertia: AmmoVec3): void;
  setMargin(m: number): void;
};
type AmmoBody = {
  getCenterOfMassTransform(): AmmoTransform;
  applyCentralImpulse(v: AmmoVec3): void;
  applyTorqueImpulse(v: AmmoVec3): void;
  setWorldTransform(t: AmmoTransform): void;
  getLinearVelocity(): AmmoVec3;
  setLinearVelocity(v: AmmoVec3): void;
  setAngularVelocity(v: AmmoVec3): void;
  setFriction(n: number): void;
  setRestitution(n: number): void;
  setDamping(lin: number, ang: number): void;
  setSleepingThresholds(lin: number, ang: number): void;
  setUserIndex(i: number): void;
  getUserIndex(): number;
  activate(force?: boolean): void;
  isActive(): boolean;
};
type AmmoContactPoint = {
  getAppliedImpulse(): number;
  getPositionWorldOnB(): AmmoVec3;
};
type AmmoManifold = {
  getBody0(): { getUserIndex(): number };
  getBody1(): { getUserIndex(): number };
  getNumContacts(): number;
  getContactPoint(i: number): AmmoContactPoint;
};
type AmmoDispatcher = {
  getNumManifolds(): number;
  getManifoldByIndexInternal(i: number): AmmoManifold;
};
type AmmoWorld = {
  setGravity(v: AmmoVec3): void;
  addRigidBody(b: AmmoBody): void;
  removeRigidBody(b: AmmoBody): void;
  stepSimulation(dt: number, maxSubSteps: number, fixedTimeStep: number): number;
  getDispatcher(): AmmoDispatcher;
};

type AmmoApi = {
  btVector3: new (x?: number, y?: number, z?: number) => AmmoVec3;
  btQuaternion: new (x?: number, y?: number, z?: number, w?: number) => AmmoQuat;
  btTransform: new () => AmmoTransform;
  btDefaultMotionState: new (start?: AmmoTransform) => AmmoMotionState;
  btBoxShape: new (half: AmmoVec3) => AmmoShape;
  btSphereShape: new (r: number) => AmmoShape;
  btCylinderShapeZ: new (half: AmmoVec3) => AmmoShape;
  btRigidBodyConstructionInfo: new (
    mass: number,
    ms: AmmoMotionState,
    shape: AmmoShape,
    inertia: AmmoVec3,
  ) => unknown;
  btRigidBody: new (ci: unknown) => AmmoBody;
  btDefaultCollisionConfiguration: new () => unknown;
  btCollisionDispatcher: new (cfg: unknown) => unknown;
  btDbvtBroadphase: new () => unknown;
  btSequentialImpulseConstraintSolver: new () => unknown;
  btDiscreteDynamicsWorld: new (
    dispatcher: unknown,
    broadphase: unknown,
    solver: unknown,
    config: unknown,
  ) => AmmoWorld;
  destroy(obj: unknown): void;
};

declare global {
  interface Window {
    Ammo?: (options?: Record<string, unknown>) => Promise<AmmoApi>;
  }
}

/* ────────────────────────── 常量 ────────────────────────── */

const STEP = 1 / 60;
const MAX_STEPS = 4; // 每帧最多补 4 个物理步
const G = 9.8;
const BODY_COUNT = 48;
const HALF = 3; // 箱体内壁半尺寸
const WALL_T = 0.12;

const SPARK_POOL = 20;
const SPARK_MAX = 0.6;
const CALM_DROP_EVERY = 3.2; // 秒：全场安静这么久就补投一次

// 爆米花：静止够久 —— 延时 —— 弹一次，弹 1~2 次后冷却
const REST_SPEED = 0.42; // m/s，低于它算“静止”
const REST_TIME = 1.2; // 秒
const POP_COOLDOWN = 3; // 秒
const POP_GAP = 0.34; // 秒：全场一次只弹一颗，不然像机枪

const REST_CONSTRUCT = 0.4;
const BODY_TINTS = [0xd6e1e6, 0xbfced5, 0xa4b7c0, 0x8a9ea8, 0xe3dccd, 0xeef0f2];
const ORB_TINTS = [0x63e4ff, 0xffb27a];

/* ────────────────────────── 工具 ────────────────────────── */

let rngState = 0x2f6e2b1;
function seedRandom(n: number) {
  rngState = n >>> 0;
}
/** 确定性伪随机：同一颗种子得到的堆叠完全一致，方便调构图。 */
function rnd() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}
const rand = (a: number, b: number) => a + rnd() * (b - a);

let ammoPromise: Promise<AmmoApi> | null = null;

function loadAmmo(): Promise<AmmoApi> {
  if (ammoPromise) return ammoPromise;
  ammoPromise = new Promise<AmmoApi>((resolve, reject) => {
    const boot = () => {
      const factory = window.Ammo;
      if (!factory) {
        ammoPromise = null;
        reject(new Error('Ammo factory missing'));
        return;
      }
      factory()
        .then((mod) => resolve(mod))
        .catch((err: unknown) => {
          ammoPromise = null;
          reject(err);
        });
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-ammo-loader]');
    if (existing) {
      if (window.Ammo) boot();
      else existing.addEventListener('load', boot, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = '/vendor/ammo/ammo.wasm.js';
    script.async = true;
    script.dataset.ammoLoader = '1';
    script.addEventListener('load', boot, { once: true });
    script.addEventListener(
      'error',
      () => {
        ammoPromise = null;
        reject(new Error('Ammo script failed'));
      },
      { once: true },
    );
    document.head.appendChild(script);
  });
  return ammoPromise;
}

/** 柔光贴图：纯 canvas 生成，不引位图文件。 */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.7)');
    g.addColorStop(0.52, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 落点柔光：给堆叠的刚体脚下垫一层极淡的光池。 */
function makePoolTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.09)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ────────────────────────── 导出 ────────────────────────── */

export type AmmoStats = {
  bodies: number;
  awake: number;
  gravity: number;
  step: number;
  frameMs: number;
  contacts: number;
  pops: number;
};

export type AmmoStageProps = {
  gravityScale: number;
  restitution: number;
  timeScale: number;
  paused: boolean;
  popcorn: boolean;
  dropSignal: number;
  onStats: (s: AmmoStats) => void;
};

type StageApi = {
  setGravity(scale: number): void;
  setRestitution(r: number): void;
  setTimeScale(v: number): void;
  setPaused(p: boolean): void;
  setPopcorn(on: boolean): void;
  drop(): void;
};

type Rec = {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  body: AmmoBody;
  mass: number;
  flash: number;
  baseEmissive: number;
  orb: boolean;
  seed: number;
  /* 渲染插值用的前后两帧状态 */
  prevPos: THREE.Vector3;
  prevQuat: THREE.Quaternion;
  currPos: THREE.Vector3;
  currQuat: THREE.Quaternion;
  /* 爆米花计时 */
  rest: number;
  pops: number;
  popAt: number;
  coolUntil: number;
};

export function AmmoStage(props: AmmoStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const glRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<StageApi | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const [phase, setPhase] = useState<'boot' | 'live' | 'fail'>('boot');

  useEffect(() => {
    const host = hostRef.current;
    const mount = glRef.current;
    if (!host || !mount) return;

    let disposed = false;
    let raf = 0;
    let ro: ResizeObserver | null = null;
    let teardown: (() => void) | null = null;

    void loadAmmo()
      .then((A) => {
        if (disposed) return;
        teardown = build(A, host, mount);
        setPhase('live');
      })
      .catch(() => {
        if (!disposed) setPhase('fail');
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      teardown?.();
      apiRef.current = null;
    };

    function build(A: AmmoApi, stageHost: HTMLElement, mountEl: HTMLElement): () => void {
      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      /* ── 渲染器 / 场景 / 相机 ── */
      const gl = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
      gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      gl.setClearColor(0x000000, 1);
      gl.outputColorSpace = THREE.SRGBColorSpace;
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.02;
      mountEl.appendChild(gl.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x000000);
      scene.fog = new THREE.Fog(0x000000, 16, 34);

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
      const target = new THREE.Vector3(0, -1.3, 0);
      const radius = 17.5;
      const azim = THREE.MathUtils.degToRad(31);
      const elev = THREE.MathUtils.degToRad(21);
      camera.position.set(
        target.x + radius * Math.cos(elev) * Math.sin(azim),
        target.y + radius * Math.sin(elev),
        target.z + radius * Math.cos(elev) * Math.cos(azim),
      );
      camera.lookAt(target);

      const controls = new OrbitControls(camera, gl.domElement);
      controls.target.copy(target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.075;
      controls.enablePan = false;
      controls.rotateSpeed = 0.62;
      controls.zoomSpeed = 0.65;
      controls.minDistance = 10.5;
      controls.maxDistance = 26;
      controls.minPolarAngle = THREE.MathUtils.degToRad(26);
      controls.maxPolarAngle = THREE.MathUtils.degToRad(104);
      controls.update();

      /* ── 环境贴图：三块柔光板烘一张 PMREM，让 metalness 0.9 有东西可反 ── */
      const pmrem = new THREE.PMREMGenerator(gl);
      const envScene = new THREE.Scene();
      const panelGeo = new THREE.PlaneGeometry(9, 9);
      const panel = (color: number, power: number, pos: [number, number, number]) => {
        const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
        m.color.multiplyScalar(power);
        const mesh = new THREE.Mesh(panelGeo, m);
        mesh.position.set(pos[0], pos[1], pos[2]);
        mesh.lookAt(0, 0, 0);
        envScene.add(mesh);
      };
      panel(0xffffff, 2.7, [7, 9, 7]);
      panel(0x9fe9ff, 1.5, [-9, 2, -6]);
      panel(0xffe3c0, 0.7, [3, -6, 7]);
      panel(0xffffff, 1.1, [0, 10, -3]);
      const envRT = pmrem.fromScene(envScene, 0.035);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 1.02;
      pmrem.dispose();
      panelGeo.dispose();
      envScene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) (m.material as THREE.Material).dispose();
      });

      /* ── 三点光 ── */
      const key = new THREE.DirectionalLight(0xfff4e8, 2.3);
      key.position.set(7.5, 10, 6.5);
      const fill = new THREE.DirectionalLight(0x9fd8ff, 1.15);
      fill.position.set(-9, 3, 5);
      const rim = new THREE.DirectionalLight(0xffffff, 2.6);
      rim.position.set(-2.5, 6, -9);
      const hemi = new THREE.HemisphereLight(0xc2e9ff, 0x0a0d10, 0.62);
      scene.add(key, fill, rim, hemi);

      /* ── 箱体几何 ── */
      const geometries: THREE.BufferGeometry[] = [];
      const materials: THREE.Material[] = [];

      const boxGeo = new THREE.BoxGeometry(HALF * 2, HALF * 2, HALF * 2);
      const edges = new THREE.EdgesGeometry(boxGeo);
      boxGeo.dispose();
      geometries.push(edges);

      const edgeMat = new THREE.LineBasicMaterial({
        color: 0xbfe9f6,
        transparent: true,
        opacity: 0.62,
      });
      materials.push(edgeMat);
      {
        // 底缘四条边提亮：箱子落在地面上，底线是「台口」
        const pos = edges.attributes.position;
        const colors = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const low = Math.abs(pos.getY(i) + HALF) < 0.001;
          const c = low ? [0.95, 1, 1] : [0.68, 0.84, 0.9];
          colors[i * 3] = c[0];
          colors[i * 3 + 1] = c[1];
          colors[i * 3 + 2] = c[2];
        }
        edges.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        edgeMat.vertexColors = true;
        edgeMat.opacity = 0.78;
      }
      scene.add(new THREE.LineSegments(edges, edgeMat));

      const haloMat = new THREE.LineBasicMaterial({
        color: 0x7fd8ee,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(haloMat);
      const halo = new THREE.LineSegments(edges, haloMat);
      halo.scale.setScalar(1.005);
      scene.add(halo);

      // 8 个角上的三根短刻度
      const tickPts: number[] = [];
      const tickLen = 0.4;
      for (const sx of [-1, 1])
        for (const sy of [-1, 1])
          for (const sz of [-1, 1]) {
            const x = sx * HALF;
            const y = sy * HALF;
            const z = sz * HALF;
            tickPts.push(x, y, z, x + sx * tickLen, y, z);
            tickPts.push(x, y, z, x, y + sy * tickLen, z);
            tickPts.push(x, y, z, x, y, z + sz * tickLen);
          }
      const tickGeo = new THREE.BufferGeometry();
      tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPts, 3));
      geometries.push(tickGeo);
      const tickMat = new THREE.LineBasicMaterial({
        color: 0xd8f4ff,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(tickMat);
      scene.add(new THREE.LineSegments(tickGeo, tickMat));

      const floorGrid = new THREE.GridHelper(HALF * 2, 12, 0x9fe6f2, 0x213f47);
      floorGrid.position.y = -HALF - 0.012;
      const fgMat = floorGrid.material as THREE.Material;
      fgMat.transparent = true;
      fgMat.opacity = 0.2;
      materials.push(fgMat);
      geometries.push(floorGrid.geometry);
      scene.add(floorGrid);

      const outerGrid = new THREE.GridHelper(40, 40, 0x12282f, 0x0d1c21);
      outerGrid.position.y = -HALF - 0.03;
      const ogMat = outerGrid.material as THREE.Material;
      ogMat.transparent = true;
      ogMat.opacity = 0.32;
      materials.push(ogMat);
      geometries.push(outerGrid.geometry);
      scene.add(outerGrid);

      const ceilGrid = new THREE.GridHelper(HALF * 2, 12, 0x9fe6f2, 0x213f47);
      ceilGrid.position.y = HALF + 0.012;
      const cgMat = ceilGrid.material as THREE.Material;
      cgMat.transparent = true;
      cgMat.opacity = 0.08;
      materials.push(cgMat);
      geometries.push(ceilGrid.geometry);
      scene.add(ceilGrid);

      const ringGeo = new THREE.RingGeometry(3.36, 3.42, 128);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x8fd8e6,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      geometries.push(ringGeo);
      materials.push(ringMat);
      const baseRing = new THREE.Mesh(ringGeo, ringMat);
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = -HALF - 0.028;
      scene.add(baseRing);

      const poolTex = makePoolTexture();
      const poolGeo = new THREE.PlaneGeometry(5.8, 5.8);
      const poolMat = new THREE.MeshBasicMaterial({
        map: poolTex,
        color: 0xbfe8f4,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      geometries.push(poolGeo);
      materials.push(poolMat);
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = -HALF + 0.006;
      scene.add(pool);


      /* ── Ammo 世界 ── */
      const owned: unknown[] = [];
      const track = <T,>(obj: T): T => {
        owned.push(obj);
        return obj;
      };
      const vec = (x: number, y: number, z: number) => new A.btVector3(x, y, z);

      const cfg = track(new A.btDefaultCollisionConfiguration());
      const broadphase = track(new A.btDbvtBroadphase());
      const solver = track(new A.btSequentialImpulseConstraintSolver());
      const dispatcherObj = track(new A.btCollisionDispatcher(cfg));
      const world = track(
        new A.btDiscreteDynamicsWorld(dispatcherObj, broadphase, solver, cfg),
      );
      const dispatcher = world.getDispatcher();

      let gravityScale = propsRef.current.gravityScale;
      let restitution = propsRef.current.restitution;
      let timeScale = propsRef.current.timeScale;
      let paused = propsRef.current.paused;
      let popcorn = propsRef.current.popcorn;

      const gravity = track(vec(0, -G * gravityScale, 0));
      world.setGravity(gravity);

      // 六面静态箱壁
      const walls: AmmoBody[] = [];
      const addWall = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => {
        const shape = track(new A.btBoxShape(vec(hx, hy, hz)));
        const tr = track(new A.btTransform());
        tr.setIdentity();
        tr.setOrigin(track(vec(x, y, z)));
        const ms = track(new A.btDefaultMotionState(tr));
        const inertia = track(vec(0, 0, 0));
        const ci = track(new A.btRigidBodyConstructionInfo(0, ms, shape, inertia));
        const body = track(new A.btRigidBody(ci));
        body.setFriction(0.5);
        body.setRestitution(REST_CONSTRUCT);
        body.setUserIndex(-1);
        world.addRigidBody(body);
        walls.push(body);
      };
      const out = HALF + WALL_T;
      const side = HALF + WALL_T * 2;
      addWall(side, WALL_T, side, 0, -out, 0);
      addWall(side, WALL_T, side, 0, out, 0);
      addWall(WALL_T, side, side, -out, 0, 0);
      addWall(WALL_T, side, side, out, 0, 0);
      addWall(side, side, WALL_T, 0, 0, -out);
      addWall(side, side, WALL_T, 0, 0, out);

      /* ── 每帧复用的临时对象 ── */
      const tmpA = track(new A.btVector3());
      const tmpB = track(new A.btVector3());
      const spawnT = track(new A.btTransform());
      const spawnO = track(new A.btVector3());
      const spawnQ = track(new A.btQuaternion());
      const zero = track(new A.btVector3(0, 0, 0));

      /* ── 刚体 ── */
      const bodies: Rec[] = [];
      const byId: Rec[] = [];
      const glowTex = makeGlowTexture();

      const spawnPoint = (index: number, top: boolean) => {
        const layer = Math.floor(index / 12);
        const within = index % 12;
        const spread = 1.05 - layer * 0.1;
        const angle = within * 2.39996 + layer * 0.83;
        const r = spread * Math.sqrt((within + 0.6) / 12);
        const x = Math.cos(angle) * r + rand(-0.05, 0.05);
        const z = Math.sin(angle) * r + rand(-0.05, 0.05);
        const y = top ? 2.66 - layer * 0.52 + rand(-0.03, 0.03) : -2.55 + layer * 0.34;
        return { x, y, z };
      };

      const place = (rec: Rec, index: number, top: boolean) => {
        const p = spawnPoint(index, top);
        spawnT.setIdentity();
        spawnO.setValue(p.x, p.y, p.z);
        spawnT.setOrigin(spawnO);
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(rand(0, Math.PI), rand(0, Math.PI), rand(0, Math.PI)),
        );
        spawnQ.setValue(q.x, q.y, q.z, q.w);
        spawnT.setRotation(spawnQ);
        rec.body.setWorldTransform(spawnT);
        rec.body.setLinearVelocity(zero);
        rec.body.setAngularVelocity(zero);
        rec.body.activate();
        rec.mesh.position.set(p.x, p.y, p.z);
        rec.mesh.quaternion.copy(q);
        rec.currPos.set(p.x, p.y, p.z);
        rec.currQuat.copy(q);
        rec.prevPos.copy(rec.currPos);
        rec.prevQuat.copy(rec.currQuat);
        rec.rest = 0;
        rec.popAt = 0;
        rec.flash = 0;
        rec.mat.emissiveIntensity = rec.baseEmissive;
        if (!rec.orb) rec.mesh.scale.setScalar(1);
      };

      seedRandom(0x2f6e2b1);
      for (let i = 0; i < BODY_COUNT; i++) {
        const isOrb = i >= BODY_COUNT - 2;
        const kind: 'box' | 'ico' | 'ring' = i < 18 ? 'box' : i < 34 ? 'ico' : 'ring';

        let geo: THREE.BufferGeometry;
        let shape: AmmoShape;
        let mass: number;
        let color: number;

        if (isOrb) {
          const r = 0.15 + (i % 2) * 0.022;
          geo = new THREE.SphereGeometry(r, 24, 16);
          shape = track(new A.btSphereShape(r));
          mass = 0.2;
          color = ORB_TINTS[i % 2];
        } else if (kind === 'box') {
          const s = rand(0.44, 0.62);
          geo = new THREE.BoxGeometry(s, s, s);
          shape = track(new A.btBoxShape(vec(s / 2, s / 2, s / 2)));
          mass = 0.55 + s * 1.5;
          color = BODY_TINTS[(i * 3) % BODY_TINTS.length];
        } else if (kind === 'ico') {
          const r = rand(0.28, 0.4);
          geo = new THREE.IcosahedronGeometry(r, 0);
          shape = track(new A.btSphereShape(r * 0.97));
          mass = 0.45 + r * 1.3;
          color = BODY_TINTS[(i * 5 + 1) % BODY_TINTS.length];
        } else {
          const R = rand(0.25, 0.33);
          const t = rand(0.1, 0.13);
          geo = new THREE.TorusGeometry(R, t, 12, 22);
          shape = track(new A.btCylinderShapeZ(vec(R + t * 0.7, R + t * 0.7, t)));
          mass = 0.42 + R * 1.2;
          color = BODY_TINTS[(i * 7 + 2) % BODY_TINTS.length];
        }
        geometries.push(geo);

        const baseEmissive = isOrb ? 1.25 : 0;
        const mat = new THREE.MeshStandardMaterial({
          color: isOrb ? 0x0b1114 : color,
          metalness: isOrb ? 0.15 : 0.9,
          roughness: isOrb ? 0.38 : 0.25,
          emissive: isOrb ? color : 0xffffff,
          emissiveIntensity: baseEmissive,
          envMapIntensity: isOrb ? 0.6 : 1.05,
        });
        materials.push(mat);

        const mesh = new THREE.Mesh(geo, mat);
        scene.add(mesh);

        if (isOrb) {
          const glowMat = new THREE.SpriteMaterial({
            map: glowTex,
            color,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          materials.push(glowMat);
          const glow = new THREE.Sprite(glowMat);
          glow.scale.setScalar(2.0);
          mesh.add(glow);
        }

        const inertia = track(vec(0, 0, 0));
        shape.calculateLocalInertia(mass, inertia);
        const bodyT = track(new A.btTransform());
        bodyT.setIdentity();
        bodyT.setOrigin(spawnO);
        const ms = track(new A.btDefaultMotionState(bodyT));
        const ci = track(new A.btRigidBodyConstructionInfo(mass, ms, shape, inertia));
        const body = track(new A.btRigidBody(ci));
        body.setFriction(isOrb ? 0.24 : 0.5);
        body.setRestitution(isOrb ? Math.min(1, REST_CONSTRUCT + 0.25) : REST_CONSTRUCT);
        body.setDamping(isOrb ? 0.008 : 0.02, isOrb ? 0.03 : 0.06);
        body.setSleepingThresholds(0.22, 0.36);
        body.setUserIndex(i);
        world.addRigidBody(body);

        const rec: Rec = {
          mesh,
          mat,
          body,
          mass,
          flash: 0,
          baseEmissive,
          orb: isOrb,
          seed: i * 1.7,
          prevPos: new THREE.Vector3(),
          prevQuat: new THREE.Quaternion(),
          currPos: new THREE.Vector3(),
          currQuat: new THREE.Quaternion(),
          rest: 0,
          pops: rnd() < 0.5 ? 1 : 2,
          popAt: 0,
          coolUntil: 0,
        };
        bodies.push(rec);
        byId[i] = rec;
        place(rec, i, !reduced);
      }

      // 构造时统一 0.4；再套用 dock 当前档位（默认 0.55）
      const applyRestitution = (r: number) => {
        for (const rec of bodies) {
          rec.body.setRestitution(rec.orb ? Math.min(1, r + 0.25) : r);
        }
        for (const wall of walls) wall.setRestitution(r);
      };
      applyRestitution(restitution);

      /* ── 火花池 / 冲击波 ── */
      const sparks: { sprite: THREE.Sprite; life: number; max: number }[] = [];
      for (let i = 0; i < SPARK_POOL; i++) {
        const m = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        materials.push(m);
        const sprite = new THREE.Sprite(m);
        sprite.scale.setScalar(0.42);
        sprite.visible = false;
        scene.add(sprite);
        sparks.push({ sprite, life: 0, max: SPARK_MAX });
      }

      const waveGeo = new THREE.SphereGeometry(1, 12, 8);
      const waveMat = new THREE.MeshBasicMaterial({
        color: 0xd8f7ff,
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      geometries.push(waveGeo);
      materials.push(waveMat);
      const wave = new THREE.Mesh(waveGeo, waveMat);
      wave.visible = false;
      scene.add(wave);
      let waveLife = -1;
      const waveAt = new THREE.Vector3();

      const spawnSpark = (x: number, y: number, z: number, strength: number) => {
        let slot = sparks.find((s) => s.life <= 0);
        if (!slot) slot = sparks.reduce((a, b) => (a.life < b.life ? a : b));
        slot.life = slot.max;
        slot.sprite.position.set(x, y, z);
        slot.sprite.visible = true;
        slot.sprite.scale.setScalar(0.3 + Math.min(strength, 2) * 0.16);
        (slot.sprite.material as THREE.SpriteMaterial).opacity = 0.9;
      };

      /* ── 交互：点箱内 → 一次冲量 ── */
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const innerBox = new THREE.Box3(
        new THREE.Vector3(-HALF + 0.06, -HALF + 0.06, -HALF + 0.06),
        new THREE.Vector3(HALF - 0.06, HALF - 0.06, HALF - 0.06),
      );
      const pA = new THREE.Vector3();
      const pB = new THREE.Vector3();
      const burstAt = new THREE.Vector3();
      const probe = new THREE.Ray();
      const dir = new THREE.Vector3();

      const fireBurst = (point: THREE.Vector3) => {
        let touched = 0;
        for (const rec of bodies) {
          const p = rec.mesh.position;
          const dx = p.x - point.x;
          const dy = p.y - point.y;
          const dz = p.z - point.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist > 3.4) continue;
          const falloff = 1 - dist / 3.4;
          const speed = 0.5 + 3.4 * falloff * falloff;
          dir.set(dx, dy + 0.55, dz);
          if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
          dir.normalize().multiplyScalar(speed * rec.mass);
          rec.body.activate();
          tmpA.setValue(dir.x, dir.y, dir.z);
          rec.body.applyCentralImpulse(tmpA);
          const spin = 0.06 * rec.mass;
          tmpB.setValue(
            (Math.random() - 0.5) * spin,
            (Math.random() - 0.5) * spin,
            (Math.random() - 0.5) * spin,
          );
          rec.body.applyTorqueImpulse(tmpB);
          rec.flash = Math.min(1.25, rec.flash + 0.3 + falloff * 0.8);
          touched++;
        }
        if (touched > 0) {
          waveLife = 0;
          waveAt.copy(point);
          for (let i = 0; i < 6; i++) {
            spawnSpark(
              point.x + rand(-0.55, 0.55),
              point.y + rand(-0.55, 0.55),
              point.z + rand(-0.55, 0.55),
              1.6,
            );
          }
        }
      };

      let downX = 0;
      let downY = 0;
      let downT = 0;
      let moved = 0;

      const onPointerDown = (ev: PointerEvent) => {
        downX = ev.clientX;
        downY = ev.clientY;
        downT = performance.now();
        moved = 0;
      };
      const onPointerMove = (ev: PointerEvent) => {
        moved = Math.max(moved, Math.hypot(ev.clientX - downX, ev.clientY - downY));
      };
      const onPointerUp = (ev: PointerEvent) => {
        if (moved > 7 || performance.now() - downT > 420) return;
        const rect = gl.domElement.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        if (!raycaster.ray.intersectBox(innerBox, pA)) return;
        probe.origin.copy(pA).addScaledVector(raycaster.ray.direction, 0.02);
        probe.direction.copy(raycaster.ray.direction);
        const far = probe.intersectBox(innerBox, pB);
        if (far) burstAt.copy(pA).lerp(far, 0.42);
        else burstAt.copy(pA).addScaledVector(raycaster.ray.direction, 1.2);
        fireBurst(burstAt);
      };

      const el = gl.domElement;
      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('pointermove', onPointerMove);
      el.addEventListener('pointerup', onPointerUp);

      /* ── 尺寸 ── */
      const resize = () => {
        const w = Math.max(1, stageHost.clientWidth);
        const h = Math.max(1, stageHost.clientHeight);
        const aspect = w / h;
        camera.aspect = aspect;
        // 舞台变窄时整体缩小，箱体不会被裁掉；宽屏保持 1:1
        camera.zoom = Math.max(0.58, Math.min(1, aspect / 1.9));
        camera.updateProjectionMatrix();
        gl.setSize(w, h, false);
      };
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(stageHost);

      /* ── 批量操作 ── */
      let dropCount = 0;
      const dropAll = () => {
        dropCount++;
        seedRandom(0x2f6e2b1 + dropCount * 7919);
        for (let i = 0; i < bodies.length; i++) place(bodies[i], i, true);
        waveLife = -1;
        wave.visible = false;
      };
      const dropSome = (n: number) => {
        const resting = bodies.filter((b) => !b.body.isActive());
        if (resting.length === 0) return;
        for (let i = 0; i < n && i < resting.length; i++) {
          const rec = resting[Math.floor(Math.random() * resting.length)];
          const idx = bodies.indexOf(rec);
          place(rec, idx < 0 ? 0 : idx, true);
        }
      };

      apiRef.current = {
        setGravity(scale: number) {
          gravityScale = scale;
          gravity.setValue(0, -G * scale, 0);
          world.setGravity(gravity);
          for (const rec of bodies) rec.body.activate();
        },
        setRestitution(r: number) {
          restitution = r;
          applyRestitution(r);
        },
        setTimeScale(v: number) {
          timeScale = v;
        },
        setPaused(p: boolean) {
          paused = p;
        },
        setPopcorn(on: boolean) {
          popcorn = on;
          if (!on) {
            for (const rec of bodies) {
              rec.popAt = 0;
              rec.rest = 0;
            }
          }
        },
        drop() {
          dropAll();
        },
      };

      /* ── 接触扫描：只认求解器给出的接触冲量 ── */
      let contactCount = 0;
      const scanContacts = () => {
        const n = dispatcher.getNumManifolds();
        let budget = 3;
        let total = 0;
        for (let i = 0; i < n; i++) {
          const mf = dispatcher.getManifoldByIndexInternal(i);
          const nc = mf.getNumContacts();
          if (nc === 0) continue;
          total += nc;
          const id0 = mf.getBody0().getUserIndex();
          const id1 = mf.getBody1().getUserIndex();
          if (id0 < 0 && id1 < 0) continue;
          for (let j = 0; j < nc; j++) {
            const cp = mf.getContactPoint(j);
            const iv = cp.getAppliedImpulse();
            if (iv < 0.45) continue;
            if (id0 >= 0 && byId[id0]) {
              const r = byId[id0];
              r.flash = Math.min(1.25, r.flash + 0.16 + iv * 0.2);
            }
            if (id1 >= 0 && byId[id1]) {
              const r = byId[id1];
              r.flash = Math.min(1.25, r.flash + 0.16 + iv * 0.2);
            }
            if (iv > 1.2 && budget > 0) {
              const pos = cp.getPositionWorldOnB();
              spawnSpark(pos.x(), pos.y(), pos.z(), iv * 0.5);
              budget--;
            }
          }
        }
        contactCount = total;
      };

      /* ── 主循环：固定步长 + 渲染插值 ── */
      let lastNow = performance.now();
      let frameMs = 16.7;
      let statAcc = 0;
      let calmAcc = 0;
      let calm = 0;
      let frameIdx = 0;
      let awake = BODY_COUNT;
      let accumulator = 0; // 尚未被物理消耗的时间（秒）
      let alpha = 0; // 距离上一物理步的插值进度 0..1
      let popCount = 0;
      let pulsePhase = 0; // 发光球的呼吸相位，暂停时冻住

      const countAwake = () => {
        let n = 0;
        for (const rec of bodies) if (rec.body.isActive()) n++;
        return n;
      };

      const readState = (rec: Rec) => {
        const t = rec.body.getCenterOfMassTransform();
        const o = t.getOrigin();
        const q = t.getRotation();
        rec.currPos.set(o.x(), o.y(), o.z());
        rec.currQuat.set(q.x(), q.y(), q.z(), q.w());
      };

      /** 只走一个固定步长：prev ← curr，step，curr ← 新变换 */
      const stepOnce = () => {
        for (const rec of bodies) {
          rec.prevPos.copy(rec.currPos);
          rec.prevQuat.copy(rec.currQuat);
        }
        world.stepSimulation(STEP, 0, STEP);
        for (const rec of bodies) readState(rec);
      };

      /** 爆米花：静止够久 → 随机延时 → 从堆顶向上弹一次 */
      let nextPopAt = 0;
      const popOne = (rec: Rec) => {
        // 向上 2.4–3.3 m/s：要真的弹出堆面，才像玉米粒炸开
        tmpA.setValue(
          rand(-0.85, 0.85) * rec.mass,
          rand(2.4, 3.3) * rec.mass,
          rand(-0.85, 0.85) * rec.mass,
        );
        rec.body.activate();
        rec.body.applyCentralImpulse(tmpA);
        const spin = 0.075 * rec.mass;
        tmpB.setValue(rand(-spin, spin), rand(-spin, spin), rand(-spin, spin));
        rec.body.applyTorqueImpulse(tmpB);
        rec.flash = Math.min(1.4, rec.flash + 1.05);
        spawnSpark(rec.currPos.x, rec.currPos.y + 0.1, rec.currPos.z, 1.9);
        popCount++;
      };

      const updatePopcorn = (dt: number, nowMs: number) => {
        // reduced-motion 只是「默认关」，用户手动开了就照做
        if (!popcorn || paused) return;
        const t = nowMs / 1000;
        const n = bodies.length;
        const offset = Math.floor(rnd() * n);
        let best: Rec | null = null;

        for (let k = 0; k < n; k++) {
          const rec = bodies[(k + offset) % n];
          const v = rec.body.getLinearVelocity();
          const speed = Math.sqrt(v.x() * v.x() + v.y() * v.y() + v.z() * v.z());
          if (speed < REST_SPEED) rec.rest += dt;
          else {
            rec.rest = 0;
            rec.popAt = 0;
          }

          if (rec.pops <= 0) {
            if (t >= rec.coolUntil) {
              rec.pops = rnd() < 0.5 ? 1 : 2;
              rec.rest = 0;
            } else continue;
          }
          if (rec.popAt <= 0 && rec.rest >= REST_TIME) rec.popAt = t + rand(0.15, 0.9);
          // 攒够的里面挑最高的那颗：弹在堆顶才看得见
          if (rec.popAt > 0 && t >= rec.popAt && (!best || rec.currPos.y > best.currPos.y)) best = rec;
        }

        if (best && t >= nextPopAt) {
          nextPopAt = t + POP_GAP;
          best.popAt = 0;
          best.rest = 0;
          best.pops -= 1;
          popOne(best);
          if (best.pops <= 0) best.coolUntil = t + POP_COOLDOWN + rand(0, 1.2);
        }
      };

      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        const ms = now - lastNow;
        lastNow = now;
        const dt = Math.min(Math.max(ms, 0) / 1000, 0.1);
        frameMs = frameMs * 0.9 + Math.min(ms, 150) * 0.1;
        frameIdx++;

        // 时间解耦：timeScale 只决定「物理时间」流多快，渲染每帧照跑
        if (!paused && timeScale > 0) {
          accumulator += dt * timeScale;
          let steps = 0;
          while (accumulator >= STEP && steps < MAX_STEPS) {
            stepOnce();
            accumulator -= STEP;
            steps++;
          }
          if (steps === MAX_STEPS && accumulator > STEP) accumulator = STEP; // 追不上就丢弃余量
          alpha = accumulator / STEP;
          if (steps > 0 && frameIdx % 2 === 0) scanContacts();
        }

        for (const rec of bodies) {
          rec.mesh.position.lerpVectors(rec.prevPos, rec.currPos, alpha);
          rec.mesh.quaternion.copy(rec.prevQuat).slerp(rec.currQuat, alpha);

          if (rec.orb) {
            const pulse = 0.3 + Math.sin(pulsePhase * 1.6 + rec.seed) * 0.22;
            rec.mat.emissiveIntensity = rec.baseEmissive + pulse + rec.flash * 2.4;
            if (rec.flash > 0 && !paused) rec.flash = Math.max(0, rec.flash - dt * 3.2);
          } else if (rec.flash > 0.004) {
            if (!paused) rec.flash = Math.max(0, rec.flash - dt * 3.6);
            rec.mat.emissiveIntensity = rec.flash * 0.95;
            rec.mesh.scale.setScalar(1 + rec.flash * 0.06);
          } else if (rec.flash !== 0) {
            rec.flash = 0;
            rec.mat.emissiveIntensity = 0;
            rec.mesh.scale.setScalar(1);
          }
        }

        updatePopcorn(dt, now);

        if (!paused) pulsePhase += dt;

        for (const s of sparks) {
          if (s.life <= 0) continue;
          if (!paused) s.life -= dt;
          if (s.life <= 0) {
            s.life = 0;
            s.sprite.visible = false;
            (s.sprite.material as THREE.SpriteMaterial).opacity = 0;
            continue;
          }
          const k = s.life / s.max;
          (s.sprite.material as THREE.SpriteMaterial).opacity = k * k * 0.85;
        }

        if (waveLife >= 0 && !paused) {
          waveLife += dt;
          const k = waveLife / 0.46;
          if (k >= 1) {
            waveLife = -1;
            wave.visible = false;
          } else {
            wave.visible = true;
            wave.position.copy(waveAt);
            wave.scale.setScalar(0.32 + k * 2.2);
            waveMat.opacity = 0.42 * (1 - k) * (1 - k);
          }
        }

        controls.update();
        gl.render(scene, camera);

        // 安静太久就补投几个（reduced-motion 时不自动投放）
        if (!reduced && !paused && timeScale > 0.5) {
          calmAcc += dt;
          if (calmAcc >= 0.4) {
            calmAcc = 0;
            if (countAwake() <= 3) calm += 0.4;
            else calm = 0;
            if (calm >= CALM_DROP_EVERY) {
              calm = 0;
              dropSome(5);
            }
          }
        }

        statAcc += dt;
        if (statAcc >= 0.25) {
          statAcc = 0;
          awake = countAwake();
          propsRef.current.onStats({
            bodies: bodies.length,
            awake,
            gravity: G * gravityScale,
            step: STEP,
            frameMs,
            contacts: contactCount,
            pops: popCount,
          });
        }
      };

      raf = requestAnimationFrame(tick);
      propsRef.current.onStats({
        bodies: bodies.length,
        awake,
        gravity: G * gravityScale,
        step: STEP,
        frameMs,
        contacts: 0,
        pops: 0,
      });

      /* ── 拆除 ── */
      return () => {
        cancelAnimationFrame(raf);
        ro?.disconnect();
        ro = null;
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointermove', onPointerMove);
        el.removeEventListener('pointerup', onPointerUp);
        controls.dispose();
        apiRef.current = null;

        for (const rec of bodies) world.removeRigidBody(rec.body);
        for (const wall of walls) world.removeRigidBody(wall);
        for (let i = owned.length - 1; i >= 0; i--) {
          try {
            A.destroy(owned[i]);
          } catch {
            /* 非自建对象或已释放 */
          }
        }
        owned.length = 0;

        for (const g of geometries) g.dispose();
        for (const m of materials) m.dispose();
        envRT.dispose();
        glowTex.dispose();
        poolTex.dispose();
        scene.clear();
        gl.dispose();
        gl.domElement.remove();
      };
    }
  }, []);

  useEffect(() => {
    apiRef.current?.setGravity(props.gravityScale);
  }, [props.gravityScale]);

  useEffect(() => {
    apiRef.current?.setRestitution(props.restitution);
  }, [props.restitution]);

  useEffect(() => {
    apiRef.current?.setTimeScale(props.timeScale);
  }, [props.timeScale]);

  useEffect(() => {
    apiRef.current?.setPaused(props.paused);
  }, [props.paused]);

  useEffect(() => {
    apiRef.current?.setPopcorn(props.popcorn);
  }, [props.popcorn]);

  useEffect(() => {
    if (props.dropSignal > 0) apiRef.current?.drop();
  }, [props.dropSignal]);

  return (
    <div className="ammo-stage" ref={hostRef}>
      <div className="ammo-stage__gl" ref={glRef} />
      <div className="ammo-stage__vig" aria-hidden="true" />
      <div className="ammo-boot" data-state={phase}>
        <i />
        <span>
          {phase === 'fail'
            ? '物理模块未能载入'
            : phase === 'live'
              ? 'Bullet 2.0 · WASM 就绪'
              : '正在载入 Bullet WASM'}
        </span>
      </div>
    </div>
  );
}