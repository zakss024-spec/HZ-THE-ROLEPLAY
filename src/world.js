import * as THREE from 'three';
import * as tex from './textures.js';
import { createWarung, createPosRonda } from './models.js';

export const LIMIT = 100;          // batas peta
export const colliders = [];       // kotak gedung: {minX,maxX,minZ,maxZ}
export const places = [];          // warung & pos ronda, untuk peta
// Blok yang satu gedungnya diganti: 'cx,cz,ox,oz'
const SPECIAL = {
  '-16,16,5,-5': 'warung', '16,-16,-5,5': 'warung', '-48,-16,5,5': 'warung', '48,48,-5,-5': 'warung',
  '-16,-16,5,5': 'pos', '48,-48,-5,5': 'pos',
};

// Acak berbasis seed supaya semua pemain melihat kota yang sama.
let seed = 1337;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const mat = (color, map = null) => new THREE.MeshStandardMaterial({ color, map, roughness: 0.92 });

// Salinan tekstur dengan jumlah pengulangan sendiri
function tiled(map, x, y) {
  const t = map.clone();
  t.repeat.set(x, y);
  return t;
}

function flat(scene, w, d, map, x, y, z, tile = 6) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(0xffffff, tiled(map, w / tile, d / tile)));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function buildCity(scene) {
  scene.background = new THREE.Color(0x9aa7ad);
  scene.fog = new THREE.Fog(0x9aa7ad, 45, 170);
  scene.add(new THREE.HemisphereLight(0xdbe4e8, 0x5b574f, 1.5));

  const asphalt = tex.asphalt(), pavement = tex.pavement(), grass = tex.grass(), roofMap = tex.roof();
  const walls = [['#a19a8c', 0], ['#96675a', 1], ['#8b969a', 0], ['#a88d72', 1], ['#8d9785', 0]].map(([c, style]) => tex.facade(c, style));
  flat(scene, 260, 260, grass, 0, 0, 0, 8);
  const roads = [-64, -32, 0, 32, 64];
  for (const r of roads) {
    flat(scene, 9, 210, asphalt, r, 0.02, 0);
    flat(scene, 210, 9, asphalt, 0, 0.03, r);
  }

  // Marka jalan
  const marks = [];
  for (const r of roads) {
    for (let t = -100; t <= 100; t += 6) {
      if (roads.some((c) => Math.abs(t - c) < 6)) continue;
      marks.push([r, t, 0.16, 2.4], [t, r, 2.4, 0.16]);
    }
  }
  instances(scene, marks.map(([x, z, w, d]) => [x, 0.05, z, w, 0.02, d]), 0xbcb9a4);

  const centers = [-80, -48, -16, 16, 48, 80];
  for (const cx of centers) {
    for (const cz of centers) {
      flat(scene, 23, 23, pavement, cx, 0.04, cz, 4); // trotoar
      if (cx === 16 && cz === 16) { park(scene, cx, cz, grass); continue; }
      for (const [ox, oz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
        const special = SPECIAL[`${cx},${cz},${ox},${oz}`];
        if (special) { stall(scene, special, cx + ox, cz + oz * 1.5, oz > 0 ? 1 : -1); continue; }
        const w = 6 + rand() * 2.5, d = 6 + rand() * 2.5;
        const floors = 2 + Math.floor(rand() * 4), h = floors * 2.8;
        const x = cx + ox, z = cz + oz;
        const wall = walls[Math.floor(rand() * walls.length)];
        const side = (width) => mat(0xffffff, tiled(wall, Math.round(width / 2.4), floors));
        const sx = side(d), sz = side(w), top = mat(0xffffff, tiled(roofMap, 2, 2));
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sx, sx, top, top, sz, sz]);
        b.position.set(x, h / 2, z);
        b.castShadow = b.receiveShadow = true;
        scene.add(b);
        const extra = (bw, bh, bd, color, px, py, pz) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat(color));
          m.position.set(px, py, pz);
          m.castShadow = true;
          scene.add(m);
        };
        extra(w + 0.4, 0.35, d + 0.4, 0x77736a, x, h + 0.17, z);                       // lis atap
        extra(1.6, 0.8, 1.6, 0x8d918f, x + w * 0.18, h + 0.7, z - d * 0.15);           // unit AC
        const front = oz < 0 ? -1 : 1;
        extra(1.5, 2.2, 0.12, 0x4a382b, x, 1.1, z + front * (d / 2 + 0.03));           // pintu
        extra(2.6, 0.14, 0.9, 0x6e4a42, x, 2.45, z + front * (d / 2 + 0.4));           // kanopi
        colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
      }
    }
  }
}

function stall(scene, type, x, z, face) {
  const model = type === 'warung' ? createWarung() : createPosRonda();
  model.position.set(x, 0.05, z);
  model.rotation.y = face > 0 ? 0 : Math.PI;
  scene.add(model);
  const w = type === 'warung' ? 1.9 : 1.45, d = 1.25;
  colliders.push({ minX: x - w, maxX: x + w, minZ: z - d, maxZ: z + d });
  places.push({ type, x, z });
}

function park(scene, cx, cz, grass) {
  flat(scene, 20, 20, grass, cx, 0.06, cz, 4);
  const barkMat = mat(0xffffff, tex.bark()), leafMat = mat(0xffffff, tiled(tex.leaves(), 3, 2));
  const crown = new THREE.SphereGeometry(1, 18, 14);
  for (const [ox, oz] of [[-6, -6], [6, -6], [-6, 6], [6, 6], [0, 0]]) {
    const x = cx + ox, z = cz + oz;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 2.4, 12), barkMat);
    trunk.position.set(x, 1.2, z);
    trunk.castShadow = true;
    scene.add(trunk);
    for (const [px, py, pz, r] of [[0, 3.3, 0, 1.35], [0.8, 2.8, 0.3, 0.9], [-0.75, 2.9, -0.35, 0.95], [0.1, 4.2, -0.2, 0.85]]) {
      const m = new THREE.Mesh(crown, leafMat);
      m.position.set(x + px, py, z + pz);
      m.scale.setScalar(r);
      m.castShadow = true;
      scene.add(m);
    }
    colliders.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 });
  }
  stall(scene, 'pos', cx, cz - 8, -1);
}

// Banyak kotak kecil digambar sekaligus supaya ringan di HP.
function instances(scene, boxes, color) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(color), boxes.length);
  const m = new THREE.Matrix4();
  boxes.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z)));
  scene.add(mesh);
}

// Dorong lingkaran (pemain/mobil) keluar dari gedung. Mengembalikan true jika menabrak.
export function collide(pos, radius) {
  let hit = false;
  for (const c of colliders) {
    const nx = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - nx, dz = pos.z - nz;
    const dist = Math.hypot(dx, dz);
    if (dist < radius && dist > 0.0001) {
      pos.x = nx + (dx / dist) * radius;
      pos.z = nz + (dz / dist) * radius;
      hit = true;
    }
  }
  pos.x = Math.max(-LIMIT, Math.min(LIMIT, pos.x));
  pos.z = Math.max(-LIMIT, Math.min(LIMIT, pos.z));
  return hit;
}
