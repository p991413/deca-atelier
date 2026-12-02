import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import '../styles/sketch.css';
import { loadAmmo } from '../lib/ammo';

/* ─────────────────────────────────────────────────────────────
   线条素描 · 攻城
   白线画在纯黑纸面上；每块砖是一个黑面 + 白边的「隐藏线」盒子，
   所以遮挡关系是真的，3D 感来自透视而不是明暗。
   砖墙由 Bullet 算，炮弹的初速来自蓄力与仰角。
   ───────────────────────────────────────────────────────────── */

const STEP = 1 / 60;
const G = 9.8;

const BRICK = { w: 0.62, h: 0.34, d: 0.52 };
const COLS = 7;
const ROWS = 8;
const WALL_CX = -3.9;
const WALL_BASE_Y = 0.02;

const CANNON_PIVOT = new THREE.Vector3(4.35, 0.92, 0);
const BARREL_LEN = 1.6;
const MIN_SPEED = 5.6;
const MAX_SPEED = 10.4;
const CHARGE_TIME = 1.05; // 秒，长按到满
const MIN_ANGLE = -8;
const MAX_ANGLE = 70;

type Vec3 = { x(): number; y(): number; z(): number };

const deg = (r: number) => (r * 180) / Math.PI;

/** 白线材质：一条主材、一条淡材，全场景共用，省 context 与材质数 */
function lineMats() {
  return {
    bright: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86 }),
    mid: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42 }),
    faint: new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16 }),
    accent: new THREE.LineBasicMaterial({ color: 0xff6a3d, transparent: true, opacity: 0.9 }),
    accentFaint: new THREE.LineBasicMaterial({ color: 0xff6a3d, transparent: true, opacity: 0.3 }),
    fill: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  };
}

export function SketchSiege() {
  const host = useRef<HTMLDivElement>(null);
  const angleRef = useRef<HTMLSpanElement>(null);
  const chargeRef = useRef<HTMLElement>(null);
  const brokenRef = useRef<HTMLSpanElement>(null);
  const shotsRef = useRef<HTMLSpanElement>(null);
  const flightRef = useRef<HTMLSpanElement>(null);
  const resetRef = useRef<() => void>(() => {});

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
    const camera = new THREE.PerspectiveCamera(26, el.clientWidth / el.clientHeight, 0.1, 120);
    camera.position.set(0.35, 2.55, 11.2);
    camera.lookAt(-0.85, 1.42, 0);

    // 宽银幕下用垂直 fov 会显得空，按宽高比换算出“刚好装下墙和炮”的距离
    const fitCamera = () => {
      const aspect = el.clientWidth / el.clientHeight || 2;
      const halfH = Math.tan((camera.fov * Math.PI) / 360);
      const needH = 3.5; // 墙面高度 + 余量
      const needW = 12.6 / aspect; // 场景宽度 / 宽高比
      const dist = Math.min(17, Math.max(needH, needW) / (2 * halfH));
      const dir = new THREE.Vector3(0.02, 0.24, 1).normalize();
      camera.position.copy(new THREE.Vector3(-0.8, 1.42, 0).addScaledVector(dir, dist));
      camera.lookAt(-0.8, 1.42, 0);
    };
    fitCamera();

    const mats = lineMats();

    /* ── 地面：刻度 + 网格，像一张制图纸 ── */
    const ground: number[] = [];
    const ticks: number[] = [];
    for (let x = -10; x <= 10; x += 0.5) {
      ground.push(x, 0, -3.2, x, 0, 3.2);
    }
    for (let z = -3; z <= 3; z += 0.75) {
      ground.push(-10, 0, z, 10, 0, z);
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(ground, 3));
    scene.add(new THREE.LineSegments(gGeo, mats.faint));

    for (let x = -8; x <= 8; x += 1) {
      const h = x % 5 === 0 ? 0.22 : 0.1;
      ticks.push(x, 0, 3.2, x, 0, 3.2 + h);
    }
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3));
    scene.add(new THREE.LineSegments(tGeo, mats.mid));

    // 墙的定位线：制图里的引出线
    const dim: number[] = [
      WALL_CX - (COLS * 0.64) / 2, 0.02, 0.9, WALL_CX - (COLS * 0.64) / 2, 0.02, 1.35,
      WALL_CX + (COLS * 0.64) / 2, 0.02, 0.9, WALL_CX + (COLS * 0.64) / 2, 0.02, 1.35,
      WALL_CX - (COLS * 0.64) / 2, 0.02, 1.3, WALL_CX + (COLS * 0.64) / 2, 0.02, 1.3,
    ];
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.Float32BufferAttribute(dim, 3));
    scene.add(new THREE.LineSegments(dGeo, mats.faint));

    /* ── 炮台：黑面 + 白边的方块与炮管 ── */
    const cannon = new THREE.Group();
    cannon.position.copy(CANNON_PIVOT);
    scene.add(cannon);

    const boxWithEdges = (w: number, h: number, d: number, bright = mats.bright) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mats.fill);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), bright);
      const g = new THREE.Group();
      g.add(mesh, edges);
      return g;
    };

    const base = boxWithEdges(1.15, 0.34, 1.0, mats.mid);
    base.position.set(0, -0.75, 0);
    cannon.add(base);

    const column = boxWithEdges(0.34, 0.62, 0.34, mats.mid);
    column.position.set(0, -0.27, 0);
    cannon.add(column);

    const yoke = boxWithEdges(0.5, 0.5, 0.5);
    cannon.add(yoke);

    const barrel = new THREE.Group();
    const barrelBox = boxWithEdges(BARREL_LEN, 0.26, 0.26);
    barrelBox.position.set(-BARREL_LEN / 2, 0, 0);
    barrel.add(barrelBox);
    const muzzleRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 17 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return new THREE.Vector3(-BARREL_LEN, Math.cos(a) * 0.16, Math.sin(a) * 0.16);
        }),
      ),
      mats.accent,
    );
    barrel.add(muzzleRing);
    cannon.add(barrel);

    /* ── 弹道预测线（虚线）与落点十字 ── */
    const aimGeo = new THREE.BufferGeometry();
    aimGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 400), 3));
    const aim = new THREE.LineSegments(aimGeo, mats.accentFaint);
    scene.add(aim);

    const crossPts: number[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      crossPts.push(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
    }
    const crossGeo = new THREE.BufferGeometry();
    crossGeo.setAttribute('position', new THREE.Float32BufferAttribute(crossPts, 3));
    const cross = new THREE.LineSegments(crossGeo, mats.accent);
    cross.visible = false;
    scene.add(cross);

    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 30), 3));
    trailGeo.setDrawRange(0, 0);
    const trail = new THREE.Line(trailGeo, mats.accentFaint);
    scene.add(trail);
    const trailPts: THREE.Vector3[] = [];

    /* ── 命中闪光（一圈扩散的线） ── */
    const flashes: { ring: THREE.LineLoop; t: number; pos: THREE.Vector3 }[] = [];
    for (let i = 0; i < 4; i++) {
      const pts = Array.from({ length: 25 }, (_, k) => {
        const a = (k / 24) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
      });
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xff6a3d, transparent: true, opacity: 0.9 }),
      );
      ring.visible = false;
      scene.add(ring);
      flashes.push({ ring, t: 0, pos: new THREE.Vector3() });
    }

    /* ────────────────────────── 物理 ────────────────────────── */
    let state = { angle: 24, charging: false, charge: 0, shots: 0, broken: 0, live: false };
    const bricks: {
      body: any;
      mesh: THREE.Group;
      home: THREE.Vector3;
      homeQ: THREE.Quaternion;
      moved: boolean;
    }[] = [];
    let projectile: { body: any; mesh: THREE.Group; age: number; hit: boolean } | null = null;
    let world: any = null;
    let A: any = null;
    let groundBody: any = null;
    let settled = false;
    let settleAt = 0;
    const owned: unknown[] = [];

    const track = <T,>(o: T): T => {
      owned.push(o);
      return o;
    };

    const rebuildWall = () => {
      if (!world || !A) return;
      bricks.forEach((b) => {
        world.removeRigidBody(b.body);
        b.mesh.parent?.remove(b.mesh);
      });
      bricks.length = 0;

      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
          const stagger = r % 2 === 0 ? 0 : 0.16;
          const x = WALL_CX + (c - (COLS - 1) / 2) * 0.64 + stagger;
          const y = WALL_BASE_Y + BRICK.h / 2 + r * (BRICK.h + 0.005);
          const z = 0;

          const shape = track(new A.btBoxShape(new A.btVector3(BRICK.w / 2, BRICK.h / 2, BRICK.d / 2)));
          const tr = track(new A.btTransform());
          tr.setIdentity();
          tr.setOrigin(new A.btVector3(x, y, z));
          const ms = track(new A.btDefaultMotionState(tr));
          const inertia = new A.btVector3(0, 0, 0);
          shape.calculateLocalInertia(0.9, inertia);
          const ci = track(new A.btRigidBodyConstructionInfo(0.9, ms, shape, inertia));
          const body = track(new A.btRigidBody(ci));
          body.setFriction(0.72);
          body.setRestitution(0.02);
          body.setDamping(0.12, 0.35);
          body.setUserIndex(100 + c * ROWS + r);
          world.addRigidBody(body);

          const mesh = boxWithEdges(BRICK.w, BRICK.h, BRICK.d, mats.bright);
          mesh.position.set(x, y, z);
          scene.add(mesh);
          bricks.push({ body, mesh, home: new THREE.Vector3(x, y, z), homeQ: new THREE.Quaternion(), moved: false });
        }
      }
      state.broken = 0;
      settled = false;
      settleAt = performance.now() + 900;
    };

    const spawnProjectile = () => {
      if (!world || projectile) return;
      const dir = new THREE.Vector3(-Math.cos((state.angle * Math.PI) / 180), Math.sin((state.angle * Math.PI) / 180), 0);
      const muzzle = CANNON_PIVOT.clone().add(dir.clone().multiplyScalar(BARREL_LEN));
      const speed = MIN_SPEED + state.charge * (MAX_SPEED - MIN_SPEED);

      const shape = track(new A.btSphereShape(0.17));
      const tr = track(new A.btTransform());
      tr.setIdentity();
      tr.setOrigin(new A.btVector3(muzzle.x, muzzle.y, muzzle.z));
      const ms = track(new A.btDefaultMotionState(tr));
      const inertia = new A.btVector3(0, 0, 0);
      shape.calculateLocalInertia(5, inertia);
      const ci = track(new A.btRigidBodyConstructionInfo(5, ms, shape, inertia));
      const body = track(new A.btRigidBody(ci));
      body.setFriction(0.5);
      body.setRestitution(0.06);
      body.setDamping(0.02, 0.05);
      body.setUserIndex(999);
      body.setLinearVelocity(new A.btVector3(dir.x * speed, dir.y * speed, 0));
      body.setAngularVelocity(new A.btVector3(0, 0, -6));
      world.addRigidBody(body);

      const mesh = new THREE.Group();
      const geo = new THREE.IcosahedronGeometry(0.17, 0);
      mesh.add(new THREE.Mesh(geo, mats.fill));
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), mats.accent));
      mesh.position.copy(muzzle);
      scene.add(mesh);

      projectile = { body, mesh, age: 0, hit: false };
      state.shots += 1;
      trailPts.length = 0;
      if (shotsRef.current) shotsRef.current.textContent = String(state.shots);
    };

    const clearProjectile = () => {
      if (!projectile || !world) return;
      world.removeRigidBody(projectile.body);
      projectile.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
          o.geometry.dispose();
        }
      });
      projectile.mesh.parent?.remove(projectile.mesh);
      projectile = null;
      trailPts.length = 0;
      trailGeo.setDrawRange(0, 0);
    };

    /* ── 输入：长按蓄力 + 上下拖动调仰角 ── */
    let dragStartY = 0;
    let dragStartAngle = state.angle;
    const onDown = (e: PointerEvent) => {
      if (!state.live) return;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      state.charging = true;
      state.charge = 0;
      dragStartY = e.clientY;
      dragStartAngle = state.angle;
      el.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      if (!state.charging) return;
      const dy = dragStartY - e.clientY; // 往上拖 = 抬高炮口
      state.angle = Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, dragStartAngle + dy * 0.28));
    };
    const onUp = () => {
      if (!state.charging) return;
      state.charging = false;
      el.style.cursor = 'crosshair';
      if (state.charge > 0.04) spawnProjectile();
      state.charge = 0;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') { state.angle = Math.min(MAX_ANGLE, state.angle + 2); e.preventDefault(); }
      if (e.key === 'ArrowDown') { state.angle = Math.max(MIN_ANGLE, state.angle - 2); e.preventDefault(); }
      if (e.code === 'Space' && !state.charging) { state.charging = true; state.charge = 0; e.preventDefault(); }
      if (e.key === 'r' || e.key === 'R') rebuildWall();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && state.charging) {
        state.charging = false;
        if (state.charge > 0.04) spawnProjectile();
        state.charge = 0;
        e.preventDefault();
      }
    };

    el.style.cursor = 'crosshair';
    el.tabIndex = 0;
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    el.addEventListener('keydown', onKeyDown);
    el.addEventListener('keyup', onKeyUp);

    /* ── 弹道预测：和物理同一套抛物线 ── */
    const predict = () => {
      const dir = new THREE.Vector3(-Math.cos((state.angle * Math.PI) / 180), Math.sin((state.angle * Math.PI) / 180), 0);
      const speed = MIN_SPEED + state.charge * (MAX_SPEED - MIN_SPEED);
      const p = CANNON_PIVOT.clone().add(dir.clone().multiplyScalar(BARREL_LEN));
      const v = dir.clone().multiplyScalar(speed);
      const pts: THREE.Vector3[] = [p.clone()];
      const dt = 1 / 90;
      for (let i = 0; i < 260; i++) {
        v.y -= G * dt;
        p.addScaledVector(v, dt);
        pts.push(p.clone());
        if (p.y <= 0.05 || p.x < -9) break;
      }
      const arr = aimGeo.getAttribute('position') as THREE.BufferAttribute;
      let n = 0;
      for (let i = 0; i < pts.length - 1 && n < 396; i += 2) {
        const a = pts[i];
        const b = pts[i + 1] ?? a;
        arr.setXYZ(n++, a.x, a.y, a.z);
        arr.setXYZ(n++, b.x, b.y, b.z);
      }
      aimGeo.setDrawRange(0, n);
      arr.needsUpdate = true;

      const end = pts[pts.length - 1];
      cross.position.set(end.x, 0.02, end.z);
      cross.visible = true;
    };

    /* ── 命中检测：扫接触流形 ── */
    const checkImpact = () => {
      if (!projectile || projectile.hit || !world) return;
      const disp = world.getDispatcher();
      for (let i = 0; i < disp.getNumManifolds(); i++) {
        const man = disp.getManifoldByIndexInternal(i);
        const touch = man.getBody0().getUserIndex() === 999 || man.getBody1().getUserIndex() === 999;
        if (!touch || man.getNumContacts() === 0) continue;
        const cp = man.getContactPoint(0);
        const pos = cp.get_m_positionWorldOnB();
        spawnFlash(new THREE.Vector3(pos.x(), pos.y(), pos.z()));
        projectile.hit = true;
        break;
      }
    };

    const spawnFlash = (pos: THREE.Vector3) => {
      const slot = flashes.find((f) => f.t <= 0) ?? flashes[0];
      slot.t = 1;
      slot.pos.copy(pos);
      slot.ring.position.copy(pos);
    };

    /* ────────────────────────── 启动 ────────────────────────── */
    let disposed2 = false;
    loadAmmo().then((ammo) => {
      if (disposed || disposed2) return;
      A = ammo;
      const cfg = track(new A.btDefaultCollisionConfiguration());
      const broadphase = track(new A.btDbvtBroadphase());
      const solver = track(new A.btSequentialImpulseConstraintSolver());
      const dispatcher = track(new A.btCollisionDispatcher(cfg));
      world = track(new A.btDiscreteDynamicsWorld(dispatcher, broadphase, solver, cfg));
      world.setGravity(new A.btVector3(0, -G, 0));

      // 静态地面
      const gShape = track(new A.btBoxShape(new A.btVector3(14, 0.1, 6)));
      const gTr = track(new A.btTransform());
      gTr.setIdentity();
      gTr.setOrigin(new A.btVector3(0, -0.1, 0));
      const gMs = track(new A.btDefaultMotionState(gTr));
      const gInertia = new A.btVector3(0, 0, 0);
      const gCi = track(new A.btRigidBodyConstructionInfo(0, gMs, gShape, gInertia));
      groundBody = track(new A.btRigidBody(gCi));
      groundBody.setFriction(0.85);
      world.addRigidBody(groundBody);

      rebuildWall();
      state.live = true;
    }).catch(() => {
      if (angleRef.current) angleRef.current.textContent = '加载失败';
    });

    resetRef.current = () => {
      clearProjectile();
      rebuildWall();
      state.shots = 0;
      state.charge = 0;
      state.charging = false;
      if (shotsRef.current) shotsRef.current.textContent = '0';
    };

    /* ────────────────────────── 渲染循环 ────────────────────────── */
    let last = performance.now();
    let acc = 0;
    const clock = new THREE.Clock();

    const render = () => {
      raf = requestAnimationFrame(render);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // 蓄力
      if (state.charging) {
        state.charge = Math.min(1, state.charge + dt / CHARGE_TIME);
      }

      // 炮管姿态
      const rad = (state.angle * Math.PI) / 180;
      barrel.rotation.z = -rad;
      yoke.rotation.z = -rad * 0.12;

      // 弹道预测只在瞄准时显示
      if (state.charging) {
        aim.visible = true;
        predict();
      } else {
        aim.visible = false;
        cross.visible = false;
      }

      // 物理步进
      if (world && state.live) {
        acc += dt;
        let steps = 0;
        while (acc >= STEP && steps < 4) {
          world.stepSimulation(STEP, 0, STEP);
          checkImpact();
          acc -= STEP;
          steps++;
        }
      }

      // 砖块镜像 + 破坏统计（先让墙落稳，再记录基准，避免刚体初始微抖被算成破坏）
      if (!settled && world && performance.now() > settleAt) {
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
          if (d > 0.16 || tilt > 0.22) b.moved = true;
        }
        if (b.moved) broken++;
      }
      state.broken = broken;

      // 投掷物
      if (projectile) {
        const t = projectile.body.getCenterOfMassTransform();
        const o = t.getOrigin();
        projectile.mesh.position.set(o.x(), o.y(), o.z());
        projectile.mesh.rotation.z += 0.3;

        trailPts.push(projectile.mesh.position.clone());
        if (trailPts.length > 26) trailPts.shift();
        const arr = trailGeo.getAttribute('position') as THREE.BufferAttribute;
        trailPts.forEach((p, i) => arr.setXYZ(i, p.x, p.y, p.z));
        arr.needsUpdate = true;
        trailGeo.setDrawRange(0, Math.max(0, trailPts.length - 1));

        projectile.age += dt;
        if (projectile.age > 7 || projectile.mesh.position.y < -1 || Math.abs(projectile.mesh.position.x) > 13) {
          clearProjectile();
        }
      }

      // 命中闪光
      flashes.forEach((f) => {
        if (f.t <= 0) { f.ring.visible = false; return; }
        f.t = Math.max(0, f.t - dt / 0.42);
        f.ring.visible = true;
        const s = 0.18 + (1 - f.t) * 1.5;
        f.ring.scale.setScalar(s);
        f.ring.lookAt(camera.position);
        (f.ring.material as THREE.LineBasicMaterial).opacity = f.t * 0.9;
      });

      // HUD
      if (angleRef.current) angleRef.current.textContent = `${state.angle.toFixed(0)}°`;
      if (chargeRef.current) chargeRef.current.style.width = `${state.charge * 100}%`;
      if (brokenRef.current) brokenRef.current.textContent = `${Math.round((broken / (COLS * ROWS)) * 100)}%`;
      if (flightRef.current) {
        // 待发时显示「满蓄力」的数据，蓄力时显示当前值——同一个数，两种读法
        const speed = state.charging
          ? MIN_SPEED + state.charge * (MAX_SPEED - MIN_SPEED)
          : MAX_SPEED;
        const range = (speed * speed * Math.sin(2 * Math.max(rad, 0.02))) / G;
        flightRef.current.textContent = `${speed.toFixed(1)} m/s · ${range.toFixed(1)} m`;
      }
      cross.lookAt(camera.position);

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
      disposed2 = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('keyup', onKeyUp);
      clearProjectile();
      bricks.forEach((b) => {
        b.mesh.traverse((o) => {
          if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
        });
      });
      if (world) {
        bricks.forEach((b) => world.removeRigidBody(b.body));
        bricks.length = 0;
      }
      owned.forEach((o) => { try { A?.destroy(o); } catch { /* already gone */ } });
      gGeo.dispose(); tGeo.dispose(); dGeo.dispose();
      aimGeo.dispose(); crossGeo.dispose(); trailGeo.dispose();
      Object.values(mats).forEach((m) => m.dispose());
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
          <span className="sketch__v" ref={angleRef}>24°</span>
        </div>
        <div className="sketch__cell sketch__cell--bar">
          <span className="sketch__k">蓄力</span>
          <span className="sketch__bar"><i ref={chargeRef} /></span>
        </div>
        <div className="sketch__cell">
          <span className="sketch__k">初速 · 射程</span>
          <span className="sketch__v" ref={flightRef}>—</span>
        </div>
        <div className="sketch__cell">
          <span className="sketch__k">墙体破坏</span>
          <span className="sketch__v" ref={brokenRef}>0%</span>
        </div>
        <div className="sketch__cell">
          <span className="sketch__k">发射</span>
          <span className="sketch__v" ref={shotsRef}>0</span>
        </div>
      </div>

      <p className="sketch__hint">
        长按蓄力 · 上下拖动抬起炮口 · 松手发射
        <span className="sketch__hint-keys">（↑↓ 调角 / 空格蓄力 / R 重建）</span>
      </p>

      <button className="sketch__reset" onClick={() => resetRef.current()}>重建墙体</button>
    </div>
  );
}