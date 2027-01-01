import * as THREE from 'three';
import * as tex from './textures.js';
import { createWarung, createPosRonda, createCar, signBoard } from './models.js';
import { fromKit } from './assets.js';
import { mergeCity } from './merge.js';

export const LIMIT = 200;          // batas peta
export const ROADS = [-160, -128, -96, -64, -32, 0, 32, 64, 96, 128, 160];
const BLOCKS = [-144, -112, -80, -48, -16, 16, 48, 80, 112, 144];
export const colliders = [];       // kotak gedung: {minX,maxX,minZ,maxZ}
export const places = [];          // tempat penting, untuk peta
// Blok yang satu gedungnya diganti: 'cx,cz,ox,oz'
const STALLS = {
  '-16,16,5,-5': 'warung', '16,-16,-5,5': 'warung', '-48,-16,5,5': 'warung', '48,48,-5,-5': 'warung',
  '-16,-16,5,5': 'pos', '48,-48,-5,5': 'pos', '-80,80,5,5': 'warung', '80,-80,-5,5': 'warung',
  '-112,-16,5,5': 'warung', '112,48,-5,-5': 'warung', '-48,112,5,-5': 'warung', '48,-112,-5,5': 'warung',
  '-112,112,5,5': 'pos', '112,-112,-5,5': 'pos',
};
// Blok yang seluruhnya satu tempat.
const LANDMARKS = {
  '16,16': 'taman', '-16,-48': 'polisi', '48,-16': 'rs', '-48,48': 'pasar', '80,80': 'markas', '-16,48': 'masjid',
};

// Acak berbasis seed supaya semua pemain melihat kota yang sama.
let seed = 1337;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (list) => list[Math.floor(rand() * list.length)];

const materials = new Map();
const mat = (color, map = null) => {
  if (map) return new THREE.MeshStandardMaterial({ color, map, roughness: 0.92 });
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  return materials.get(color);
};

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

const wall = (minX, maxX, minZ, maxZ) => colliders.push({ minX, maxX, minZ, maxZ });

function box(scene, w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
}

// Jendela gedung Kenney memakai petak biru muda di peta warnanya: petak itu dibuat menyala malam hari.
function windowGlow(source) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#ffd08a';
  g.fillRect(40, 16, 8, 16);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = source.flipY;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

// Model dari paket, diletakkan menapak tanah dengan skala tertentu.
const sizes = new Map();
function model(scene, kit, name, x, z, { scale, fit, turn = 0 }) {
  const object = fromKit(kit, name);
  const key = `${kit}/${name}`;
  if (!sizes.has(key)) sizes.set(key, new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()));
  const size = sizes.get(key);
  const k = fit ? fit / Math.max(size.x, size.z) : scale;
  object.scale.setScalar(k);
  object.position.set(x, 0.05, z);
  object.rotation.y = turn;
  object.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  scene.add(object);
  const side = Math.round(turn / (Math.PI / 2)) % 2 !== 0;
  return { w: (side ? size.z : size.x) * k, d: (side ? size.x : size.z) * k, h: size.y * k };
}

function building(scene, kit, name, x, z, options) {
  const { w, d } = model(scene, kit, name, x, z, options);
  wall(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
}

function tree(scene, x, z, kind = rand() < 0.55 ? 'oak' : 'palm', scale = 0.75 + rand() * 0.3) {
  if (kind === 'palm') palm(scene, x, z, scale, rand() * 6);
  else model(scene, 'benda', kind, x, z, { scale, turn: rand() * 6 });
  wall(x - 0.3, x + 0.3, z - 0.3, z + 0.3);
}

// Pohon kelapa: batang agak melengkung, pelepah menjuntai, beberapa buah.
const FROND = new THREE.ConeGeometry(0.5, 3.4, 4).scale(1, 1, 0.12).translate(0, 1.7, 0).rotateX(Math.PI / 2);
const TRUNK = new THREE.CylinderGeometry(0.16, 0.22, 1.5, 8);
const NUT = new THREE.SphereGeometry(0.2, 8, 6);

function palm(scene, x, z, scale, turn) {
  const group = new THREE.Group();
  const add = (geometry, color, px, py, pz) => {
    const m = new THREE.Mesh(geometry, mat(color));
    m.position.set(px, py, pz);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  for (let i = 0; i < 5; i++) add(TRUNK, i % 2 ? 0x80654a : 0x75593f, i * i * 0.05, 0.75 + i * 1.4, 0).rotation.z = -i * 0.07;
  for (let i = 0; i < 8; i++) {
    const leaf = add(FROND, i % 2 ? 0x4f7a3f : 0x5f8a45, 1, 7, 0);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.set(i % 2 ? 0.1 : 0.45, (i / 8) * Math.PI * 2, 0);
  }
  for (const [px, pz] of [[0.75, 0.15], [1.2, -0.15], [1, 0.25]]) add(NUT, 0x8a7a34, px, 6.75, pz);
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  group.rotation.y = turn;
  scene.add(group);
}

// Lapak pasar: meja, dagangan, empat tiang, atap belang.
function lapak(scene, x, z, face) {
  box(scene, 2.6, 0.9, 1.3, 0x7a5a3c, x, 0.45, z);
  const goods = [0xa8483c, 0xc29a45, 0x5d7c58, 0xd07a3a];
  for (let i = 0; i < 12; i++) box(scene, 0.32, 0.22, 0.32, goods[i % 4], x - 1 + (i % 6) * 0.4, 1.01, z + (i < 6 ? -0.28 : 0.28));
  for (const px of [-1.35, 1.35]) for (const pz of [-0.8, 0.8]) box(scene, 0.09, 2.3, 0.09, 0x4e3a29, x + px, 1.15, z + pz);
  for (let i = 0; i < 6; i++) box(scene, 0.5, 0.09, 2.1, i % 2 ? 0xe4ddca : 0x9b4138, x - 1.25 + i * 0.5, 2.34, z + face * 0.15);
}

function sign(scene, text, width, x, y, z, turn = 0, color = '#1c5743') {
  const board = signBoard(text, width, width / 4, color);
  board.position.set(x, y, z);
  board.rotation.y = turn;
  scene.add(board);
}

function flag(scene, x, z) {
  box(scene, 0.12, 7, 0.12, 0xd9d9d9, x, 3.5, z);
  box(scene, 1.5, 0.5, 0.05, 0xc23a34, x + 0.8, 6.7, z);       // merah
  box(scene, 1.5, 0.5, 0.05, 0xf2efe8, x + 0.8, 6.2, z);       // putih
  wall(x - 0.1, x + 0.1, z - 0.1, z + 0.1);
}

// Gedung dinas: badan, atap, pintu, dan deretan jendela di sisi depan (+z).
function hall(scene, x, z, w, h, d, color, roof) {
  box(scene, w, h, d, color, x, h / 2, z);
  box(scene, w + 0.8, 0.45, d + 0.8, roof, x, h + 0.22, z);
  box(scene, 2.4, 2.8, 0.15, 0x3c3128, x, 1.4, z + d / 2 + 0.04);
  box(scene, 4.2, 0.2, 1.4, roof, x, 3.1, z + d / 2 + 0.6);
  for (let floor = 0; floor * 3 + 2.4 < h; floor++) {
    for (let k = -w / 2 + 1.4; k <= w / 2 - 1.4; k += 2.2) {
      if (floor === 0 && Math.abs(k) < 2.4) continue;
      box(scene, 1.2, 1.3, 0.1, 0x4a6478, x + k, 1.9 + floor * 3, z + d / 2 + 0.03);
    }
  }
  wall(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
}

function parked(scene, name, x, z, turn) {
  const car = createCar(name);
  car.position.set(x, 0.05, z);
  car.rotation.y = turn;
  scene.add(car);
  const along = Math.round(turn / (Math.PI / 2)) % 2 !== 0;
  wall(x - (along ? 2 : 1.15), x + (along ? 2 : 1.15), z - (along ? 1.15 : 2), z + (along ? 1.15 : 2));
}

const BUILD = {
  polisi(scene, x, z) {
    hall(scene, x, z - 4, 18, 7, 9, 0xcdbb95, 0x6a5134);
    sign(scene, 'KANTOR POLISI', 8, x, 5.6, z + 0.6, 0, '#4a3a26');
    parked(scene, 'police', x - 6, z + 6, Math.PI);
    parked(scene, 'police', x + 6, z + 6, Math.PI);
    flag(scene, x - 2.5, z + 8);
  },
  rs(scene, x, z) {
    hall(scene, x, z - 4, 19, 10, 10, 0xe9ebe6, 0x8c9a9c);
    sign(scene, 'RUMAH SAKIT', 8, x, 8.6, z + 1.1, 0, '#2f4f66');
    box(scene, 0.6, 1.8, 0.1, 0xc23a34, x + 6.4, 8.6, z + 1.1);
    box(scene, 1.8, 0.6, 0.1, 0xc23a34, x + 6.4, 8.6, z + 1.12);
    parked(scene, 'ambulance', x - 6, z + 6, Math.PI / 2);
  },
  markas(scene, x, z) {
    hall(scene, x - 5.5, z - 5, 9, 4, 7, 0x7d8462, 0x47522f);
    hall(scene, x + 5.5, z - 5, 9, 4, 7, 0x7d8462, 0x47522f);
    for (const [w, d, px, pz] of [[22, 0.5, 0, -10.6], [0.5, 21, -10.8, 0], [0.5, 21, 10.8, 0], [8, 0.5, -7, 10.6], [8, 0.5, 7, 10.6]]) {
      box(scene, w, 1.6, d, 0x6b6f57, x + px, 0.8, z + pz);
      wall(x + px - w / 2, x + px + w / 2, z + pz - d / 2, z + pz + d / 2);
    }
    for (const px of [-3, 3]) box(scene, 0.8, 3.2, 0.8, 0x47522f, x + px, 1.6, z + 10.6);
    box(scene, 6.8, 0.9, 0.3, 0x47522f, x, 3.6, z + 10.6);
    sign(scene, 'MARKAS TNI', 3.6, x, 3.6, z + 10.77, 0, '#39452a');
    parked(scene, 'truck', x - 6, z + 4, Math.PI / 2);
    flag(scene, x + 4, z + 3);
  },
  masjid(scene, x, z) {
    hall(scene, x, z - 3, 13, 6, 11, 0xeae6da, 0x2f6b52);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3d8c6b));
    dome.position.set(x, 6.4, z - 3);
    dome.castShadow = true;
    scene.add(dome);
    box(scene, 0.15, 1.4, 0.15, 0xd8b04a, x, 11.2, z - 3);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 13, 14), mat(0xeae6da));
    tower.position.set(x + 8.5, 6.5, z - 6);
    tower.castShadow = true;
    scene.add(tower);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.2, 14), mat(0x3d8c6b));
    cap.position.set(x + 8.5, 14, z - 6);
    scene.add(cap);
    wall(x + 7.6, x + 9.4, z - 7, z - 5);
    sign(scene, 'MASJID RAYA', 5, x, 4.4, z + 2.62);
    tree(scene, x - 8.5, z + 7, 'palm');
    tree(scene, x + 8.5, z + 7, 'palm');
  },
  pasar(scene, x, z) {
    for (const px of [-7, -1, 5]) {
      for (const pz of [-6.5, 1]) {
        lapak(scene, x + px, z + pz, pz < 0 ? 1 : -1);
        wall(x + px - 1.5, x + px + 1.5, z + pz - 1.4, z + pz + 1.4);
      }
    }
    parked(scene, 'delivery', x + 8, z + 7, Math.PI / 2);
    for (const px of [-3.6, 3.6]) box(scene, 0.25, 4, 0.25, 0x5c4630, x + px, 2, z + 9.8);
    sign(scene, 'PASAR RAKYAT', 7.4, x, 4.4, z + 9.8, 0, '#7c3b33');
  },
  taman(scene, x, z, grass) {
    flat(scene, 20, 20, grass, x, 0.06, z, 4);
    for (const [ox, oz] of [[-6, -6], [6, -6], [-6, 6], [6, 6], [0, 0]]) tree(scene, x + ox, z + oz, 'oak', 0.7);
    stall(scene, 'pos', x, z - 8, -1);
  },
};
const PLACE_NAMES = { polisi: 'Polisi', rs: 'Rumah sakit', markas: 'Markas TNI', masjid: 'Masjid', pasar: 'Pasar', taman: 'Alun-alun' };

function shops(scene, cx, cz, towers) {
  for (const [ox, oz] of [[-5.2, -5.2], [5.2, -5.2], [-5.2, 5.2], [5.2, 5.2]]) {
    const kind = STALLS[`${cx},${cz},${Math.sign(ox) * 5},${Math.sign(oz) * 5}`];
    if (kind) { stall(scene, kind, cx + Math.sign(ox) * 5, cz + Math.sign(oz) * 7.5, Math.sign(oz)); continue; }
    const tall = towers && rand() < 0.5;
    const name = tall ? `tinggi-${pick(['a', 'b', 'c', 'd', 'e'])}` : `toko-${pick(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])}`;
    building(scene, 'gedung', name, cx + ox, cz + oz, { fit: 8.6 + rand(), turn: oz < 0 ? Math.PI : 0 });
  }
}

function houses(scene, cx, cz) {
  for (const [ox, oz] of [[-5.2, -5.2], [5.2, -5.2], [-5.2, 5.2], [5.2, 5.2]]) {
    const kind = STALLS[`${cx},${cz},${Math.sign(ox) * 5},${Math.sign(oz) * 5}`];
    if (kind) { stall(scene, kind, cx + Math.sign(ox) * 5, cz + Math.sign(oz) * 7.5, Math.sign(oz)); continue; }
    const name = `rumah-${pick(['a', 'c', 'd', 'e', 'f', 'g', 'i', 'k', 'l', 'm', 'o', 'p', 'r', 's', 't'])}`;
    building(scene, 'rumah', name, cx + ox, cz + oz * 0.9, { fit: 8 + rand(), turn: oz < 0 ? Math.PI : 0 });
  }
  if (rand() < 0.8) tree(scene, cx + (rand() - 0.5) * 2, cz + (rand() - 0.5) * 3);
}

// Sawah: petak air dengan baris padi dan beberapa pohon kelapa.
function paddy(scene, cx, cz, rows) {
  box(scene, 23, 0.04, 23, 0x5b6648, cx, 0.05, cz);
  for (let x = -10; x <= 10; x += 1.1) {
    if (Math.abs(x) < 0.8) continue;
    for (let z = -10; z <= 10; z += 0.9) rows.push([cx + x, 0.22, cz + z, 0.25, 0.34, 0.25]);
  }
  for (const [ox, oz] of [[-10.5, -10.5], [10.5, 6], [0, 10.5]]) tree(scene, cx + ox, cz + oz, 'palm');
}

export function buildCity(world) {
  const scene = new THREE.Group();
  world.add(scene);
  world.fog = new THREE.Fog(0xb9c1c0, 60, 195);
  const hemi = new THREE.HemisphereLight(0xcfdde8, 0x6a6052, 1.0);
  world.add(hemi);
  for (const kit of ['gedung', 'rumah']) {
    fromKit(kit, kit === 'gedung' ? 'toko-a' : 'rumah-a').traverse((o) => {
      if (!o.isMesh || o.material.emissiveMap) return;
      o.material.emissiveMap = windowGlow(o.material.map);
      o.material.emissive.set(0xffffff);
      o.material.emissiveIntensity = 0;
    });
  }

  const asphalt = tex.asphalt(), pavement = tex.pavement(), grass = tex.grass();
  for (let x = -180; x <= 180; x += 120) for (let z = -180; z <= 180; z += 120) flat(scene, 120, 120, grass, x, 0, z, 8);
  for (const r of ROADS) {
    for (let t = -132; t <= 132; t += 66) {
      flat(scene, 9, 66, asphalt, r, 0.02, t);
      flat(scene, 66, 9, asphalt, t, 0.03, r);
    }
  }

  // Marka jalan
  const marks = [];
  for (const r of ROADS) {
    for (let t = -162; t <= 162; t += 6) {
      if (ROADS.some((c) => Math.abs(t - c) < 6)) continue;
      marks.push([r, t, 0.16, 2.4], [t, r, 2.4, 0.16]);
    }
  }
  instances(scene, marks.map(([x, z, w, d]) => [x, 0.05, z, w, 0.02, d]), 0xbcb9a4);

  // Zebra cross, lampu jalan
  const zebra = [];
  for (const x of ROADS) {
    for (const z of ROADS) {
      for (let k = -3.5; k <= 3.5; k += 1.4) {
        zebra.push([x + k, 0.055, z - 6, 0.7, 0.02, 2], [x + k, 0.055, z + 6, 0.7, 0.02, 2],
          [x - 6, 0.055, z + k, 2, 0.02, 0.7], [x + 6, 0.055, z + k, 2, 0.02, 0.7]);
      }
    }
  }
  instances(scene, zebra, 0xc9c7ba);
  const poles = [], heads = [];
  for (const r of ROADS) {
    for (let t = -144; t <= 144; t += 32) {
      for (const [x, z, dx] of [[r + 5.1, t + 9, -1], [r - 5.1, t - 9, 1]]) {
        poles.push([x, 2.6, z, 0.16, 5.2, 0.16], [x + dx * 0.55, 5.15, z, 1.1, 0.1, 0.1]);
        heads.push([x + dx * 1.1, 5.08, z, 0.55, 0.16, 0.3]);
        wall(x - 0.1, x + 0.1, z - 0.1, z + 0.1);
      }
    }
  }
  instances(scene, poles, 0x3f4547);
  const lampHeads = instances(scene, heads, 0xd9d3bd).material;
  lampHeads.emissive.set(0xffd89a);
  lampHeads.emissiveIntensity = 0;
  const pools = lampPools(scene, heads);

  const rows = [];
  for (const cx of BLOCKS) {
    for (const cz of BLOCKS) {
      const mark = LANDMARKS[`${cx},${cz}`];
      const far = Math.max(Math.abs(cx), Math.abs(cz));
      if (!mark && far === 144 && (Math.abs(cx) === Math.abs(cz) || rand() < 0.45)) { paddy(scene, cx, cz, rows); continue; }
      flat(scene, 23, 23, pavement, cx, 0.04, cz, 4); // trotoar
      if (mark) {
        BUILD[mark](scene, cx, cz, grass);
        places.push({ type: mark, name: PLACE_NAMES[mark], x: cx, z: cz });
      } else if (far <= 48) shops(scene, cx, cz, false);
      else if (far <= 80 && rand() < 0.65) shops(scene, cx, cz, true);
      else houses(scene, cx, cz);
    }
  }
  // Jalur hijau di tepi peta
  for (let t = -190; t <= 190; t += 13) {
    for (const [x, z] of [[t, -178], [t, 178], [-178, t], [178, t]]) tree(scene, x + (rand() - 0.5) * 12, z + (rand() - 0.5) * 12);
  }
  instances(scene, rows, 0x8fa348);
  return { hemi, windows: mergeCity(scene), lampHeads, pools };
}

// Genangan cahaya di bawah lampu jalan: jauh lebih ringan daripada lampu sungguhan.
function lampPools(scene, heads) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const light = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, 'rgba(255,212,140,1)');
  light.addColorStop(1, 'rgba(255,212,140,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, 64, 64);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), material, heads.length);
  const m = new THREE.Matrix4();
  heads.forEach(([x, , z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, 0.08, z)));
  scene.add(mesh);
  return material;
}

function stall(scene, type, x, z, face) {
  const shop = type === 'warung' ? createWarung() : createPosRonda();
  shop.position.set(x, 0.05, z);
  shop.rotation.y = face > 0 ? 0 : Math.PI;
  scene.add(shop);
  const w = type === 'warung' ? 1.9 : 1.45, d = 1.25;
  wall(x - w, x + w, z - d, z + d);
  places.push({ type, x, z });
}

// Banyak kotak kecil digambar sekaligus supaya ringan di HP.
function instances(scene, boxes, color) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(color).clone(), boxes.length);
  const m = new THREE.Matrix4();
  boxes.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z)));
  scene.add(mesh);
  return mesh;
}

// Kotak tabrakan dikelompokkan per petak supaya pengecekan tetap cepat di peta luas.
const CELL = 16;
let grid = null, built = 0;
function near(pos, radius) {
  if (built !== colliders.length) {
    grid = new Map();
    built = colliders.length;
    for (const c of colliders) {
      for (let i = Math.floor(c.minX / CELL); i <= Math.floor(c.maxX / CELL); i++) {
        for (let k = Math.floor(c.minZ / CELL); k <= Math.floor(c.maxZ / CELL); k++) {
          const key = i * 1000 + k;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(c);
        }
      }
    }
  }
  const found = [];
  for (let i = Math.floor((pos.x - radius) / CELL); i <= Math.floor((pos.x + radius) / CELL); i++) {
    for (let k = Math.floor((pos.z - radius) / CELL); k <= Math.floor((pos.z + radius) / CELL); k++) {
      for (const c of grid?.get(i * 1000 + k) || []) found.push(c);
    }
  }
  return found;
}

// Dorong lingkaran (pemain/mobil) keluar dari gedung. Mengembalikan true jika menabrak.
export function collide(pos, radius, wallsOnly = false) {
  let hit = false;
  for (const c of near(pos, radius)) {
    if (wallsOnly && c.maxX - c.minX < 1) continue;   // tiang dan batang pohon
    const nx = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - nx, dz = pos.z - nz;
    const dist = Math.hypot(dx, dz);
    if (wallsOnly && dist <= 0.0001) hit = true;      // titik kamera di dalam gedung
    else if (dist < radius && dist > 0.0001) {
      pos.x = nx + (dx / dist) * radius;
      pos.z = nz + (dz / dist) * radius;
      hit = true;
    }
  }
  pos.x = Math.max(-LIMIT, Math.min(LIMIT, pos.x));
  pos.z = Math.max(-LIMIT, Math.min(LIMIT, pos.z));
  return hit;
}

// Langit bergradasi, awan, dan pantulan untuk cat kendaraan.
export function buildSky(scene, renderer) {
  const paint = (w, h, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    draw(canvas.getContext('2d'));
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const gradient = paint(8, 256, (g) => {
    const l = g.createLinearGradient(0, 0, 0, 256);
    l.addColorStop(0, '#6f90ad');
    l.addColorStop(0.34, '#a3b8c4');
    l.addColorStop(0.5, '#d8d3c4');
    l.addColorStop(1, '#8b877d');
    g.fillStyle = l;
    g.fillRect(0, 0, 8, 256);
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(200, 24, 16),
    new THREE.MeshBasicMaterial({ map: gradient, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }),
  );
  dome.renderOrder = -1;

  const puff = paint(256, 128, (g) => {
    for (let i = 0; i < 28; i++) {
      const x = 50 + Math.random() * 156, y = 48 + Math.random() * 36, r = 14 + Math.random() * 26;
      const soft = g.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, 'rgba(244,241,232,.34)');
      soft.addColorStop(1, 'rgba(244,241,232,0)');
      g.fillStyle = soft;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const clouds = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, fog: false, depthWrite: false }));
    const a = (i / 14) * Math.PI * 2, r = 150 + (i % 3) * 14;
    cloud.position.set(Math.cos(a) * r, 32 + (i % 4) * 13, Math.sin(a) * r);
    cloud.scale.set(70 + (i % 5) * 9, 26, 1);
    clouds.add(cloud);
  }
  scene.add(dome, clouds);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  env.add(dome.clone());
  scene.environment = pmrem.fromScene(env, 0.02, 0.1, 400).texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();

  return {
    tint(color) {
      dome.material.color.copy(color);
      for (const c of clouds.children) c.material.color.copy(color);
    },
    update(camera, dt) {
      dome.position.copy(camera.position);
      clouds.position.set(camera.position.x, 0, camera.position.z);
      clouds.rotation.y += dt * 0.004;
    },
  };
}
