import * as THREE from 'three';
import { concat, paint, mergeLocal } from './merge.js';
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

// Seluruh karakter adalah satu mesh bertulang: ringan digambar, dan lutut serta siku melengkung halus.
const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

export const UNIFORMS = {
  polisi: { top: 0x9a7d58, pants: 0x4a3b28, cap: 0x3a2f22 },
  tentara: { top: 0x66743f, pants: 0x3c472a, cap: 0x2f3822 },
  medis: { top: 0xe4e6e1, pants: 0x2f4f66 },
};

export function createCharacter(look, outfit) {
  const pick = cleanLook(look);
  const outer = new THREE.Group();
  const bones = [], parts = [];
  const bone = (parent, x = 0, y = 0, z = 0) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    parent.add(b);
    bones.push(b);
    return b;
  };
  // Bagian keras menempel penuh pada satu tulang.
  const part = (owner, geometry, color, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry);
    m.position.set(x, y, z);
    owner.add(m);
    parts.push({ mesh: m, owner, color: new THREE.Color(color) });
    return m;
  };
  const tubes = [];
  // Satu tabung dari pangkal sampai ujung; bobot di sekitar sendi dibagi dua tulang.
  const limb = (upper, lower, radii, upperLen, lowerLen, colorAt) => tubes.push({ upper, lower, radii, upperLen, lowerLen, colorAt });

  const root = bone(outer);   // badan: bisa naik-turun dan condong
  const skin = 0xb98a6c, hair = PALETTE.hair[pick.hair], top = outfit?.top ?? PALETTE.shirt[pick.shirt], pants = outfit?.pants ?? PALETTE.pants[pick.pants];
  const shoe = 0x222326, dark = 0x1d1714;

  const shape = [[0, 0.99], [0.21, 1.0], [0.2, 1.1], [0.23, 1.28], [0.28, 1.43], [0.27, 1.52], [0.19, 1.59], [0.08, 1.63], [0, 1.63]];
  part(root, new THREE.LatheGeometry(shape.map(([x, y]) => new THREE.Vector2(x, y)), 18), top).scale.z = 0.66;
  part(root, new THREE.SphereGeometry(0.2, 14, 10), pants, 0, 0.98).scale.set(1.08, 0.72, 0.72);
  part(root, new THREE.TorusGeometry(0.2, 0.035, 6, 18).rotateX(Math.PI / 2), 0x2a211c, 0, 1.02).scale.set(1.04, 1, 0.68);
  part(root, new THREE.CylinderGeometry(0.085, 0.095, 0.14, 10), skin, 0, 1.66);

  const small = (r) => new THREE.SphereGeometry(r, 8, 6);
  const head = bone(root, 0, 1.87);
  part(head, new THREE.SphereGeometry(0.18, 18, 14), skin).scale.set(0.95, 1.12, 1);
  const cap = part(head, new THREE.SphereGeometry(0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.03, -0.012);
  cap.scale.set(1, 1.08, 1.05);
  cap.rotation.x = -0.35;
  for (const x of [-0.065, 0.065]) {
    part(head, small(0.022), dark, x, 0.02, 0.168);
    part(head, new THREE.BoxGeometry(0.07, 0.014, 0.02), hair, x, 0.072, 0.17);
    part(head, small(0.035), skin, x * 2.65, 0, 0);
  }
  part(head, small(0.03), skin, 0, -0.03, 0.18);
  part(head, new THREE.BoxGeometry(0.075, 0.013, 0.015), 0x7a4a42, 0, -0.095, 0.165);

  if (outfit?.cap !== undefined) {
    part(head, new THREE.CylinderGeometry(0.195, 0.2, 0.1, 16), outfit.cap, 0, 0.17, -0.01);
    part(head, new THREE.BoxGeometry(0.22, 0.025, 0.14), outfit.cap, 0, 0.13, 0.19);
  }
  if (outfit?.mask) part(head, new THREE.BoxGeometry(0.27, 0.1, 0.07), 0x17181a, 0, -0.07, 0.15);

  const legs = [], knees = [], feet = [], arms = [], elbows = [];
  const joint = () => new THREE.SphereGeometry(1, 12, 8);
  for (const x of [-0.12, 0.12]) {
    const hip = bone(root, x, 0.95);
    const knee = bone(hip, 0, -0.43);
    const foot = bone(knee, 0, -0.42);
    part(hip, joint().scale(0.115, 0.115, 0.115), pants);
    limb(hip, knee, [0.115, 0.085, 0.062], 0.43, 0.43, () => pants);
    part(foot, capsule(0.08, 0.16).rotateX(Math.PI / 2), shoe, 0, -0.035, 0.06).scale.y = 0.8;
    legs.push(hip); knees.push(knee); feet.push(foot);
  }
  for (const x of [-0.31, 0.31]) {
    const shoulder = bone(root, x, 1.47);
    shoulder.rotation.z = Math.sign(x) * 0.07;
    const elbow = bone(shoulder, 0, -0.3);
    part(shoulder, joint().scale(0.088, 0.088, 0.088), top);
    limb(shoulder, elbow, [0.085, 0.06, 0.04], 0.3, 0.28, (y) => (y > -0.27 ? top : skin));
    part(elbow, new THREE.SphereGeometry(0.055, 10, 8), skin, 0, -0.34).scale.set(0.75, 1.25, 1);
    arms.push(shoulder); elbows.push(elbow);
  }

  outer.updateMatrixWorld(true);
  const bind = (geometry, upper, lower, blend) => {
    const n = geometry.attributes.position.count, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = blend ? blend(geometry.attributes.position.getY(i)) : 0;
      index.set([bones.indexOf(upper), lower ? bones.indexOf(lower) : 0], i * 4);
      weight.set([1 - w, w], i * 4);
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    return geometry;
  };
  const baked = parts.map(({ mesh, owner, color }) => {
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    mesh.removeFromParent();
    return paint(bind(g, owner), color);
  });
  for (const { upper, lower, radii, upperLen, lowerLen, colorAt } of tubes) {
    const length = upperLen + lowerLen;
    const g = new THREE.CylinderGeometry(1, 1, length, 12, 20, true).translate(0, -length / 2, 0).toNonIndexed();
    const pos = g.attributes.position, colors = new Float32Array(pos.count * 3), color = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const r = y > -upperLen ? THREE.MathUtils.lerp(radii[0], radii[1], -y / upperLen) : THREE.MathUtils.lerp(radii[1], radii[2], (-y - upperLen) / lowerLen);
      pos.setX(i, pos.getX(i) * r);
      pos.setZ(i, pos.getZ(i) * r);
    }
    for (let i = 0; i < pos.count; i += 3) {     // satu warna per segitiga: batas lengan baju rapi
      color.set(colorAt((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3));
      for (let k = 0; k < 3; k++) color.toArray(colors, (i + k) * 3);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    bind(g, upper, lower, (y) => THREE.MathUtils.smoothstep(-y, upperLen - 0.09, upperLen + 0.09));
    g.applyMatrix4(upper.matrixWorld);
    baked.push(g);
  }
  const mesh = new THREE.SkinnedMesh(concat(baked), skinMaterial);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7);
  outer.add(mesh);
  outer.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  return { group: outer, body: root, head, legs, knees, feet, arms, elbows, phase: Math.random() * 6, time: Math.random() * 9, gait: 0, lean: 0, roll: 0, air: false, airW: 0, land: 0, emote: null, stepped: false, side: 0 };
}

// speed: kecepatan gerak (unit/detik); air: di udara; turn: kecepatan belok (rad/detik)
export function animateCharacter(c, speed, air, dt, turn = 0) {
  const { lerp, clamp, smoothstep } = THREE.MathUtils;
  const blend = (from, to, rate) => from + (to - from) * (1 - Math.exp(-rate * dt));
  c.time += dt;
  c.gait = blend(c.gait, speed, 8);
  c.airW = blend(c.airW, air ? 1 : 0, 14);
  const walk = smoothstep(c.gait, 0.05, 1.6);                  // 0 diam, 1 bergerak
  const run = smoothstep(c.gait, 3.4, 6.8);                    // 0 jalan, 1 lari
  // Fase mengikuti panjang langkah, jadi telapak tidak meluncur di tanah.
  const stepLength = lerp(0.45, 0.85, walk) + run * 0.85;
  c.phase += (c.gait > 0.05 ? (Math.PI * c.gait) / stepLength : 0) * dt;
  const s = Math.sin(c.phase), cos = Math.cos(c.phase);
  const side = s >= 0 ? 1 : -1;
  c.stepped = side !== c.side && walk > 0.3 && !air;           // dipakai untuk suara langkah
  c.side = side;
  if (c.air && !air) c.land = 1;                               // baru mendarat: tekuk lutut
  c.air = air;
  c.land = Math.max(0, c.land - dt * 3.6);
  const crouch = Math.sin(c.land * Math.PI) * 0.5;
  const still = 1 - walk;
  const breath = Math.sin(c.time * 1.8), shift = Math.sin(c.time * 0.55) * still;
  const emote = walk < 0.15 && !air ? c.emote : null;

  const pose = { hip: [0, 0], knee: [0, 0], foot: [0, 0], arm: [0, 0], armZ: [-0.09, 0.09], elbow: [0, 0], elbowZ: [0, 0] };
  const stride = (0.46 + run * 0.36) * walk;
  for (let i = 0; i < 2; i++) {
    const p = c.phase + i * Math.PI;
    const hip = Math.sin(p) * stride;
    const swing = Math.max(0, -Math.cos(p - 0.25));            // kaki sedang diayun ke depan
    const knee = (Math.pow(swing, 1.4) * (1.05 + run * 0.9) + Math.max(0, Math.cos(p)) * 0.14) * walk + 0.04 + still * Math.max(0, i ? shift : -shift) * 0.14;
    pose.hip[i] = lerp(hip - crouch - run * 0.12, i ? 0.15 : -0.8, c.airW);
    pose.knee[i] = lerp(knee + crouch * 2, i ? 0.6 : 1.2, c.airW);
    pose.foot[i] = lerp(-(pose.hip[i] + pose.knee[i]) * 0.85 + Math.max(0, Math.sin(p)) * 0.3 * walk, 0.25, c.airW);
    const arm = -Math.sin(p - 0.2) * (0.38 + run * 0.62) * walk + breath * 0.025 * still;
    pose.arm[i] = lerp(arm, -1.1, c.airW);
    pose.armZ[i] = (i ? 1 : -1) * lerp(0.09 + breath * 0.012 * still + run * 0.08, 0.6, c.airW);
    pose.elbow[i] = lerp(-0.18 - run * 1.25 - Math.max(0, -Math.sin(p - 0.5)) * (0.35 + run * 0.3) * walk, -0.6, c.airW);
  }

  let sway = (s * 0.028 + 0) * walk + shift * 0.028;
  let lift = Math.abs(cos) * (0.04 + run * 0.06) * walk - crouch * 0.22 + breath * 0.007 * still;
  let lean = 0, yaw = s * (0.09 + run * 0.06) * walk, tilt = -shift * 0.02;
  let headX = 0, headY = Math.sin(c.time * 0.37) * 0.35 * still * still - yaw * 0.8;

  if (emote === 'lambai') {
    pose.armZ[1] = 2.55; pose.arm[1] = -0.15;
    pose.elbowZ[1] = Math.sin(c.time * 9) * 0.45 + 0.2;
    headY = 0;
  } else if (emote === 'angkat') {
    pose.armZ = [-2.75, 2.75]; pose.elbow = [-0.25, -0.25]; headY = 0;
  } else if (emote === 'duduk') {
    pose.hip = [-1.5, -1.45]; pose.knee = [0.15, 0.55]; pose.foot = [0, 0];
    pose.arm = [0.45, 0.45]; pose.elbow = [-0.15, -0.15];
    lift = -0.8 + breath * 0.008; lean = -0.14; sway = 0;
  } else if (emote === 'joget') {
    const beat = c.time * 7.6, a = Math.sin(beat), half = Math.sin(beat / 2);
    pose.arm = [-1.25 + a * 0.5, -1.25 - a * 0.5]; pose.elbow = [-1.3 - a * 0.3, -1.3 + a * 0.3];
    pose.armZ = [-0.5 - half * 0.2, 0.5 - half * 0.2];
    pose.knee = [0.25 + Math.max(0, a) * 0.45, 0.25 + Math.max(0, -a) * 0.45]; pose.hip = [-pose.knee[0] * 0.5, -pose.knee[1] * 0.5];
    pose.foot = [-pose.knee[0] * 0.5, -pose.knee[1] * 0.5];
    lift = -0.06 - Math.abs(a) * 0.05; sway = half * 0.09; yaw = half * 0.3; tilt = -half * 0.08; headY = -half * 0.25; headX = a * 0.08;
  }

  c.lean = blend(c.lean, walk * 0.04 + run * 0.2 + lean, 7);
  c.roll = blend(c.roll, clamp(-turn * c.gait * 0.012, -0.2, 0.2), 6);
  const set = (part, axis, target, rate = 28) => { part.rotation[axis] = blend(part.rotation[axis], target, rate); };
  const soft = emote ? 10 : 28;
  for (let i = 0; i < 2; i++) {
    set(c.legs[i], 'x', pose.hip[i], soft);
    set(c.knees[i], 'x', pose.knee[i], soft);
    set(c.feet[i], 'x', pose.foot[i], soft);
    set(c.arms[i], 'x', pose.arm[i], soft);
    set(c.arms[i], 'z', pose.armZ[i], 10);
    set(c.elbows[i], 'x', pose.elbow[i], soft);
    set(c.elbows[i], 'z', pose.elbowZ[i], 20);
  }
  c.body.position.x = blend(c.body.position.x, sway, 12);
  c.body.position.y = blend(c.body.position.y, air ? 0 : lift, emote ? 8 : 30);
  c.body.rotation.set(c.lean + crouch * 0.25, blend(c.body.rotation.y, yaw, 14), c.roll + tilt);
  c.head.rotation.set(-c.lean * 0.7 + headX, blend(c.head.rotation.y, headY, 8), -tilt);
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
  mergeLocal(car);
  wheels.forEach(mergeLocal);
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

// Posisi duduk di motor
export function poseRiding(c) {
  c.emote = null;
  c.legs.forEach((l, i) => { l.rotation.x = -1.35; l.rotation.z = (i ? 1 : -1) * 0.12; });
  c.knees.forEach((k) => { k.rotation.x = 1.35; });
  c.arms.forEach((a) => { a.rotation.x = -0.95; });
  c.elbows.forEach((e) => { e.rotation.x = -0.35; });
}
export function resetPose(c) {
  [...c.legs, ...c.knees, ...c.feet, ...c.arms, ...c.elbows].forEach((p) => { p.rotation.x = 0; });
  c.arms.forEach((a, i) => { a.rotation.z = i ? 0.09 : -0.09; });
  c.elbows.forEach((e) => { e.rotation.z = 0; });
  c.body.position.set(0, 0, 0);
  c.body.rotation.set(0, 0, 0);
  c.head.rotation.set(0, 0, 0);
  c.gait = c.lean = c.roll = c.land = c.airW = 0;
  c.emote = null;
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
