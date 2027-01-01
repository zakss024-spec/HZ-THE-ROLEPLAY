import * as THREE from 'three';
import { buildCity, buildSky, collide } from './world.js';
import { createCar, createMotor, createNameTag, animateVehicle, createBubble } from './models.js';
import { createCharacter, animateCharacter, poseRiding, resetPose, cleanLook, UNIFORMS } from './people.js';
import { createNpcs } from './npc.js';
import { createDayNight } from './daynight.js';
import { createQuality } from './quality.js';
import { createEffects } from './effects.js';
import { createCombat } from './combat.js';
import { createCrime } from './crime.js';
import { makeGun } from './armory.js';
import { initInput, keys, stick, look, touch, consume } from './input.js';

const KINDS = {
  car: { code: 1, make: createCar, max: 22, accel: 10, turn: 2, radius: 1.1, ends: 1.2, side: 1.9 },
  motor: { code: 2, make: createMotor, max: 19, accel: 13, turn: 2.6, radius: 0.55, ends: 0.6, side: 1.1 },
};

export function createGame(host, { isActive, onChatKey, onHint, onFrame, onSpeed, onSound, onCrime, onAim, onHealth }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 220);
  const fine = matchMedia('(pointer: fine)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: fine || devicePixelRatio < 2, powerPreference: 'high-performance' });
  const quality = createQuality(renderer, fine);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = fine ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  host.appendChild(renderer.domElement);
  const city = buildCity(scene);
  const sky = buildSky(scene, renderer);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const sun = new THREE.DirectionalLight(0xffdfb4, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(fine ? 2048 : 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, far: 110 });
  scene.add(sun, sun.target);
  const daylight = createDayNight(scene, { sun, city, sky });
  const npcs = createNpcs(scene);
  const bubbles = new Map();   // uid -> { sprite, left }
  let tired = false, selfId = null, horns = 0, hornWait = 0, wasHit = false;
  // Suara dari sumber di dunia: makin jauh makin pelan.
  const soundAt = (name, p) => {
    const d = p.distanceTo(me.group.position);
    if (d < 45) onSound?.(name, Math.pow(1 - d / 45, 1.5));
  };
  const effects = createEffects(scene);
  const combat = createCombat({ effects, onSound });
  const crime = createCrime({ scene, effects, combat, soundAt, onEvent: (name, data) => onCrime?.(name, data) });
  let uniform = null, health = 100, calmFor = 10, cine = null;
  const aimAt = new THREE.Vector3();
  crime.onHurt((damage) => {
    calmFor = 0;
    health -= driving ? damage / 2 : damage;
    onSound?.('tabrak', 0.35);
    if (health > 0) return onHealth?.(health, true);
    // Pingsan: bangun lagi di titik awal.
    driving = null;
    walkSpeed = 0;
    seat(me, me.group, null);
    me.group.rotation.z = 0;
    me.group.position.set(5.6, 0, 12);
    follow.set(5.6, 1.6, 12);
    health = 100;
    onHealth?.(health, false, true);
  });
  function dress() {
    const fresh = createCharacter(look_, uniform);
    fresh.group.position.copy(me.group.position);
    fresh.group.rotation.y = me.group.rotation.y;
    scene.remove(me.group);
    me = fresh;
    scene.add(me.group);
    seat(me, me.group, driving?.kind);
  }
  function dropBubble(id) {
    const b = bubbles.get(id);
    if (!b) return;
    scene.remove(b.sprite);
    b.sprite.material.map.dispose();
    b.sprite.material.dispose();
    bubbles.delete(id);
  }

  let look_ = cleanLook();
  let me = createCharacter(look_);
  me.group.position.set(5.6, 0, 12);
  me.group.rotation.y = Math.PI;
  scene.add(me.group);

  // Kendaraan parkir (belum disinkronkan antar pemain)
  const cars = [
    ['car', -3.55, 2, 0x6b3f3f], ['car', -3.55, -12, 0x3f556b], ['car', 12, 3.55, 0x8a8a84], ['car', -35.55, 14, 0x4d5c47],
    ['motor', 6.2, 6, 0x8f3b3b], ['motor', 6.2, 9, 0x35506b], ['motor', -26, 5.4, 0x2f2f33], ['motor', 38, -26.5, 0x5b6b45],
  ].map(([kind, x, z, color]) => {
    const mesh = KINDS[kind].make(color);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = z === 3.55 || z === 5.4 ? Math.PI / 2 : Math.PI;
    scene.add(mesh);
    return { kind, mesh, color, speed: 0 };
  });

  initInput({ canvas: renderer.domElement, isActive, onChatKey });

  let driving = null;
  let yaw = 0, pitch = 0.3, dist = 7, lookIdle = 10;
  let vy = 0;
  let walkSpeed = 0, wasActive = false, zoom = 1, fov = 62;
  const heading = new THREE.Vector2(0, -1);
  const follow = new THREE.Vector3(5.6, 1.6, 12);
  const focus = new THREE.Vector3();
  const remotes = new Map();
  const near = () => cars
    .filter((c) => c.mesh.position.distanceTo(me.group.position) < (c.kind === 'car' ? 3.4 : 2.2))
    .sort((a, b) => a.mesh.position.distanceTo(me.group.position) - b.mesh.position.distanceTo(me.group.position))[0];

  // Karakter duduk di atas motor, atau disembunyikan di dalam mobil.
  function seat(character, root, kind) {
    resetPose(character);
    character.group.visible = kind !== 'car';
    if (kind === 'motor') poseRiding(character);
  }

  function toggleCar() {
    if (driving) {
      if (Math.abs(driving.speed) > 3) return; // harus pelan dulu
      const h = driving.mesh.rotation.y;
      const p = me.group.position.copy(driving.mesh.position);
      const side = KINDS[driving.kind].side;
      p.x += Math.cos(h) * side; p.z -= Math.sin(h) * side;
      collide(p, 0.45);
      driving.speed = 0;
      driving.mesh.rotation.z = 0;
      driving = null;
      walkSpeed = 0;
      me.group.rotation.z = 0;
      seat(me, me.group, null);
      onSound?.('pintu');
    } else if (near()) {
      driving = near();
      seat(me, me.group, driving.kind);
      onSound?.(driving.kind === 'car' ? 'pintu' : 'starter');
      me.group.position.y = 0;
      vy = 0;
    }
  }

  function walk(ix, iz, dt) {
    const p = me.group.position;
    const amount = Math.min(1, Math.hypot(ix, iz));
    const running = !tired && !combat.aiming && (keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.run);
    const wanted = amount > 0.1 ? (running ? 7.2 : 3.1) * amount : 0;
    // Percepatan dan pengereman bertahap supaya tidak patah-patah
    walkSpeed += (wanted - walkSpeed) * (1 - Math.exp(-(wanted > walkSpeed ? 7 : 11) * dt));
    if (walkSpeed < 0.05) walkSpeed = 0;
    let turned = 0;
    if (wanted) {
      // Arah gerak mengikuti arah kamera, seperti GTA.
      const dx = ix * Math.cos(yaw) + iz * Math.sin(yaw);
      const dz = -ix * Math.sin(yaw) + iz * Math.cos(yaw);
      const len = Math.hypot(dx, dz);
      heading.set(dx / len, dz / len);
      const turn = (combat.aiming ? yaw + Math.PI : Math.atan2(dx, dz)) - me.group.rotation.y;
      const step = Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-11 * dt));
      me.group.rotation.y += step;
      turned = step / Math.max(dt, 0.001);
    }
    if (combat.aiming && !wanted) {
      const turn = yaw + Math.PI - me.group.rotation.y;
      me.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-14 * dt));
    }
    p.x += heading.x * walkSpeed * dt;
    p.z += heading.y * walkSpeed * dt;
    if (consume('Space') && p.y === 0) { vy = 6; onSound?.('lompat'); }
    const high = p.y > 0.05;
    vy -= 17 * dt;
    p.y = Math.max(0, p.y + vy * dt);
    if (p.y === 0) vy = 0;
    collide(p, 0.45);
    for (const c of [...cars.map((v) => ({ mesh: v.mesh, r: v.kind === 'car' ? 1.6 : 0.8 })), ...npcs.cars().map((mesh) => ({ mesh, r: 1.6 }))]) {
      const dx = p.x - c.mesh.position.x, dz = p.z - c.mesh.position.z, d = Math.hypot(dx, dz);
      if (d < c.r && d > 0.001) { p.x += (dx / d) * (c.r - d); p.z += (dz / d) * (c.r - d); }
    }
    if (high && p.y === 0) onSound?.('mendarat');
    if (amount > 0.1) me.emote = null;
    animateCharacter(me, walkSpeed, p.y > 0, dt);
    if (me.stepped) onSound?.('langkah', walkSpeed > 4 ? 1 : 0.55);
  }

  function drive(ix, iz, dt) {
    const car = driving, m = car.mesh, spec = KINDS[car.kind];
    const gas = -iz;
    const speedBefore = car.speed;
    if (gas > 0.1) car.speed += (car.speed < 0 ? 24 : spec.accel) * gas * dt;
    else if (gas < -0.1) car.speed += (car.speed > 0 ? 24 : 7) * gas * dt;
    else car.speed *= Math.exp(-0.9 * dt);
    if (keys.has('Space')) car.speed *= Math.exp(-5 * dt); // rem tangan
    consume('Space');
    car.speed = THREE.MathUtils.clamp(car.speed, -7, spec.max);
    m.rotation.y -= ix * dt * spec.turn * THREE.MathUtils.clamp(car.speed / 7, -1, 1);
    const h = m.rotation.y;
    m.position.x += Math.sin(h) * car.speed * dt;
    m.position.z += Math.cos(h) * car.speed * dt;
    // Dua titik tabrak: depan dan belakang
    let hit = false;
    for (const off of [spec.ends, -spec.ends]) {
      const pt = { x: m.position.x + Math.sin(h) * off, z: m.position.z + Math.cos(h) * off };
      const bx = pt.x, bz = pt.z;
      for (const other of [...cars, ...npcs.cars().map((mesh) => ({ mesh, kind: 'car' }))]) {
        if (other === car) continue;
        const dx = pt.x - other.mesh.position.x, dz = pt.z - other.mesh.position.z, d = Math.hypot(dx, dz);
        const gap = spec.radius + KINDS[other.kind].radius + 0.2;
        if (d < gap && d > 0.001) { pt.x += (dx / d) * (gap - d); pt.z += (dz / d) * (gap - d); hit = true; }
      }
      if (collide(pt, spec.radius)) hit = true;
      m.position.x += pt.x - bx;
      m.position.z += pt.z - bz;
    }
    if (hit) {
      if (!wasHit && Math.abs(car.speed) > 4) onSound?.('tabrak', Math.min(1, Math.abs(car.speed) / 14));
      car.speed *= Math.exp(-8 * dt);
    }
    wasHit = hit;
    if (keys.has('Space') && Math.abs(car.speed) > 8) onSound?.('decit', 0.6);
    animateVehicle(m, car.speed, ix, (car.speed - speedBefore) / Math.max(dt, 0.001), dt);
    me.group.position.set(m.position.x, 0, m.position.z);
    me.group.rotation.y = h;
    me.group.rotation.order = 'YXZ';
    me.group.rotation.z = car.kind === 'motor' ? m.rotation.z : 0;
    if (car.kind === 'motor') me.group.position.set(m.position.x - Math.sin(h) * 0.25, -0.06, m.position.z - Math.cos(h) * 0.25);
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
    if (driving) {
      drive(ix, iz, dt);
      if (driving.kind === 'motor') animateCharacter(me, 0, false, dt);
    } else walk(ix, iz, dt);
    hornWait -= dt;
    if (consume('KeyH') && active && driving && hornWait <= 0) {
      hornWait = 0.6;
      horns++;
      onSound?.(driving.kind === 'car' ? 'klakson' : 'klakson-motor');
    }
    onHint(!active || driving || !near() ? '' : fine ? 'Tekan F untuk naik' : 'Ketuk Naik untuk berkendara');
    onSpeed?.(active && driving ? Math.round(Math.abs(driving.speed) * 3.6) : null);

    if (active) {
      if (consume('KeyQ')) combat.cycle();
      if (consume('KeyR')) combat.reload();
    }
    combat.trigger(active && (keys.has('KeyJ') || keys.has('Fire')));
    const aimPoint = combat.update(dt, { character: me, yaw, pitch, usable: active && !driving });
    crime.update(dt, { player: me.group.position, police: policeNow(), active });
    effects.update(dt);
    calmFor += dt;
    if (health < 100 && calmFor > 6) { health = Math.min(100, health + 5 * dt); onHealth?.(health); }

    focus.copy(driving ? driving.mesh.position : me.group.position);
    const shoulder = combat.aiming && !driving ? 0.75 : 0;
    focus.x += Math.cos(yaw) * shoulder;
    focus.z -= Math.sin(yaw) * shoulder;
    focus.y += me.emote === 'duduk' ? 0.9 : 1.6;
    follow.lerp(focus, 1 - Math.exp(-16 * dt));
    if (follow.distanceTo(focus) > 6) follow.copy(focus);
    let d = driving ? dist + 2.5 : shoulder ? 3.8 : dist;
    let camPitch = pitch;
    if (!active) {   // latar layar masuk: kamera memutari kota pelan-pelan
      if (!calm) yaw += dt * 0.04;
      d = 17;
      camPitch = 0.32;
    } else if (!wasActive) { yaw = 0; }
    wasActive = active;
    const wantFov = 62 + (driving ? Math.min(12, Math.abs(driving.speed) * 0.6) : walkSpeed > 4 ? 5 : 0);
    fov += (wantFov - fov) * (1 - Math.exp(-4 * dt));
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    // Dekatkan kamera kalau terhalang gedung
    let k = 1;
    for (let t = 0.15; t <= 1; t += 0.05) {
      const probe = { x: follow.x + Math.sin(yaw) * Math.cos(camPitch) * d * t, z: follow.z + Math.cos(yaw) * Math.cos(camPitch) * d * t };
      // jauh dari pemain jaraknya dilebarkan, supaya kamera tidak terjepit di gang sempit
      if (collide(probe, t > 0.4 ? 1.15 : 0.3, true)) { k = Math.max(0.15, t - 0.05); break; }
    }
    zoom += (k - zoom) * (1 - Math.exp(-(k < zoom ? 22 : 4) * dt));
    camera.position.set(
      follow.x + Math.sin(yaw) * Math.cos(camPitch) * d * zoom,
      follow.y + Math.sin(camPitch) * d * zoom,
      follow.z + Math.cos(yaw) * Math.cos(camPitch) * d * zoom,
    );
    camera.lookAt(follow);
    if (cine) {        // adegan sinematik: kamera berputar pelan di lokasi kejadian
      cine.left -= dt;
      cine.angle += dt * 0.12;
      camera.position.set(cine.at.x + Math.sin(cine.angle) * 9, 3.2, cine.at.z + Math.cos(cine.angle) * 9);
      camera.lookAt(cine.at.x, 1.3, cine.at.z);
      if (cine.left <= 0 || !active) endCine();
    }
    if (aimPoint && !cine) {
      camera.updateMatrixWorld();
      aimAt.copy(aimPoint).project(camera);
      onAim?.((aimAt.x + 1) / 2, (1 - aimAt.y) / 2);
    } else onAim?.(null);
    sky.update(camera, dt);
    daylight(dt);
    npcs.update(dt, camera.position, active ? [me.group.position, ...[...remotes.values()].map((r) => r.root.position)] : []);
    let traffic = 0;
    for (const n of npcs.list) {
      traffic = Math.max(traffic, (1 - n.mesh.position.distanceTo(me.group.position) / 22) * Math.min(1, n.speed / 6));
      if (n.honk && !n.honked && active) soundAt('klakson', n.mesh.position);
      n.honked = n.honk;
    }
    quality.tick(dt);
    for (const [id, b] of bubbles) {
      const at = id === selfId ? me.group.position : [...remotes.values()].find((r) => r.uid === id)?.root.position;
      b.left -= dt;
      if (!at || b.left <= 0) { dropBubble(id); continue; }
      b.sprite.position.set(at.x, at.y + 2.75, at.z);
    }
    sun.position.set(focus.x - 26, 30, focus.z + 18);
    sun.target.position.copy(focus);

    const ease = 1 - Math.exp(-10 * dt);
    for (const r of remotes.values()) {
      const before = r.root.position.clone();
      r.root.position.lerp(r.target, ease);
      const turn = r.heading - r.root.rotation.y;
      const step = Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
      r.root.rotation.y += step;
      const moved = Math.hypot(r.root.position.x - before.x, r.root.position.z - before.z) / Math.max(dt, 0.001);
      const rate = step / Math.max(dt, 0.001);
      if (r.ride) animateVehicle(r.ride, moved, THREE.MathUtils.clamp(-rate / 1.8, -1, 1), 0, dt);
      if (r.kind === 'motor') r.character.group.rotation.z = r.ride.rotation.z;
      if (r.gun) r.gun.visible = !r.kind;
      if (!r.kind) r.character.pose = r.aiming && r.gun ? 'aim' : null;
      if (r.kind !== 'car') animateCharacter(r.character, r.kind ? 0 : Math.min(moved, 8), !r.kind && r.root.position.y > 0.1, dt);
    }
    const siren = crime.siren;
    onFrame?.(dt, { siren: siren && active ? Math.max(0, 1 - siren.distanceTo(me.group.position) / 90) : 0, kind: active ? driving?.kind || null : null, speed: driving ? Math.abs(driving.speed) : 0, traffic: active ? Math.max(0, traffic) : 0 });
  }

  const policeNow = () => api.isFighting?.() || false;
  function endCine() {
    if (!cine) return;
    const done = cine.done;
    cine = null;
    done?.();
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

  const api = {
    scene,
    quality,
    combat,
    crime,
    cinematic(a, b, seconds, done) {
      const at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      // Cari sudut pandang yang tidak terhalang tembok.
      let angle = 0;
      for (; angle < Math.PI * 2; angle += 0.5) {
        const clear = [0.3, 0.6, 0.9, 1].every((t) => !collide({ x: at.x + Math.sin(angle) * 9 * t, z: at.z + Math.cos(angle) * 9 * t }, 0.3, true));
        if (clear) break;
      }
      cine = { at, angle, left: seconds, done };
    },
    endCinematic: endCine,
    setUniform(next) {
      if (next === uniform) return;
      uniform = next;
      dress();
    },
    moving: () => npcs.list.map((n) => ({ x: n.mesh.position.x, z: n.mesh.position.z })),
    emote(name) { if (!driving) me.emote = me.emote === name ? null : name; },
    // Keadaan untuk pekerjaan dan peta
    info() {
      const o = driving ? driving.mesh : me.group;
      return { pos: o.position, yaw, heading: o.rotation.y, vehicle: driving?.kind || null, speed: driving ? Math.abs(driving.speed) : 0 };
    },
    vehicles: () => cars.map((c) => ({ x: c.mesh.position.x, z: c.mesh.position.z, kind: c.kind })),
    others: () => [...remotes.values()].map((r) => ({ x: r.root.position.x, z: r.root.position.z })),
    attach(object) { (driving ? driving.mesh : me.group).add(object); },
    setLook(next) {
      look_ = cleanLook(next);
      dress();
    },
    getState() {
      const o = driving ? driving.mesh : me.group;
      return { x: o.position.x, y: o.position.y, z: o.position.z, h: o.rotation.y, v: driving ? KINDS[driving.kind].code : 0, c: driving ? driving.color : 0, e: me.emote, n: horns, look: look_, o: uniform, w: combat.weapon, a: combat.aiming, s: combat.shots };
    },
    updateRemote(id, name, s) {
      if (![s.x, s.y, s.z, s.h].every(Number.isFinite)) return;
      const look = cleanLook(s.look), outfit = Object.hasOwn(UNIFORMS, s.o) ? s.o : null;
      const lookKey = `${Object.values(look).join()}${outfit}`;
      let r = remotes.get(id);
      if (r && r.lookKey !== lookKey) { this.removeRemote(id); r = null; }
      if (!r) {
        const root = new THREE.Group();
        const character = createCharacter(look, outfit);
        root.add(character.group, createNameTag(name));
        root.position.set(s.x, s.y, s.z);
        root.rotation.y = s.h;
        scene.add(root);
        r = { root, character, lookKey, kind: null, ride: null, rideKey: '', target: new THREE.Vector3(), heading: s.h };
        remotes.set(id, r);
      }
      const kind = s.v === 1 ? 'car' : s.v === 2 ? 'motor' : null;
      const color = Number.isInteger(s.c) ? s.c & 0xffffff : 0;
      const rideKey = kind ? `${kind}${color}` : '';
      if (rideKey !== r.rideKey) {
        if (r.ride) r.root.remove(r.ride);
        r.ride = kind ? KINDS[kind].make(color) : null;
        if (r.ride) r.root.add(r.ride);
        seat(r.character, r.character.group, kind);
        r.character.group.rotation.z = 0;
        r.character.group.position.set(0, kind === 'motor' ? -0.06 : 0, kind === 'motor' ? -0.25 : 0);
        r.kind = kind;
        r.rideKey = rideKey;
      }
      r.uid = typeof s.u === 'string' ? s.u : null;
      r.target.set(s.x, s.y, s.z);
      r.character.emote = ['lambai', 'duduk', 'joget', 'angkat'].includes(s.e) && !kind ? s.e : null;
      if (Number.isInteger(s.n) && r.horns !== undefined && s.n !== r.horns && kind) soundAt(kind === 'car' ? 'klakson' : 'klakson-motor', r.root.position);
      r.horns = s.n;
      r.heading = s.h;
      const gunId = ['pistol', 'smg', 'rifle', 'shotgun'].includes(s.w) ? s.w : null;
      if (gunId !== (r.gunId || null)) {
        r.gun = gunId ? makeGun(gunId) : null;
        r.character.hold(r.gun);
        r.gunId = gunId;
      }
      r.aiming = s.a === true;
      if (gunId && Number.isInteger(s.s) && r.shots !== undefined && s.s !== r.shots) {
        const h = r.root.rotation.y;
        const from = r.root.position.clone().add({ x: Math.sin(h) * 0.7, y: 1.42, z: Math.cos(h) * 0.7 });
        effects.shot(from, from.clone().add({ x: Math.sin(h) * 14, y: 0, z: Math.cos(h) * 14 }));
        soundAt(gunId, r.root.position);
      }
      r.shots = s.s;
      r.seen = performance.now();
    },
    setSelf(id) {
      selfId = id;
      if (!id) for (const key of [...bubbles.keys()]) dropBubble(key);
    },
    setTired(value) { tired = value; },
    say(uid, text) {
      dropBubble(uid);
      const sprite = createBubble(text);
      sprite.position.y = -20;
      scene.add(sprite);
      bubbles.set(uid, { sprite, left: 6 });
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
  return api;
}
