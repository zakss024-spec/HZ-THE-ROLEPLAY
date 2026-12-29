// Model senjata (Quaternius, CC0) dan petugas SWAT beranimasi (Quaternius, CC0).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export const WEAPONS = {
  pistol: { name: 'Pistol', mag: 12, gap: 0.3, auto: false, damage: 34, reload: 1.4, length: 0.3, grip: [-0.75, -0.36], two: false },
  smg: { name: 'SMG', mag: 30, gap: 0.095, auto: true, damage: 17, reload: 1.6, length: 0.62, grip: [-0.17, -0.22], two: true },
  rifle: { name: 'Senapan serbu', mag: 30, gap: 0.13, auto: true, damage: 27, reload: 1.8, length: 0.92, grip: [-0.42, -0.22], two: true },
  shotgun: { name: 'Shotgun', mag: 6, gap: 0.95, auto: false, damage: 90, reload: 2, length: 1.02, grip: [-0.5, -0.2], two: true },
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const guns = {};
let swat = null;

export const ready = Promise.all([
  ...Object.keys(WEAPONS).map(async (id) => {
    const model = (await loader.loadAsync(`./assets/weapons/${id}.glb`)).scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const [gx, gy] = WEAPONS[id].grip;
    model.position.set(-mid.x - (gx * size.x) / 2, -mid.y - (gy * size.y) / 2, -mid.z);
    const holder = new THREE.Group();
    holder.add(model);
    holder.scale.setScalar(WEAPONS[id].length / size.x);
    // Laras model mengarah ke +x dan atasnya ke +y.
    holder.userData.tip = size.x * (1 - gx) / 2 * holder.scale.x;
    guns[id] = holder;
  }),
  loader.loadAsync('./assets/models/swat.glb').then((g) => { swat = g; }),
]).catch((error) => console.warn('Aset senjata gagal dimuat', error));

// Senjata siap pasang. 'hand': laras searah lengan. 'front': laras ke depan (+z).
export function makeGun(id, mode = 'hand') {
  if (!guns[id]) return null;
  const gun = guns[id].clone();
  const axes = mode === 'hand'
    ? [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)]
    : [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)];
  const wrap = new THREE.Group();
  gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...axes));
  wrap.add(gun);
  wrap.userData.tip = guns[id].userData.tip;
  return wrap;
}

const UNIFORMS = { polisi: [0x9a7d58, 0x4a3b28], tentara: [0x66743f, 0x2f3822] };
const materials = new Map();

// Petugas NPC. Mengembalikan null kalau model belum termuat.
export function createOfficer(kind = 'polisi') {
  if (!swat) return null;
  const group = new THREE.Group();
  const model = clone(swat.scene);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    o.frustumCulled = false;
    const [light, dark] = UNIFORMS[kind];
    const key = `${kind}-${o.material.name}`;
    if (!materials.has(key)) {
      const m = o.material.clone();
      if (m.name === 'Swat') m.color.setHex(light);
      if (m.name === 'Swat_Black') m.color.setHex(dark);
      materials.set(key, m);
    }
    o.material = materials.get(key);
  });
  group.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(swat.animations.map((a) => [a.name, mixer.clipAction(a)]));
  const wrist = model.getObjectByName('WristR');
  const gun = makeGun('pistol', 'front');
  if (gun) group.add(gun);
  let current = null;
  const officer = {
    group,
    play(name) {
      if (name === current || !actions[name]) return;
      const next = actions[name].reset().fadeIn(0.18).play();
      actions[current]?.fadeOut(0.18);
      current = next && name;
    },
    update(dt) {
      mixer.update(dt);
      if (!gun || !wrist) return;
      gun.visible = current === 'Idle_Shoot' || current === 'Run_Shoot';
      if (gun.visible) { group.updateMatrixWorld(true); group.worldToLocal(wrist.getWorldPosition(gun.position)); }
    },
  };
  officer.play('Idle');
  return officer;
}
