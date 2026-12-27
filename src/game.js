import * as THREE from 'three';
import { buildCity, collide } from './world.js';
import { createCharacter, animateCharacter, createCar, createNameTag } from './models.js';
import { initInput, keys, stick, look, touch, consume } from './input.js';

export function createGame(host, { isActive, onChatKey, onHint }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 220);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  host.appendChild(renderer.domElement);
  buildCity(scene);

  const sun = new THREE.DirectionalLight(0xfff0da, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, far: 110 });
  scene.add(sun, sun.target);

  const me = createCharacter(0x4f6272);
  me.group.position.set(2.5, 0, 8);
  me.group.rotation.y = Math.PI;
  scene.add(me.group);

  // Mobil parkir (belum disinkronkan antar pemain)
  const cars = [[-2.2, 2, 0x6b3f3f], [-2.2, -12, 0x3f556b], [12, 2.2, 0x8a8a84], [-34.2, 14, 0x4d5c47]].map(([x, z, color]) => {
    const mesh = createCar(color);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = x === 12 ? Math.PI / 2 : Math.PI;
    scene.add(mesh);
    return { mesh, color, speed: 0 };
  });

  initInput({ canvas: renderer.domElement, isActive, onChatKey });

  let driving = null;
  let yaw = 0, pitch = 0.3, dist = 7, lookIdle = 10;
  let vy = 0;
  const focus = new THREE.Vector3();
  const remotes = new Map();
  const near = () => cars.find((c) => c.mesh.position.distanceTo(me.group.position) < 3.4);

  function toggleCar() {
    if (driving) {
      if (Math.abs(driving.speed) > 3) return; // harus pelan dulu
      const h = driving.mesh.rotation.y;
      const p = me.group.position.copy(driving.mesh.position);
      p.x += Math.cos(h) * 1.9; p.z -= Math.sin(h) * 1.9;
      collide(p, 0.45);
      driving.speed = 0;
      driving = null;
      me.group.visible = true;
    } else if (near()) {
      driving = near();
      me.group.visible = false;
      me.group.position.y = 0;
      vy = 0;
    }
  }

  function walk(ix, iz, dt) {
    const p = me.group.position;
    const amount = Math.min(1, Math.hypot(ix, iz));
    const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.run;
    const speed = amount > 0.1 ? (running ? 7.5 : 3.2) * amount : 0;
    if (speed) {
      // Arah gerak mengikuti arah kamera, seperti GTA.
      const dx = ix * Math.cos(yaw) + iz * Math.sin(yaw);
      const dz = -ix * Math.sin(yaw) + iz * Math.cos(yaw);
      const len = Math.hypot(dx, dz);
      p.x += (dx / len) * speed * dt;
      p.z += (dz / len) * speed * dt;
      const turn = Math.atan2(dx, dz) - me.group.rotation.y;
      me.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-12 * dt));
    }
    if (consume('Space') && p.y === 0) vy = 6;
    vy -= 17 * dt;
    p.y = Math.max(0, p.y + vy * dt);
    if (p.y === 0) vy = 0;
    collide(p, 0.45);
    for (const c of cars) {
      const dx = p.x - c.mesh.position.x, dz = p.z - c.mesh.position.z, d = Math.hypot(dx, dz);
      if (d < 1.6 && d > 0.001) { p.x += (dx / d) * (1.6 - d); p.z += (dz / d) * (1.6 - d); }
    }
    animateCharacter(me, speed, p.y > 0, dt);
  }

  function drive(ix, iz, dt) {
    const car = driving, m = car.mesh;
    const gas = -iz;
    if (gas > 0.1) car.speed += (car.speed < 0 ? 24 : 10) * gas * dt;
    else if (gas < -0.1) car.speed += (car.speed > 0 ? 24 : 7) * gas * dt;
    else car.speed *= Math.exp(-0.9 * dt);
    if (keys.has('Space')) car.speed *= Math.exp(-5 * dt); // rem tangan
    consume('Space');
    car.speed = THREE.MathUtils.clamp(car.speed, -7, 22);
    m.rotation.y -= ix * dt * 2 * THREE.MathUtils.clamp(car.speed / 7, -1, 1);
    const h = m.rotation.y;
    m.position.x += Math.sin(h) * car.speed * dt;
    m.position.z += Math.cos(h) * car.speed * dt;
    // Dua titik tabrak: depan dan belakang
    let hit = false;
    for (const off of [1.2, -1.2]) {
      const pt = { x: m.position.x + Math.sin(h) * off, z: m.position.z + Math.cos(h) * off };
      const bx = pt.x, bz = pt.z;
      for (const other of cars) {
        if (other === car) continue;
        const dx = pt.x - other.mesh.position.x, dz = pt.z - other.mesh.position.z, d = Math.hypot(dx, dz);
        if (d < 2.4 && d > 0.001) { pt.x += (dx / d) * (2.4 - d); pt.z += (dz / d) * (2.4 - d); hit = true; }
      }
      if (collide(pt, 1.1)) hit = true;
      m.position.x += pt.x - bx;
      m.position.z += pt.z - bz;
    }
    if (hit) car.speed *= Math.exp(-8 * dt);
    me.group.position.set(m.position.x, 0, m.position.z);
    if (lookIdle > 1.5) {
      const diff = h + Math.PI - yaw;
      yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-3 * dt));
    }
  }

  function update(dt) {
    const active = isActive();
    if (look.dx || look.dy) lookIdle = 0; else lookIdle += dt;
    yaw -= look.dx * 0.005;
    pitch = THREE.MathUtils.clamp(pitch + look.dy * 0.004, 0.02, 1.2);
    dist = THREE.MathUtils.clamp(dist + look.zoom * 0.8, 4, 14);
    look.dx = look.dy = look.zoom = 0;

    const down = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    let ix = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + stick.x;
    let iz = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp') + stick.y;
    if (!active) ix = iz = 0;
    ix = THREE.MathUtils.clamp(ix, -1, 1);
    iz = THREE.MathUtils.clamp(iz, -1, 1);
    if (consume('KeyF') && active) toggleCar();
    if (driving) drive(ix, iz, dt); else walk(ix, iz, dt);
    onHint(!active ? '' : driving ? `${Math.round(Math.abs(driving.speed) * 3.6)} km/jam · F untuk turun` : near() ? 'Tekan F / tombol mobil untuk naik' : '');

    focus.copy(driving ? driving.mesh.position : me.group.position);
    focus.y += 1.6;
    const d = driving ? dist + 2.5 : dist;
    // Dekatkan kamera kalau terhalang gedung
    let k = 1;
    for (let t = 0.15; t <= 1; t += 0.05) {
      const probe = { x: focus.x + Math.sin(yaw) * Math.cos(pitch) * d * t, z: focus.z + Math.cos(yaw) * Math.cos(pitch) * d * t };
      if (collide(probe, 0.3)) { k = Math.max(0.15, t - 0.05); break; }
    }
    camera.position.set(
      focus.x + Math.sin(yaw) * Math.cos(pitch) * d * k,
      focus.y + Math.sin(pitch) * d * k,
      focus.z + Math.cos(yaw) * Math.cos(pitch) * d * k,
    );
    camera.lookAt(focus);
    sun.position.set(focus.x - 20, 35, focus.z + 15);
    sun.target.position.copy(focus);

    const ease = 1 - Math.exp(-10 * dt);
    for (const r of remotes.values()) {
      const before = r.root.position.clone();
      r.root.position.lerp(r.target, ease);
      const turn = r.heading - r.root.rotation.y;
      r.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
      const moved = Math.hypot(r.root.position.x - before.x, r.root.position.z - before.z) / Math.max(dt, 0.001);
      animateCharacter(r.character, Math.min(moved, 8), r.root.position.y > 0.1, dt);
    }
  }

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    update(Math.min(clock.getDelta(), 0.05));
    renderer.render(scene, camera);
  });
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  return {
    getState() {
      const o = driving ? driving.mesh : me.group;
      return { x: o.position.x, y: o.position.y, z: o.position.z, h: o.rotation.y, car: driving ? driving.color : 0 };
    },
    updateRemote(id, name, s) {
      if (![s.x, s.y, s.z, s.h].every(Number.isFinite)) return;
      let r = remotes.get(id);
      if (!r) {
        const root = new THREE.Group();
        const character = createCharacter(0x76604d);
        root.add(character.group, createNameTag(name));
        root.position.set(s.x, s.y, s.z);
        root.rotation.y = s.h;
        scene.add(root);
        r = { root, character, car: null, carColor: 0, target: new THREE.Vector3(), heading: s.h };
        remotes.set(id, r);
      }
      const color = Number.isInteger(s.car) ? s.car : 0;
      if (color !== r.carColor) {
        if (r.car) r.root.remove(r.car);
        r.car = color ? createCar(color) : null;
        if (r.car) r.root.add(r.car);
        r.character.group.visible = !color;
        r.carColor = color;
      }
      r.target.set(s.x, s.y, s.z);
      r.heading = s.h;
      r.seen = performance.now();
    },
    removeRemote(id) {
      const r = remotes.get(id);
      if (r) { scene.remove(r.root); remotes.delete(id); }
    },
    dropStale(ms) {
      for (const [id, r] of remotes) if (performance.now() - r.seen > ms) this.removeRemote(id);
    },
    get remoteCount() { return remotes.size; },
  };
}
