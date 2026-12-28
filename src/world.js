import * as THREE from 'three';
import * as tex from './textures.js';
import { createWarung, createPosRonda } from './models.js';
import { mergeCity } from './merge.js';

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

export function buildCity(world) {
  const scene = new THREE.Group();
  world.add(scene);
  world.fog = new THREE.Fog(0xb9c1c0, 50, 185);
  const hemi = new THREE.HemisphereLight(0xcfdde8, 0x6a6052, 1.0);
  world.add(hemi);
  const glow = tex.lights();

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

  // Zebra cross, lampu jalan
  const zebra = [];
  for (const x of roads) {
    for (const z of roads) {
      for (let k = -3.5; k <= 3.5; k += 1.4) {
        zebra.push([x + k, 0.055, z - 6, 0.7, 0.02, 2], [x + k, 0.055, z + 6, 0.7, 0.02, 2],
          [x - 6, 0.055, z + k, 2, 0.02, 0.7], [x + 6, 0.055, z + k, 2, 0.02, 0.7]);
      }
    }
  }
  instances(scene, zebra, 0xc9c7ba);
  const poles = [], heads = [];
  for (const r of roads) {
    for (let t = -80; t <= 80; t += 32) {
      for (const [x, z, dx] of [[r + 5.1, t + 9, -1], [r - 5.1, t - 9, 1]]) {
        poles.push([x, 2.6, z, 0.16, 5.2, 0.16], [x + dx * 0.55, 5.15, z, 1.1, 0.1, 0.1]);
        heads.push([x + dx * 1.1, 5.08, z, 0.55, 0.16, 0.3]);
        colliders.push({ minX: x - 0.1, maxX: x + 0.1, minZ: z - 0.1, maxZ: z + 0.1 });
      }
    }
  }
  instances(scene, poles, 0x3f4547, true);
  const lampHeads = instances(scene, heads, 0xd9d3bd).material;
  lampHeads.emissive.set(0xffd89a);
  lampHeads.emissiveIntensity = 0;
  const pools = lampPools(scene, heads);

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
        const side = (width) => {
          const cols = Math.round(width / 2.4);
          const m = mat(0xffffff, tiled(wall, cols, floors));
          m.emissiveMap = tiled(glow, cols / 4, floors / 4);
          m.emissive.set(0xffffff);
          m.emissiveIntensity = 0;
          return m;
        };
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
function instances(scene, boxes, color, shadow = false) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(color), boxes.length);
  const m = new THREE.Matrix4();
  boxes.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z)));
  mesh.castShadow = shadow;
  scene.add(mesh);
  return mesh;
}

// Dorong lingkaran (pemain/mobil) keluar dari gedung. Mengembalikan true jika menabrak.
export function collide(pos, radius, wallsOnly = false) {
  let hit = false;
  for (const c of colliders) {
    if (wallsOnly && c.maxX - c.minX < 1) continue;   // tiang dan batang pohon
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
