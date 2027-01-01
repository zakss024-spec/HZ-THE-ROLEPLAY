import * as THREE from 'three';
import { mergeLocal } from './merge.js';
import { fromKit } from './assets.js';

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

const CARS = ['sedan', 'sedan-sports', 'hatchback-sports', 'suv', 'suv-luxury', 'taxi', 'van', 'truck', 'delivery'];
const CAR_SCALE = 1.55;

// kind: angka (warna lama, dipetakan ke jenis mobil) atau nama model di paket mobil.
export function createCar(kind = 0) {
  const name = typeof kind === 'string' ? kind : CARS[kind % CARS.length];
  const vehicle = new THREE.Group();
  const model = fromKit('mobil', name);
  model.scale.setScalar(CAR_SCALE);
  vehicle.add(model);
  const wheels = [], steer = [], found = [];
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
    if (/^wheel-/.test(o.name)) found.push(o);
  });
  for (const wheel of found) {
    if (/front/.test(wheel.name)) {         // poros belok terpisah dari putaran roda
      const pivot = new THREE.Group();
      pivot.position.copy(wheel.position);
      wheel.parent.add(pivot);
      wheel.position.set(0, 0, 0);
      pivot.add(wheel);
      steer.push(pivot);
    }
    wheels.push(wheel);
  }
  vehicle.userData = { body: model, wheels, steer, radius: 0.46 };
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
  sprite.position.y = 2.45;
  return sprite;
}

// Balon ucapan di atas kepala
export function createBubble(text) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const font = '600 28px sans-serif';
  g.font = font;
  const lines = [''];
  for (const word of [...text].slice(0, 90).join('').split(/\s+/)) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (g.measureText(next).width > 420 && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
  }
  const width = Math.min(440, Math.max(...lines.map((l) => g.measureText(l).width))) + 36;
  canvas.width = width; canvas.height = lines.length * 36 + 22;
  g.fillStyle = 'rgba(23,25,27,.88)';
  g.beginPath();
  g.roundRect(0, 0, canvas.width, canvas.height, 16);
  g.fill();
  g.font = font;
  g.fillStyle = '#ecebe4';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, width / 2, 29 + i * 36, width - 24));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sprite.scale.set(canvas.width / 120, canvas.height / 120, 1);
  sprite.center.set(0.5, 0);
  return sprite;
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
  bike.rotation.order = 'YXZ';   // supaya motor miring mengikuti arahnya
  add(bike, capsule(0.2, 0.55).rotateX(Math.PI / 2), paint, 0, 0.62, -0.22).scale.set(1, 0.9, 1);
  add(bike, capsule(0.14, 0.62).rotateX(Math.PI / 2), trim, 0, 0.86, -0.3).scale.set(1.1, 0.55, 1);  // jok
  add(bike, capsule(0.17, 0.35), paint, 0, 0.72, 0.5).rotation.x = -0.35;                            // tameng depan
  add(bike, capsule(0.09, 0.3).rotateX(Math.PI / 2), trim, 0, 0.36, 0.05);                           // mesin
  add(bike, new THREE.CylinderGeometry(0.035, 0.035, 0.85, 10), chrome, 0, 0.72, 0.65).rotation.x = -0.35;
  add(bike, new THREE.CylinderGeometry(0.025, 0.025, 0.7, 10).rotateZ(Math.PI / 2), chrome, 0, 1.14, 0.48);
  add(bike, ball(0.1), mat(0xe8e3c8, { emissive: 0x555040 }), 0, 1.02, 0.6);
  add(bike, new THREE.CylinderGeometry(0.05, 0.06, 0.6, 10).rotateX(Math.PI / 2), chrome, 0.2, 0.4, -0.55);
  wheels.forEach(mergeLocal);
  mergeLocal(bike);
  bike.userData = { wheels, steer: [], radius: 0.35 };
  return bike;
}

export function signBoard(text, w, h, bg) {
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
