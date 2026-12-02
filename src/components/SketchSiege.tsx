import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadAmmo } from '../lib/ammo';
import '../styles/sketch.css';

/* ─────────────────────────────────────────────────────────────
   线条素描 · 攻城（v2）
   白线画在纯黑纸面上；砖块是「黑面 + 白边」的隐藏线盒子。
   墙体把墙面朝向炮口，炮弹迎面砸进去；命中瞬间炮弹粉碎成线屑，
   同时顿帧 90ms 给打击感。
   ───────────────────────────────────────────────────────────── */

const STEP = 1 / 60;
const G = 9.8;

const BRICK = { thick: 0.5, h: 0.34, w: 0.62 };
const PYRAMID_ROWS = 8;
const BASE_COLS = 9;
const WALL_X = -3.0;
const WALL_Z = -0.5;

const CANNON = new THREE.Vector3(5.0, 0.62, -0.5);
const BARREL_LEN = 1.7;
const MIN_SPEED = 5.4;
const MAX_SPEED = 9.2;
const CHARGE_TIME = 1.05;
const MIN_ANGLE = -6;
const MAX_ANGLE = 62;
const MIN_YAW = -30;
const MAX_YAW = 30;
const HIT_STOP = 0.11; // 秒

type Vec3 = { x(): number; y(): number; z(): number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function SketchSiege() {
  const host = useRef<HTMLDivElement>(null);
  const [angle, setAngle] = useState(22);
  const [yawDeg, setYawDeg] = useState(0);
  const [hardness, setHardness] = useState(0.5);

  const angleRefEl = useRef<HTMLSpanElement>(null);
  const chargeRefEl = useRef<HTMLElement>(null);
  const speedRefEl = useRef<HTMLSpanElement>(null);
  const brokenRefEl = useRef<HTMLSpanElement>(null);
  const shotsRefEl = useRef<HTMLSpanElement>(null);
  const fireFill = useRef<HTMLElement>(null);
  const api = useRef<{
    press: () => void;
    release: () => void;
    reset: () => void;
    aiming: (on: boolean) => void;
    section: (which: '' | 'yaw' | 'pitch') => void;
  }>({
    press: () => {},
    release: () => {},
    reset: () => {},
    aiming: () => {},
    section: () => {},
  });

  const params = useRef({ angle, yawDeg, hardness });
  params.current = { angle, yawDeg, hardness };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let raf = 0;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setClearColor(0x000000, 1);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, el.clientWidth / el.clientHeight, 0.1, 120);

    // 45° 机位：既看得到墙面，也看得到弹道横穿画面
    const fitCamera = () => {
      const aspect = el.clientWidth / el.clientHeight || 2;
      const portrait = aspect < 1.25;
      const halfH = Math.tan((camera.fov * Math.PI) / 360);
      // 竖屏时把机位再拉远一点，并往炮台一侧偏，免得炮身被切掉
      const radius = portrait ? 7.0 : 5.2;
      const target = new THREE.Vector3(portrait ? 0.4 : -0.9, portrait ? 1.1 : 1.25, -0.6);
      const dist = Math.max(9, radius / (halfH * Math.min(1.25, aspect)));
      const dir = new THREE.Vector3(0.6, 0.22, 0.76).normalize();
      camera.position.copy(target).addScaledVector(dir, dist);
      camera.lookAt(target);
    };
    fitCamera();

    /* ── 材质：一套线材，全场景共用 ── */
    const lineBright = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
    const lineMid = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
    const lineFaint = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.15 });
    const fillMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const aimMat = new THREE.LineBasicMaterial({ color: 0xff7a45, transparent: true, opacity: 0.85 });
    const hotLine = new THREE.LineBasicMaterial({ color: 0xffb08a, transparent: true, opacity: 0.95 });

    /* ── 地面：刻度 + 网格 ── */
    const gridPts: number[] = [];
    for (let x = -9; x <= 13; x += 0.5) gridPts.push(x, 0, -6, x, 0, 9);
    for (let z = -6; z <= 9; z += 0.5) gridPts.push(-9, 0, z, 13, 0, z);
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
    scene.add(new THREE.LineSegments(gridGeo, lineFaint));

    // 轴线刻度
    const ticks: number[] = [];
    for (let x = -5; x <= 8; x += 1) {
      const h = x % 5 === 0 ? 0.24 : 0.11;
      ticks.push(x, 0, 4, x, 0, 4 + h);
    }
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3));
    scene.add(new THREE.LineSegments(tickGeo, lineMid));

    /* ── 炮台：底座 + 立柱 + 圆柱炮管 ── */
    const cannon = new THREE.Group();
    cannon.position.copy(CANNON);
    scene.add(cannon);

    const boxWithEdges = (w: number, h: number, d: number, mat = lineBright) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, fillMat));
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat));
      return g;
    };

    const base = boxWithEdges(1.3, 0.32, 1.15, lineMid);
    base.position.y = -0.79;
    cannon.add(base);

    const column = boxWithEdges(0.34, 0.64, 0.34, lineMid);
    column.position.y = -0.32;
    cannon.add(column);

    // 炮座：短圆柱（轴沿 z）+ 一个正面圆环，不描一圈竖线
    const yokeGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.42, 24);
    const yoke = new THREE.Group();
    yoke.add(new THREE.Mesh(yokeGeo, fillMat));
    const yokeRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 41 }, (_, i) => {
          const a = (i / 40) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0);
        }),
      ),
      lineBright,
    );
    yokeRing.position.z = 0.21;
    yoke.add(yokeRing);
    yoke.rotation.x = Math.PI / 2;
    cannon.add(yoke);

    // 炮管：黑色圆柱 + 手绘式轮廓（两条侧线 + 两个端面圆环）
    const barrel = new THREE.Group();
    const R0 = 0.15;
    const R1 = 0.125;
    const barrelGeo = new THREE.CylinderGeometry(R1, R0, BARREL_LEN, 20);
    const barrelMesh = new THREE.Mesh(barrelGeo, fillMat);
    const barrelInner = new THREE.Group();
    barrelInner.add(barrelMesh);
    barrelInner.rotation.z = Math.PI / 2; // 圆柱轴 +y → -x
    barrelInner.position.x = -BARREL_LEN / 2;
    barrel.add(barrelInner);

    const ringPoints = (r: number) =>
      Array.from({ length: 33 }, (_, i) => {
        const a = (i / 32) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
      });

    // 侧线：相机基本侧视，取局部 ±y 两条即可
    const sideGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, R0, 0), new THREE.Vector3(-BARREL_LEN, R1, 0),
      new THREE.Vector3(0, -R0, 0), new THREE.Vector3(-BARREL_LEN, -R1, 0),
    ]);
    barrel.add(new THREE.LineSegments(sideGeo, lineBright));

    const breechRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPoints(R0)), lineBright);
    barrel.add(breechRing);
    // 炮口用暖色圈出来，其余都是白线
    const tipRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPoints(R1)), aimMat);
    tipRing.position.x = -BARREL_LEN;
    barrel.add(tipRing);

    // 炮尾：黑色半球把管口封住（不描边，避免一堆竖线）
    const breech = new THREE.Mesh(new THREE.SphereGeometry(R0 * 0.98, 20, 14), fillMat);
    breech.position.x = 0.02;
    barrel.add(breech);

    cannon.add(barrel);

    /* ── 弹道预测 ── */
    const aimGeo = new THREE.BufferGeometry();
    aimGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 480), 3));
    const aim = new THREE.LineSegments(aimGeo, aimMat);
    scene.add(aim);

    const crossPts: number[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      crossPts.push(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16, Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
    }
    const crossGeo = new THREE.BufferGeometry();
    crossGeo.setAttribute('position', new THREE.Float32BufferAttribute(crossPts, 3));
    const cross = new THREE.LineSegments(crossGeo, aimMat);

    /* ── 碎屑：命中后炮弹炸成线屑 ── */
    const SHARDS = 34;
    const shardPos = new Float32Array(SHARDS * 2 * 3);
    const shardGeo = new THREE.BufferGeometry();
    shardGeo.setAttribute('position', new THREE.BufferAttribute(shardPos, 3));
    shardGeo.setDrawRange(0, 0);
    const shardMat = new THREE.LineBasicMaterial({ color: 0xffc2a2, transparent: true, opacity: 1 });
    const shards = new THREE.LineSegments(shardGeo, shardMat);
    scene.add(shards);
    const shardState = Array.from({ length: SHARDS }, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      len: 0.1,
      life: 0,
    }));

    /* ── 截面：左右调角显示竖截面，上下调角显示横截面，30% 不透明度 ── */
    const sectionTex = (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d')!;
      g.clearRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = 1;
      for (let i = 0; i <= 256; i += 32) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,1)';
      g.lineWidth = 3;
      g.strokeRect(1, 1, 254, 254);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    })();

    const sectionMat = (opacity: number) =>
      new THREE.MeshBasicMaterial({
        map: sectionTex,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        color: 0xdfefff,
      });

    const vertSection = new THREE.Mesh(new THREE.PlaneGeometry(13, 5), sectionMat(0.3));
    const horizSection = new THREE.Mesh(new THREE.PlaneGeometry(13, 5), sectionMat(0.3));
    vertSection.visible = false;
    horizSection.visible = false;
    scene.add(vertSection, horizSection);

    const placeSection = (mesh: THREE.Mesh, horizontal: boolean) => {
      const yawR = (st.yaw * Math.PI) / 180;
      const dirH = new THREE.Vector3(-Math.cos(yawR), 0, Math.sin(yawR)).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      // 右手系：horizontal = (dir, up×dir, up)，vertical = (dir, up, dir×up)
      const perp = new THREE.Vector3().crossVectors(up, dirH).normalize();
      const normalVert = new THREE.Vector3().crossVectors(dirH, up).normalize();
      const center = CANNON.clone().addScaledVector(dirH, 6.5);
      if (horizontal) {
        center.y = CANNON.y;
        mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirH, perp, up));
      } else {
        center.y = CANNON.y + 1.2;
        mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dirH, up, normalVert));
      }
      mesh.position.copy(center);
    };

    /* ── 炮管延长线：拖动角度滑杆时显示，像瞄准镜里的指示线 ── */
    const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]);
    const rayLine = new THREE.LineSegments(rayGeo, aimMat);
    rayLine.visible = false;
    scene.add(rayLine);

    /* ── 命中冲击环 ── */
    const impactRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 49 }, (_, i) => {
          const a = (i / 48) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
        }),
      ),
      new THREE.LineBasicMaterial({ color: 0xffd0b4, transparent: true, opacity: 0 }),
    );
    impactRing.visible = false;
    scene.add(impactRing);
    let ringLife = 0;

    /* ── 物理 ── */
    let A: any = null;
    let world: any = null;
    const owned: unknown[] = [];
    const track = <T,>(o: T): T => {
      owned.push(o);
      return o;
    };

    type Brick = { body: any; mesh: THREE.Group; home: THREE.Vector3; moved: boolean };
    const bricks: Brick[] = [];
    let projectile: { body: any; mesh: THREE.Group; age: number; hit: boolean } | null = null;
    let hitStop = 0;
    let shake = 0;
    let settled = false;
    let totalBricks = 1;
    let settleAt = 0;

    const st = { angle: params.current.angle, yaw: params.current.yawDeg, hardness: params.current.hardness, charging: false, aiming: false, section: '' as '' | 'yaw' | 'pitch', charge: 0, shots: 0, broken: 0, live: false };

    const addBrick = (x: number, y: number, z: number) => {
      const shape = track(new A.btBoxShape(new A.btVector3(BRICK.thick / 2, BRICK.h / 2, BRICK.w / 2)));
      const tr = track(new A.btTransform());
      tr.setIdentity();
      tr.setOrigin(new A.btVector3(x, y, z));
      const ms = track(new A.btDefaultMotionState(tr));
      const inertia = new A.btVector3(0, 0, 0);
      shape.calculateLocalInertia(0.6, inertia);
      const ci = track(new A.btRigidBodyConstructionInfo(0.6, ms, shape, inertia));
      const body = track(new A.btRigidBody(ci));
      body.setFriction(0.5);
      body.setRestitution(0.02);
      body.setDamping(0.1, 0.4);
      body.setUserIndex(200 + bricks.length);
      world.addRigidBody(body);

      const mesh = boxWithEdges(BRICK.thick, BRICK.h, BRICK.w);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      bricks.push({ body, mesh, home: new THREE.Vector3(x, y, z), moved: false });
    };

    const rebuildWall = () => {
      if (!world || !A) return;
      bricks.forEach((b) => {
        world.removeRigidBody(b.body);
        scene.remove(b.mesh);
      });
      bricks.length = 0;
      // 金字塔：每上一层少一块，重心落在底座，打塌一角也不至于整面倒
      for (let r = 0; r < PYRAMID_ROWS; r += 1) {
        const n = BASE_COLS - r;
        for (let c = 0; c < n; c += 1) {
          addBrick(
            WALL_X,
            0.02 + BRICK.h / 2 + r * (BRICK.h + 0.004),
            WALL_Z + (c - (n - 1) / 2) * 0.65,
          );
        }
      }
      totalBricks = bricks.length;
      settleAt = 0; // 下一次渲染时重新开始计时
    };

    const muzzlePoint = (angleDeg: number, yaw: number) => {
      const p = (angleDeg * Math.PI) / 180;
      const y = (yaw * Math.PI) / 180;
      const dir = new THREE.Vector3(-Math.cos(p) * Math.cos(y), Math.sin(p), Math.cos(p) * Math.sin(y));
      return { dir, pos: CANNON.clone().addScaledVector(dir, BARREL_LEN) };
    };

    const burst = (at: THREE.Vector3) => {
      shardGeo.setDrawRange(0, SHARDS * 2);
      shardState.forEach((s, i) => {
        s.p.copy(at);
        const a = Math.random() * Math.PI * 2;
        const r = 0.8 + Math.random() * 3.0;
        s.v.set(Math.cos(a) * r, 0.8 + Math.random() * 3.0, Math.sin(a) * r * 0.7);
        s.len = 0.08 + Math.random() * 0.22;
        s.life = 1;
        void i;
      });
      // 冲击波：命中点附近的砖块额外吃一记冲量（能量还得有去处）
      const power = 1.3 + st.hardness * 2.6;
      bricks.forEach((b) => {
        const t = b.body.getCenterOfMassTransform();
        const o = t.getOrigin();
        const dx = o.x() - at.x;
        const dy = o.y() - at.y;
        const dz = o.z() - at.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > 1.15 || d < 1e-3) return;
        const falloff = 1 - d / 1.15;
        const k = (power * falloff) / d;
        b.body.activate();
        b.body.applyCentralImpulse(new A.btVector3(dx * k, dy * k + 1.0 * falloff, dz * k));
      });

      shardMat.opacity = 1;
      hitStop = HIT_STOP;
      shake = 1;
      ringLife = 1;
      impactRing.position.copy(at);
      impactRing.visible = true;
    };

    const spawnProjectile = () => {
      if (!world || projectile) return;
      const { dir, pos } = muzzlePoint(st.angle, st.yaw);
      const speed = MIN_SPEED + st.charge * (MAX_SPEED - MIN_SPEED);
      const mass = 5 + st.hardness * 13;

      const shape = track(new A.btSphereShape(0.24));
      const tr = track(new A.btTransform());
      tr.setIdentity();
      tr.setOrigin(new A.btVector3(pos.x, pos.y, pos.z));
      const ms = track(new A.btDefaultMotionState(tr));
      const inertia = new A.btVector3(0, 0, 0);
      shape.calculateLocalInertia(mass, inertia);
      const ci = track(new A.btRigidBodyConstructionInfo(mass, ms, shape, inertia));
      const body = track(new A.btRigidBody(ci));
      body.setFriction(0.45);
      body.setRestitution(0.05);
      body.setDamping(0.01, 0.02);
      body.setUserIndex(999);
      body.setLinearVelocity(new A.btVector3(dir.x * speed, dir.y * speed, 0));
      body.setAngularVelocity(new A.btVector3(0, 0, -8));
      world.addRigidBody(body);

      const mesh = new THREE.Group();
      const geo = new THREE.IcosahedronGeometry(0.24, 0);
      mesh.add(new THREE.Mesh(geo, fillMat));
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), hotLine));
      mesh.position.copy(pos);
      scene.add(mesh);

      projectile = { body, mesh, age: 0, hit: false };
      st.shots += 1;
    };

    const removeProjectile = () => {
      if (!projectile || !world) return;
      world.removeRigidBody(projectile.body);
      projectile.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
      });
      scene.remove(projectile.mesh);
      projectile = null;
    };

    const checkImpact = () => {
      if (!projectile || projectile.hit) return;
      const disp = world.getDispatcher();
      for (let i = 0; i < disp.getNumManifolds(); i++) {
        const man = disp.getManifoldByIndexInternal(i);
        const touch = man.getBody0().getUserIndex() === 999 || man.getBody1().getUserIndex() === 999;
        if (!touch || man.getNumContacts() === 0) continue;
        const cp = man.getContactPoint(0);
        const at = new THREE.Vector3(cp.get_m_positionWorldOnB().x(), cp.get_m_positionWorldOnB().y(), cp.get_m_positionWorldOnB().z());
        projectile.hit = true;
        burst(at);
        removeProjectile();
        break;
      }
    };

    /* ── 启动 ── */
    loadAmmo().then((ammo) => {
      if (disposed) return;
      A = ammo;
      const cfg = track(new A.btDefaultCollisionConfiguration());
      const bp = track(new A.btDbvtBroadphase());
      const solver = track(new A.btSequentialImpulseConstraintSolver());
      const disp = track(new A.btCollisionDispatcher(cfg));
      world = track(new A.btDiscreteDynamicsWorld(disp, bp, solver, cfg));
      world.setGravity(new A.btVector3(0, -G, 0));

      const gShape = track(new A.btBoxShape(new A.btVector3(20, 0.1, 12)));
      const gTr = track(new A.btTransform());
      gTr.setIdentity();
      gTr.setOrigin(new A.btVector3(0, -0.1, 0));
      const gMs = track(new A.btDefaultMotionState(gTr));
      const gIn = new A.btVector3(0, 0, 0);
      const gCi = track(new A.btRigidBodyConstructionInfo(0, gMs, gShape, gIn));
      const ground = track(new A.btRigidBody(gCi));
      ground.setFriction(0.9);
      world.addRigidBody(ground);

      rebuildWall();
      st.live = true;
    }).catch(() => {
      if (angleRefEl.current) angleRefEl.current.textContent = '—';
    });

    api.current = {
      press: () => {
        if (!st.live) return;
        st.charging = true;
        st.charge = 0;
      },
      release: () => {
        if (!st.charging) return;
        st.charging = false;
        if (st.charge > 0.03) spawnProjectile();
        st.charge = 0;
      },
      aiming: (on: boolean) => {
        st.aiming = on;
      },
      section: (which) => {
        st.section = which;
      },
      reset: () => {
        removeProjectile();
        rebuildWall();
        st.shots = 0;
        st.charge = 0;
        st.charging = false;
        shardGeo.setDrawRange(0, 0);
      },
    };

    /* ── 循环 ── */
    let last = performance.now();
    let acc = 0;

    const render = () => {
      raf = requestAnimationFrame(render);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      st.angle = params.current.angle;
      st.yaw = params.current.yawDeg;
      st.hardness = params.current.hardness;

      if (st.charging) st.charge = Math.min(1, st.charge + dt / CHARGE_TIME);

      const rad = (st.angle * Math.PI) / 180;
      cannon.rotation.y = (st.yaw * Math.PI) / 180;
      barrel.rotation.z = -rad;

      // 截面：拖左右滑杆 → 竖截面；拖上下滑杆 → 横截面；蓄力时都收起
      const showVert = !st.charging && st.section === 'yaw';
      const showHoriz = !st.charging && st.section === 'pitch';
      vertSection.visible = showVert;
      horizSection.visible = showHoriz;
      if (showVert) placeSection(vertSection, false);
      if (showHoriz) placeSection(horizSection, true);

      // 延长线
      const showRay = st.aiming || st.charging;
      rayLine.visible = showRay;
      if (showRay) {
        const { dir, pos } = muzzlePoint(st.angle, st.yaw);
        const arr = rayGeo.getAttribute('position') as THREE.BufferAttribute;
        arr.setXYZ(0, pos.x, pos.y, pos.z);
        arr.setXYZ(1, pos.x + dir.x * 15, pos.y + dir.y * 15, pos.z + dir.z * 15);
        arr.needsUpdate = true;
      }

      // 弹道预测
      if (st.charging) {
        const { dir, pos } = muzzlePoint(st.angle, st.yaw);
        const speed = MIN_SPEED + st.charge * (MAX_SPEED - MIN_SPEED);
        const p = pos.clone();
        const v = dir.clone().multiplyScalar(speed);
        const pts: THREE.Vector3[] = [p.clone()];
        const step = 1 / 90;
        for (let i = 0; i < 240; i++) {
          v.y -= G * step;
          p.addScaledVector(v, step);
          pts.push(p.clone());
          if (p.y <= 0.03) break;
        }
        const arr = aimGeo.getAttribute('position') as THREE.BufferAttribute;
        let n = 0;
        for (let i = 0; i < pts.length - 1 && n < 474; i++) {
          // 实线段 + 空隙：比虚线更清楚
          const a = pts[i];
          const b = pts[i + 1];
          arr.setXYZ(n++, a.x, a.y, a.z);
          arr.setXYZ(n++, b.x, b.y, b.z);
          if (i % 3 === 2) {
            arr.setXYZ(n++, b.x, b.y, b.z);
            arr.setXYZ(n++, b.x, b.y, b.z);
          }
        }
        aimGeo.setDrawRange(0, n);
        arr.needsUpdate = true;
        const end = pts[pts.length - 1];
        cross.position.set(end.x, 0.02, end.z);
        cross.visible = true;
        cross.lookAt(camera.position);
      } else {
        aimGeo.setDrawRange(0, 0);
        cross.visible = false;
      }

      // 物理（顿帧期间冻结）
      if (world && st.live) {
        if (hitStop > 0) {
          hitStop -= dt;
        } else {
          acc += dt;
          let steps = 0;
          while (acc >= STEP && steps < 4) {
            world.stepSimulation(STEP, 0, STEP);
            checkImpact();
            acc -= STEP;
            steps++;
          }
        }
      }

      // 砖块镜像
      if (!settled && world && settleAt === 0) settleAt = now + 500;
      if (!settled && world && now > settleAt) {
        bricks.forEach((b) => {
          const t = b.body.getCenterOfMassTransform();
          const o = t.getOrigin();
          b.home.set(o.x(), o.y(), o.z());
          b.moved = false;
        });
        settled = true;
      }

      let broken = 0;
      for (const b of bricks) {
        const t = b.body.getCenterOfMassTransform();
        const o = t.getOrigin();
        const q = t.getRotation();
        b.mesh.position.set(o.x(), o.y(), o.z());
        b.mesh.quaternion.set(q.x(), q.y(), q.z(), q.w());
        if (!b.moved) {
          const d = b.mesh.position.distanceTo(b.home);
          const tilt = 2 * Math.acos(Math.min(1, Math.abs(q.w())));
          if (d > 0.16 || tilt > 0.2) b.moved = true;
        }
        if (b.moved) broken++;
      }
      st.broken = broken;

      if (projectile) {
        const t = projectile.body.getCenterOfMassTransform();
        const o = t.getOrigin();
        projectile.mesh.position.set(o.x(), o.y(), o.z());
        projectile.mesh.rotation.z += 0.35;
        projectile.age += dt;
        if (projectile.age > 6 || projectile.mesh.position.y < -1) removeProjectile();
      }

      // 碎屑
      if (shardGeo.drawRange.count > 0) {
        let alive = false;
        shardState.forEach((s, i) => {
          if (s.life <= 0) {
            shardPos[i * 6 + 0] = 0; shardPos[i * 6 + 1] = -99; shardPos[i * 6 + 2] = 0;
            shardPos[i * 6 + 3] = 0; shardPos[i * 6 + 4] = -99; shardPos[i * 6 + 5] = 0;
            return;
          }
          alive = true;
          s.life -= dt / 1.45;
          s.v.y -= G * 0.55 * dt;
          s.p.addScaledVector(s.v, dt);
          if (s.p.y < 0.02) { s.p.y = 0.02; s.v.y *= -0.32; s.v.x *= 0.7; s.v.z *= 0.7; }
          shardPos[i * 6 + 0] = s.p.x;
          shardPos[i * 6 + 1] = s.p.y;
          shardPos[i * 6 + 2] = s.p.z;
          shardPos[i * 6 + 3] = s.p.x + s.v.x * s.len * 0.35;
          shardPos[i * 6 + 4] = s.p.y + s.v.y * s.len * 0.35;
          shardPos[i * 6 + 5] = s.p.z + s.v.z * s.len * 0.35;
          s.len = s.len;
        });
        (shardGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
        shardMat.opacity = Math.max(0, shardMat.opacity - dt / 1.55);
        if (!alive || shardMat.opacity <= 0.01) shardGeo.setDrawRange(0, 0);
      }

      // 冲击环
      if (ringLife > 0) {
        ringLife = Math.max(0, ringLife - dt / 0.32);
        const s2 = 0.25 + (1 - ringLife) * 1.7;
        impactRing.scale.setScalar(s2);
        impactRing.lookAt(camera.position);
        (impactRing.material as THREE.LineBasicMaterial).opacity = ringLife;
        if (ringLife === 0) impactRing.visible = false;
      }

      // 镜头震动
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 6);
        const s = shake * 0.05;
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s;
      }

      // HUD
      if (angleRefEl.current) angleRefEl.current.textContent = `${st.angle.toFixed(0)}°`;
      if (chargeRefEl.current) chargeRefEl.current.style.width = `${st.charge * 100}%`;
      if (fireFill.current) fireFill.current.style.width = `${st.charge * 100}%`;
      if (speedRefEl.current) {
        const speed = st.charging ? MIN_SPEED + st.charge * (MAX_SPEED - MIN_SPEED) : MAX_SPEED;
        const range = (speed * speed * Math.sin(2 * Math.max(rad, 0.02))) / G;
        speedRefEl.current.textContent = `${speed.toFixed(1)} m/s · ${range.toFixed(1)} m`;
      }
      if (brokenRefEl.current) brokenRefEl.current.textContent = `${Math.round((broken / Math.max(1, totalBricks)) * 100)}%`;
      if (shotsRefEl.current) shotsRefEl.current.textContent = String(st.shots);

      renderer.render(scene, camera);
    };
    render();

    const onResize = () => {
      if (!el.clientWidth) return;
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      fitCamera();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeProjectile();
      bricks.forEach((b) => {
        b.mesh.traverse((o) => {
          if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
        });
      });
      if (world) bricks.forEach((b) => world.removeRigidBody(b.body));
      bricks.length = 0;
      owned.forEach((o) => { try { A?.destroy(o); } catch { /* gone */ } });
      [gridGeo, tickGeo, aimGeo, crossGeo, shardGeo, rayGeo, vertSection.geometry, horizSection.geometry].forEach((g) => g.dispose());
      sectionTex.dispose();
      (vertSection.material as THREE.Material).dispose();
      (horizSection.material as THREE.Material).dispose();
      [lineBright, lineMid, lineFaint, fillMat, aimMat, hotLine, shardMat].forEach((m) => m.dispose());
      impactRing.geometry.dispose();
      (impactRing.material as THREE.Material).dispose();
      renderer.dispose();
      el.innerHTML = '';
    };
  }, []);

  return (
    <div className="sketch">
      <div ref={host} className="sketch__canvas" />

      <div className="sketch__hud">
        <div className="sketch__cell">
          <span className="sketch__k">仰角</span>
          <span className="sketch__v" ref={angleRefEl}>22°</span>
        </div>
        <div className="sketch__cell">
          <span className="sketch__k">初速 · 射程</span>
          <span className="sketch__v" ref={speedRefEl}>—</span>
        </div>
        <div className="sketch__cell">
          <span className="sketch__k">墙体破坏</span>
          <span className="sketch__v" ref={brokenRefEl}>0%</span>
        </div>
        <div className="sketch__cell">
          <span className="sketch__k">发射</span>
          <span className="sketch__v" ref={shotsRefEl}>0</span>
        </div>
      </div>

      <div className="sketch__bar">
        <label className="sketch-ctl">
          <span className="sketch-ctl__k">投掷物坚硬度</span>
          <input
            className="sketch-range"
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(hardness * 100)}
            onChange={(e) => setHardness(Number(e.target.value) / 100)}
            aria-label="投掷物坚硬度"
          />
          <b className="sketch-ctl__v">{Math.round(hardness * 100)}%</b>
        </label>

        <label className="sketch-ctl">
          <span className="sketch-ctl__k">炮口仰角</span>
          <input
            className="sketch-range"
            type="range"
            min={MIN_ANGLE}
            max={MAX_ANGLE}
            step={1}
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value))}
            onPointerDown={() => { api.current.aiming(true); api.current.section('pitch'); }}
            onPointerUp={() => { api.current.aiming(false); api.current.section(''); }}
            onPointerCancel={() => { api.current.aiming(false); api.current.section(''); }}
            aria-label="炮口仰角"
          />
          <b className="sketch-ctl__v">{angle}°</b>
        </label>

        <label className="sketch-ctl">
          <span className="sketch-ctl__k">炮口左右</span>
          <input
            className="sketch-range"
            type="range"
            min={MIN_YAW}
            max={MAX_YAW}
            step={1}
            value={yawDeg}
            onChange={(e) => setYawDeg(Number(e.target.value))}
            onPointerDown={() => { api.current.aiming(true); api.current.section('yaw'); }}
            onPointerUp={() => { api.current.aiming(false); api.current.section(''); }}
            onPointerCancel={() => { api.current.aiming(false); api.current.section(''); }}
            aria-label="炮口左右"
          />
          <b className="sketch-ctl__v">{yawDeg > 0 ? `+${yawDeg}°` : `${yawDeg}°`}</b>
        </label>

        <button
          className="sketch-fire"
          onPointerDown={(e) => {
            e.preventDefault();
            api.current.press();
          }}
          onPointerUp={() => api.current.release()}
          onPointerLeave={() => api.current.release()}
          onKeyDown={(e) => {
            if (e.code === 'Space' && !e.repeat) {
              e.preventDefault();
              api.current.press();
            }
          }}
          onKeyUp={(e) => {
            if (e.code === 'Space') {
              e.preventDefault();
              api.current.release();
            }
          }}
        >
          <span className="sketch-fire__label">长按蓄力 · 松开发射</span>
          <span className="sketch-fire__fill" ref={fireFill} />
        </button>

        <button className="sketch-reset" onClick={() => api.current.reset()}>重建墙体</button>
      </div>
    </div>
  );
}