import * as THREE from 'three';

export const LIMIT = 100;          // batas peta
export const colliders = [];       // kotak gedung: {minX,maxX,minZ,maxZ}

// Acak berbasis seed supaya semua pemain melihat kota yang sama.
let seed = 1337;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.92 });

function flat(scene, w, d, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function buildCity(scene) {
  scene.background = new THREE.Color(0x9aa7ad);
  scene.fog = new THREE.Fog(0x9aa7ad, 45, 170);
  scene.add(new THREE.HemisphereLight(0xdbe4e8, 0x5b574f, 1.5));

  flat(scene, 260, 260, 0x6d705f, 0, 0, 0);
  const roads = [-64, -32, 0, 32, 64];
  for (const r of roads) {
    flat(scene, 9, 210, 0x3d4042, r, 0.02, 0);
    flat(scene, 210, 9, 0x3d4042, 0, 0.03, r);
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

  const palette = [0x8a8780, 0x9b9184, 0x767d80, 0x8f7f76, 0x7f877c];
  const windows = [];
  const centers = [-80, -48, -16, 16, 48, 80];
  for (const cx of centers) {
    for (const cz of centers) {
      flat(scene, 23, 23, 0x85857f, cx, 0.04, cz); // trotoar
      if (cx === 16 && cz === 16) { park(scene, cx, cz); continue; }
      for (const [ox, oz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
        const w = 6 + rand() * 2.5, d = 6 + rand() * 2.5, h = 4 + rand() * 12;
        const x = cx + ox, z = cz + oz;
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(palette[Math.floor(rand() * palette.length)]));
        b.position.set(x, h / 2, z);
        b.castShadow = b.receiveShadow = true;
        scene.add(b);
        colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
        for (let y = 2; y < h - 0.8; y += 2.6) {
          for (let k = -w / 2 + 1.1; k < w / 2 - 0.6; k += 1.7) {
            windows.push([x + k, y, z + d / 2, 0.8, 1.1, 0.05], [x + k, y, z - d / 2, 0.8, 1.1, 0.05]);
          }
          for (let k = -d / 2 + 1.1; k < d / 2 - 0.6; k += 1.7) {
            windows.push([x + w / 2, y, z + k, 0.05, 1.1, 0.8], [x - w / 2, y, z + k, 0.05, 1.1, 0.8]);
          }
        }
      }
    }
  }
  instances(scene, windows, 0x46545c);
}

function park(scene, cx, cz) {
  flat(scene, 20, 20, 0x5f7052, cx, 0.06, cz);
  for (const [ox, oz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2, 8), mat(0x5c4a3a));
    trunk.position.set(cx + ox, 1, cz + oz);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), mat(0x4f6347));
    crown.position.set(cx + ox, 2.9, cz + oz);
    trunk.castShadow = crown.castShadow = true;
    scene.add(trunk, crown);
    colliders.push({ minX: cx + ox - 0.3, maxX: cx + ox + 0.3, minZ: cz + oz - 0.3, maxZ: cz + oz + 0.3 });
  }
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
