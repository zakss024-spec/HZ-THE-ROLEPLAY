import * as THREE from 'three';
import { fabric } from './textures.js';

const cloth = fabric();
const cache = new Map();
function mat(color, opt = {}) {
  const key = color + JSON.stringify(opt, (k, v) => (k === 'map' ? v.uuid : v));
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opt }));
  return cache.get(key);
}
function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);
const ball = (r) => new THREE.SphereGeometry(r, 20, 16);
const group = (parent, x, y, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};

// Pilihan penampilan. Yang dikirim ke pemain lain hanya nomornya.
export const PALETTE = {
  shirt: [0x6d88a3, 0xa8825f, 0x8f4a4a, 0x5f7a5a, 0xd8d4cb, 0x34363b],
  pants: [0x3a4452, 0x2b2c2f, 0x6b5d48, 0x56626b, 0x4a3b33],
  hair: [0x241c18, 0x4a3020, 0x7a5a34, 0x9a9a96, 0x111214],
};
export const cleanLook = (look) => Object.fromEntries(Object.entries(PALETTE).map(
  ([k, list]) => [k, Number.isInteger(look?.[k]) && look[k] >= 0 && look[k] < list.length ? look[k] : 0],
));

export function createCharacter(look) {
  const pick = cleanLook(look);
  const outer = new THREE.Group();
  const root = new THREE.Group();   // badan: bisa naik-turun dan condong
  outer.add(root);
  const skin = mat(0xb98a6c), hair = mat(PALETTE.hair[pick.hair], { roughness: 0.95 });
  const top = mat(PALETTE.shirt[pick.shirt], { map: cloth }), pants = mat(PALETTE.pants[pick.pants], { map: cloth });
  const shoe = mat(0x222326, { roughness: 0.6 }), dark = mat(0x1d1714);

  // Badan dibentuk dari satu lengkungan: pinggang ramping, dada dan bahu lebar.
  const shape = [[0, 0.99], [0.21, 1.0], [0.2, 1.1], [0.23, 1.28], [0.28, 1.43], [0.27, 1.52], [0.19, 1.59], [0.08, 1.63], [0, 1.63]];
  add(root, new THREE.LatheGeometry(shape.map(([x, y]) => new THREE.Vector2(x, y)), 24), top).scale.z = 0.66;
  add(root, ball(0.2), pants, 0, 0.98).scale.set(1.08, 0.72, 0.72);
  add(root, new THREE.TorusGeometry(0.2, 0.035, 8, 24).rotateX(Math.PI / 2), mat(0x2a211c), 0, 1.02).scale.set(1.04, 1, 0.68);
  add(root, new THREE.CylinderGeometry(0.085, 0.095, 0.14, 12), skin, 0, 1.66);

  const head = group(root, 0, 1.87);
  add(head, ball(0.18), skin).scale.set(0.95, 1.12, 1);
  add(head, new THREE.SphereGeometry(0.19, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.03, -0.012).scale.set(1, 1.08, 1.05);
  head.children[1].rotation.x = -0.35;
  for (const x of [-0.065, 0.065]) {
    add(head, ball(0.022), dark, x, 0.02, 0.168);
    add(head, new THREE.BoxGeometry(0.07, 0.014, 0.02), hair, x, 0.072, 0.17);
    add(head, ball(0.035), skin, x * 2.65, 0, 0);
  }
  add(head, ball(0.03), skin, 0, -0.03, 0.18);
  add(head, new THREE.BoxGeometry(0.075, 0.013, 0.015), mat(0x7a4a42), 0, -0.095, 0.165);

  // Tiap lengan/kaki punya dua ruas (lutut dan siku).
  const legs = [], knees = [], arms = [], elbows = [];
  // Ruas berbentuk mengecil dan menyatu di sendi.
  const segment = (parent, rTop, rBottom, len, material) => {
    add(parent, new THREE.CylinderGeometry(rTop, rBottom, len, 16, 1, true), material, 0, -len / 2);
    add(parent, ball(rTop), material);
    add(parent, ball(rBottom), material, 0, -len);
  };
  for (const x of [-0.12, 0.12]) {
    const hip = group(root, x, 0.95);
    segment(hip, 0.115, 0.085, 0.43, pants);
    const knee = group(hip, 0, -0.43);
    segment(knee, 0.085, 0.066, 0.43, pants);
    add(knee, capsule(0.08, 0.16).rotateX(Math.PI / 2), shoe, 0, -0.455, 0.06).scale.y = 0.8;
    legs.push(hip); knees.push(knee);
  }
  for (const x of [-0.31, 0.31]) {
    const shoulder = group(root, x, 1.47);
    shoulder.rotation.z = Math.sign(x) * 0.07;
    segment(shoulder, 0.085, 0.062, 0.3, top);
    const elbow = group(shoulder, 0, -0.3);
    segment(elbow, 0.058, 0.04, 0.28, skin);
    add(elbow, ball(0.055), skin, 0, -0.34).scale.set(0.75, 1.25, 1);
    arms.push(shoulder); elbows.push(elbow);
  }
  return { group: outer, body: root, head, legs, knees, arms, elbows, phase: Math.random() * 6, time: Math.random() * 9, gait: 0, lean: 0, roll: 0, air: false, land: 0 };
}

// speed: kecepatan gerak (unit/detik); air: di udara; turn: kecepatan belok (rad/detik)
export function animateCharacter(c, speed, air, dt, turn = 0) {
  const blend = (from, to, rate) => from + (to - from) * (1 - Math.exp(-rate * dt));
  c.time += dt;
  c.gait = blend(c.gait, speed, 9);
  const walk = Math.min(1, c.gait / 1.6);                       // 0 diam, 1 bergerak
  const run = THREE.MathUtils.clamp((c.gait - 3.4) / 3.6, 0, 1);  // 0 jalan, 1 lari
  c.phase += c.gait * dt * (2.3 - run * 0.55);
  const s = Math.sin(c.phase), cos = Math.cos(c.phase);
  if (c.air && !air) c.land = 1;                                // baru mendarat: tekuk lutut
  c.air = air;
  c.land = Math.max(0, c.land - dt * 4.5);
  const crouch = Math.sin(c.land * Math.PI) * 0.5;
  const breath = Math.sin(c.time * 1.7) * (1 - walk);

  const set = (part, target, rate = 18) => { part.rotation.x = blend(part.rotation.x, target, rate); };
  const stride = (0.52 + run * 0.38) * walk;
  set(c.legs[0], air ? -0.75 : s * stride - crouch);
  set(c.legs[1], air ? 0.15 : -s * stride - crouch);
  set(c.knees[0], air ? 1.15 : Math.max(0, -cos) * (0.75 + run * 0.85) * walk + 0.05 + crouch * 2);
  set(c.knees[1], air ? 0.7 : Math.max(0, cos) * (0.75 + run * 0.85) * walk + 0.05 + crouch * 2);
  const swing = (0.42 + run * 0.6) * walk;
  set(c.arms[0], air ? -1 : -s * swing + breath * 0.035, 14);
  set(c.arms[1], air ? -1 : s * swing + breath * 0.035, 14);
  const elbow = air ? -0.7 : -0.14 - run * 1.25;
  set(c.elbows[0], elbow - Math.max(0, s) * 0.3 * walk, 10);
  set(c.elbows[1], elbow - Math.max(0, -s) * 0.3 * walk, 10);

  c.lean = blend(c.lean, walk * 0.05 + run * 0.2, 7);
  c.roll = blend(c.roll, THREE.MathUtils.clamp(-turn * c.gait * 0.012, -0.2, 0.2), 7);
  c.body.position.y = air ? 0 : Math.abs(cos) * (0.035 + run * 0.055) * walk - crouch * 0.22 + breath * 0.006;
  c.body.rotation.set(c.lean + crouch * 0.25, s * 0.07 * walk, c.roll);
  c.head.rotation.set(-c.lean * 0.7, Math.sin(c.time * 0.45) * 0.3 * (1 - walk), 0);
}

// Bentuk samping mobil diekstrusi lalu ujungnya dibulatkan.
function profile(points, width, bevel) {
  const shape = new THREE.Shape();
  shape.moveTo(...points[0]);
  for (const p of points.slice(1)) shape.quadraticCurveTo(...p);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 16 });
  geometry.translate(0, 0, -width / 2);
  return geometry.rotateY(-Math.PI / 2);
}

export function createCar(color = 0x6b3f3f) {
  const vehicle = new THREE.Group();
  const car = new THREE.Group();    // bodi: miring saat belok dan mengerem
  vehicle.add(car);
  const wheels = [], steer = [];
  const paint = mat(color, { roughness: 0.35, metalness: 0.35 });
  const glass = mat(0x24333d, { roughness: 0.12, metalness: 0.5 });
  const trim = mat(0x191a1c, { roughness: 0.7 });
  const chrome = mat(0xb9bcc0, { roughness: 0.3, metalness: 0.7 });
  // [titik kontrol x,y, titik tujuan x,y]; x = depan-belakang mobil
  add(car, profile([[-2, 0.48], [0, 0.42, 1.98, 0.48], [2.14, 0.6, 2.06, 0.83], [1.75, 1.04, 0.95, 1.08], [-0.3, 1.14, -1.45, 1.08], [-2.1, 1.05, -2.08, 0.8], [-2.1, 0.55, -2, 0.48]], 1.74, 0.12), paint);
  add(car, profile([[-1.4, 1.08], [-0.2, 1.08, 1.05, 1.08], [0.6, 1.62, 0.15, 1.7], [-0.45, 1.76, -0.85, 1.66], [-1.2, 1.5, -1.4, 1.08]], 1.54, 0.08), glass);
  add(car, profile([[-0.9, 1.69], [-0.4, 1.8, 0.2, 1.73], [-0.35, 1.72, -0.9, 1.69]], 1.5, 0.08), paint);
  for (const x of [-0.82, 0.82]) {
    add(car, new THREE.BoxGeometry(0.05, 0.62, 0.09), paint, x, 1.4, -0.3);
    add(car, ball(0.11), paint, x * 1.22, 1.14, 0.8).scale.set(1.3, 0.8, 0.7);
  }
  for (const z of [-2.14, 2.14]) add(car, capsule(0.09, 1.55).rotateZ(Math.PI / 2), trim, 0, 0.55, z);
  for (const x of [-0.62, 0.62]) {
    add(car, ball(0.13), mat(0xe8e3c8, { emissive: 0x555040 }), x, 0.8, 2.12).scale.set(1.5, 0.8, 0.45);
    add(car, ball(0.13), mat(0x9c2e2e, { emissive: 0x2a0808 }), x, 0.84, -2.15).scale.set(1.5, 0.7, 0.45);
  }
  const tire = new THREE.TorusGeometry(0.3, 0.13, 12, 28).rotateY(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(0.23, 0.23, 0.24, 20).rotateZ(Math.PI / 2);
  for (const x of [-0.95, 0.95]) {
    for (const z of [-1.35, 1.35]) {
      const pivot = group(vehicle, x, 0.43, z);
      const wheel = group(pivot, 0, 0);
      add(wheel, tire, trim);
      add(wheel, rim, chrome);
      for (let k = 0; k < 3; k++) add(wheel, new THREE.BoxGeometry(0.02, 0.4, 0.05), trim, x * 0.13, 0, 0).rotation.x = (k * Math.PI) / 3;
      wheels.push(wheel);
      if (z > 0) steer.push(pivot);
    }
  }
  vehicle.userData = { body: car, wheels, steer, radius: 0.43 };
  return vehicle;
}

export function createNameTag(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 64;
  const g = canvas.getContext('2d');
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(0,0,0,.75)';
  g.fillStyle = '#f2f4f5';
  g.strokeText(name, 160, 32, 310);
  g.fillText(name, 160, 32, 310);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(2.6, 0.52, 1);
  sprite.position.y = 2.5;
  return sprite;
}

// Posisi duduk di motor
export function poseRiding(c) {
  c.legs.forEach((l, i) => { l.rotation.x = -1.35; l.rotation.z = (i ? 1 : -1) * 0.12; });
  c.knees.forEach((k) => { k.rotation.x = 1.35; });
  c.arms.forEach((a) => { a.rotation.x = -0.95; });
  c.elbows.forEach((e) => { e.rotation.x = -0.35; });
}
export function resetPose(c) {
  [...c.legs, ...c.knees, ...c.arms, ...c.elbows].forEach((p) => { p.rotation.x = 0; });
  c.body.position.set(0, 0, 0);
  c.body.rotation.set(0, 0, 0);
  c.head.rotation.set(0, 0, 0);
  c.gait = c.lean = c.roll = c.land = 0;
  c.air = false;
  c.legs.forEach((l) => { l.rotation.z = 0; });
}

export function createMotor(color = 0x8f3b3b) {
  const bike = new THREE.Group();
  const paint = mat(color, { roughness: 0.35, metalness: 0.35 });
  const trim = mat(0x191a1c, { roughness: 0.7 });
  const chrome = mat(0xb9bcc0, { roughness: 0.3, metalness: 0.7 });
  const tire = new THREE.TorusGeometry(0.27, 0.08, 12, 28).rotateY(Math.PI / 2);
  const wheels = [-0.68, 0.72].map((z) => {
    const wheel = group(bike, 0, 0.35, z);
    add(wheel, tire, trim);
    add(wheel, new THREE.CylinderGeometry(0.11, 0.11, 0.16, 16).rotateZ(Math.PI / 2), chrome);
    for (let k = 0; k < 3; k++) add(wheel, new THREE.BoxGeometry(0.03, 0.44, 0.025), chrome).rotation.x = (k * Math.PI) / 3;
    return wheel;
  });
  bike.userData = { wheels, steer: [], radius: 0.35 };
  bike.rotation.order = 'YXZ';   // supaya motor miring mengikuti arahnya
  add(bike, capsule(0.2, 0.55).rotateX(Math.PI / 2), paint, 0, 0.62, -0.22).scale.set(1, 0.9, 1);
  add(bike, capsule(0.14, 0.62).rotateX(Math.PI / 2), trim, 0, 0.86, -0.3).scale.set(1.1, 0.55, 1);  // jok
  add(bike, capsule(0.17, 0.35), paint, 0, 0.72, 0.5).rotation.x = -0.35;                            // tameng depan
  add(bike, capsule(0.09, 0.3).rotateX(Math.PI / 2), trim, 0, 0.36, 0.05);                           // mesin
  add(bike, new THREE.CylinderGeometry(0.035, 0.035, 0.85, 10), chrome, 0, 0.72, 0.65).rotation.x = -0.35;
  add(bike, new THREE.CylinderGeometry(0.025, 0.025, 0.7, 10).rotateZ(Math.PI / 2), chrome, 0, 1.14, 0.48);
  add(bike, ball(0.1), mat(0xe8e3c8, { emissive: 0x555040 }), 0, 1.02, 0.6);
  add(bike, new THREE.CylinderGeometry(0.05, 0.06, 0.6, 10).rotateX(Math.PI / 2), chrome, 0.2, 0.4, -0.55);
  return bike;
}

function signBoard(text, w, h, bg) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#f1ead8';
  g.font = 'bold 34px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 34, 240);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map }));
}

// Warung dan pos ronda menghadap +z
export function createWarung() {
  const g = new THREE.Group();
  const wood = mat(0x7a5a3c), dark = mat(0x4e3a29);
  add(g, new THREE.BoxGeometry(3.6, 2.4, 0.15), mat(0x8a7a5c), 0, 1.2, -1.2);
  for (const x of [-1.75, 1.75]) add(g, new THREE.BoxGeometry(0.12, 2.4, 1), wood, x, 1.2, -0.7);
  add(g, new THREE.BoxGeometry(3.6, 0.95, 0.5), wood, 0, 0.48, 0.45);
  add(g, new THREE.BoxGeometry(3.75, 0.09, 0.65), dark, 0, 0.99, 0.45);
  for (const y of [1.35, 1.95]) add(g, new THREE.BoxGeometry(3.4, 0.07, 0.35), dark, 0, y, -0.95);
  const goods = [0xa8483c, 0xc29a45, 0x5d7c58, 0x4f6d8a, 0xd0c7b2];
  for (let i = 0; i < 24; i++) {
    add(g, new THREE.CylinderGeometry(0.09, 0.09, 0.32, 10), mat(goods[i % goods.length]), -1.5 + (i % 12) * 0.27, i < 12 ? 1.55 : 2.15, -0.95);
  }
  for (const x of [-1.2, -0.6, 0.9]) add(g, new THREE.CylinderGeometry(0.17, 0.17, 0.34, 14), mat(0xbcd0cf, { transparent: true, opacity: 0.6 }), x, 1.2, 0.45);
  add(g, new THREE.BoxGeometry(4, 0.1, 2.5), mat(0x76493b), 0, 2.55, -0.15).rotation.x = 0.14;
  const sign = signBoard('WARUNG ASTERRA', 2.8, 0.55, '#7c3b33');
  sign.position.set(0, 2.6, 1.14);
  g.add(sign);
  return g;
}

export function createPosRonda() {
  const g = new THREE.Group();
  const wood = mat(0x7a5a3c), green = mat(0x55704f);
  add(g, new THREE.BoxGeometry(2.8, 0.18, 2.4), wood, 0, 0.55, 0);
  for (const x of [-1.25, 1.25]) for (const z of [-1.05, 1.05]) add(g, new THREE.BoxGeometry(0.14, 2.5, 0.14), wood, x, 1.25, z);
  for (const x of [-1.3, 1.3]) add(g, new THREE.BoxGeometry(0.09, 0.55, 2.2), green, x, 0.95, 0);
  add(g, new THREE.BoxGeometry(2.6, 0.55, 0.09), green, 0, 0.95, -1.1);
  add(g, new THREE.ConeGeometry(2.3, 0.9, 4).rotateY(Math.PI / 4), mat(0x8a4f3a), 0, 2.93, 0);
  add(g, capsule(0.14, 0.55), mat(0x5e422b), 0.9, 1.85, 1.05);   // kentongan
  const sign = signBoard('POS RONDA', 1.7, 0.42, '#3f5a3c');
  sign.position.set(-0.2, 2.3, 1.14);
  g.add(sign);
  return g;
}

// Roda berputar, roda depan berbelok, bodi ikut miring.
export function animateVehicle(mesh, speed, steer, accel, dt) {
  const u = mesh.userData;
  const ease = 1 - Math.exp(-9 * dt);
  for (const w of u.wheels) w.rotation.x += (speed / u.radius) * dt;
  for (const p of u.steer) p.rotation.y += (-steer * 0.45 - p.rotation.y) * ease;
  const fast = THREE.MathUtils.clamp(speed / 14, -1, 1);
  if (u.body) {
    u.body.rotation.z += (-steer * fast * 0.07 - u.body.rotation.z) * ease;
    u.body.rotation.x += (THREE.MathUtils.clamp(-accel * 0.0035, -0.04, 0.06) - u.body.rotation.x) * ease;
  } else {
    mesh.rotation.z += (steer * fast * 0.42 - mesh.rotation.z) * ease;
  }
}
