// Senjata 3D (Quaternius, CC0) dan petugas NPC.
import * as THREE from 'three';
import { library } from './assets.js';
import { createCharacter, animateCharacter } from './people.js';

export const WEAPONS = {
  pistol: { name: 'Pistol', mag: 12, gap: 0.3, auto: false, damage: 34, reload: 1.4, length: 0.3, grip: [-0.75, -0.36], two: false },
  smg: { name: 'SMG', mag: 30, gap: 0.095, auto: true, damage: 17, reload: 1.6, length: 0.62, grip: [-0.17, -0.22], two: true },
  rifle: { name: 'Senapan serbu', mag: 30, gap: 0.13, auto: true, damage: 27, reload: 1.8, length: 0.92, grip: [-0.42, -0.22], two: true },
  shotgun: { name: 'Shotgun', mag: 6, gap: 0.95, auto: false, damage: 90, reload: 2, length: 1.02, grip: [-0.5, -0.2], two: true },
};

const guns = {};
function prepare(id) {
  if (guns[id]) return guns[id];
  const model = library.guns[id].scene;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const [gx, gy] = WEAPONS[id].grip;
  model.position.set(-mid.x - (gx * size.x) / 2, -mid.y - (gy * size.y) / 2, -mid.z);
  const holder = new THREE.Group();
  holder.add(model);
  holder.scale.setScalar(WEAPONS[id].length / size.x);
  guns[id] = holder;
  return holder;
}

// Senjata dengan laras ke depan (+z) dan atas ke +y.
export function makeGun(id) {
  const gun = prepare(id).clone();
  gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
  const wrap = new THREE.Group();
  wrap.add(gun);
  return wrap;
}

// Petugas NPC.
export function createOfficer(kind = 'polisi') {
  const c = createCharacter({ model: Math.random() < 0.8 ? 0 : 8 }, kind);
  const gun = makeGun('pistol');
  c.hold(gun);
  const officer = {
    ...c,
    speed: 0,
    play(name) {
      officer.clip = name === 'Idle_Shoot' ? 'Idle_Gun_Shoot' : name === 'Run_Shoot' ? 'Run_Shoot' : null;
      officer.speed = name === 'Run' || name === 'Run_Shoot' ? 5 : name === 'Walk' ? 1.8 : 0;
    },
    update(dt) {
      gun.visible = officer.clip !== null;
      officer.gun = gun;
      animateCharacter(officer, officer.speed, false, dt);
    },
  };
  return officer;
}
