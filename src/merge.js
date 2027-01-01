// Menggabungkan banyak mesh diam menjadi sedikit mesh supaya HP tidak kewalahan.
import * as THREE from 'three';

const SIZES = { position: 3, normal: 3, uv: 2, color: 3, skinIndex: 4, skinWeight: 4 };

export function concat(parts) {
  const out = new THREE.BufferGeometry();
  for (const [name, size] of Object.entries(SIZES)) {
    if (!parts[0].attributes[name]) continue;
    const Type = parts[0].attributes[name].array.constructor;
    const array = new Type(parts.reduce((n, p) => n + p.attributes[name].array.length, 0));
    let at = 0;
    for (const p of parts) { array.set(p.attributes[name].array, at); at += p.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  return out;
}

export function paint(geometry, color) {
  const n = geometry.attributes.position.count, array = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(array, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
  return geometry;
}

// Gabungkan anak langsung sebuah grup yang memakai material sama (bodi dan roda kendaraan).
export function mergeLocal(group) {
  const byMaterial = new Map();
  for (const m of [...group.children]) {
    if (!m.isMesh) continue;
    m.updateMatrix();
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    if (!byMaterial.has(m.material)) byMaterial.set(m.material, []);
    byMaterial.get(m.material).push(g);
    group.remove(m);
  }
  for (const [material, parts] of byMaterial) {
    const mesh = new THREE.Mesh(concat(parts), material);
    mesh.castShadow = true;
    group.add(mesh);
  }
}

// UV sudah dihitung ke titik sudut, jadi teksturnya tidak digeser lagi.
function plain(texture) {
  const t = texture.clone();
  t.repeat.set(1, 1);
  t.offset.set(0, 0);
  t.rotation = 0;
  return t;
}

// Gabungkan seluruh kota per petak 64 m. Warna pindah ke titik sudut, pengulangan tekstur ke UV.
export function mergeCity(root) {
  root.updateMatrixWorld(true);
  const groups = new Map(), old = [], windows = [];
  root.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh) return;
    old.push(m);
    const list = Array.isArray(m.material) ? m.material : [m.material];
    const whole = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const ranges = Array.isArray(m.material) ? whole.groups : [{ start: 0, count: whole.attributes.position.count, materialIndex: 0 }];
    const at = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
    for (const { start, count, materialIndex } of ranges) {
      const material = list[materialIndex];
      const g = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
        const a = whole.attributes[name], array = new Float32Array(count * size);
        for (let v = 0; v < count; v++) for (let k = 0; k < size; k++) array[v * size + k] = a.getComponent(start + v, k);
        g.setAttribute(name, new THREE.BufferAttribute(array, size));
      }
      g.applyMatrix4(m.matrixWorld);
      if (material.map) { material.map.updateMatrix(); g.attributes.uv.applyMatrix3(material.map.matrix); }
      paint(g, material.color);
      const key = [Math.round(at.x / 64), Math.round(at.z / 64), material.map?.source.uuid, Boolean(material.emissiveMap),
        material.transparent, material.opacity, material.roughness, material.metalness, material.emissive.getHex(), m.castShadow, m.receiveShadow].join('|');
      if (!groups.has(key)) groups.set(key, { material, cast: m.castShadow, receive: m.receiveShadow, parts: [] });
      groups.get(key).parts.push(g);
    }
  });
  for (const m of old) m.removeFromParent();

  const shared = new Map();
  for (const { material, cast, receive, parts } of groups.values()) {
    const key = [material.map?.source.uuid, Boolean(material.emissiveMap), material.transparent, material.opacity, material.roughness, material.metalness, material.emissive.getHex()].join('|');
    if (!shared.has(key)) {
      const next = material.clone();
      next.color.set(0xffffff);
      next.vertexColors = true;
      if (next.map) next.map = plain(next.map);
      if (next.emissiveMap) {
        next.emissiveMap = plain(next.emissiveMap);
        windows.push(next);
      }
      shared.set(key, next);
    }
    const mesh = new THREE.Mesh(concat(parts), shared.get(key));
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
  return windows;
}
