import * as THREE from 'three';

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
function box(parent, w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

// Lengan/kaki dengan titik putar di pangkal, supaya bisa diayun.
function limb(parent, x, y, parts) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  for (const [w, h, d, color, py, pz = 0] of parts) box(pivot, w, h, d, color, 0, py, pz);
  parent.add(pivot);
  return pivot;
}

export function createCharacter(shirt = 0x4f6272) {
  const group = new THREE.Group();
  const skin = 0xb98a6c, pants = 0x333a44, shoe = 0x1f2022;
  box(group, 0.56, 0.68, 0.3, shirt, 0, 1.27, 0);                 // badan
  box(group, 0.34, 0.36, 0.32, skin, 0, 1.82, 0);                 // kepala
  box(group, 0.37, 0.13, 0.35, 0x241c18, 0, 2.02, -0.01);         // rambut
  const legs = [-0.15, 0.15].map((x) => limb(group, x, 0.93, [
    [0.24, 0.82, 0.26, pants, -0.41],
    [0.25, 0.13, 0.38, shoe, -0.86, 0.05],
  ]));
  const arms = [-0.37, 0.37].map((x) => limb(group, x, 1.56, [
    [0.17, 0.34, 0.2, shirt, -0.14],
    [0.14, 0.4, 0.16, skin, -0.5],
  ]));
  return { group, legs, arms, phase: 0 };
}

// speed: kecepatan gerak (unit/detik); air: sedang melompat
export function animateCharacter(c, speed, air, dt) {
  c.phase += speed * dt * 2.1;
  const swing = speed > 0.1 ? Math.sin(c.phase) * Math.min(0.95, speed * 0.14) : 0;
  const ease = 1 - Math.exp(-14 * dt);
  const set = (part, target) => { part.rotation.x += (target - part.rotation.x) * ease; };
  set(c.legs[0], air ? -0.6 : swing);
  set(c.legs[1], air ? 0.3 : -swing);
  set(c.arms[0], air ? -1.1 : -swing);
  set(c.arms[1], air ? -1.1 : swing);
}

export function createCar(color = 0x6b3f3f) {
  const group = new THREE.Group();
  box(group, 2, 0.6, 4.2, color, 0, 0.75, 0);
  box(group, 1.78, 0.62, 2.1, 0x2c363d, 0, 1.34, -0.25);   // kaca
  box(group, 1.82, 0.1, 1.8, color, 0, 1.7, -0.3);         // atap
  for (const x of [-0.65, 0.65]) {
    box(group, 0.4, 0.18, 0.05, 0xd8d3bb, x, 0.82, 2.11);
    box(group, 0.4, 0.18, 0.05, 0x8c2f2f, x, 0.82, -2.11);
  }
  const wheel = new THREE.CylinderGeometry(0.43, 0.43, 0.32, 14).rotateZ(Math.PI / 2);
  for (const x of [-1, 1]) {
    for (const z of [-1.35, 1.35]) {
      const w = new THREE.Mesh(wheel, mat(0x17181a));
      w.position.set(x, 0.43, z);
      group.add(w);
    }
  }
  return group;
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
