// Karakter bertulang (Quaternius, CC0): animasi asli untuk jalan dan lari, pose tambahan diatur lewat kode.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { library, CIVILIANS } from './assets.js';

export const PALETTE = {
  shirt: [0x6d88a3, 0xa8825f, 0x8f4a4a, 0x5f7a5a, 0xd8d4cb, 0x34363b, 0x7a5a8c, 0xc2a03c],
  pants: [0x3a4452, 0x2b2c2f, 0x6b5d48, 0x56626b, 0x4a3b33, 0x2f4a66],
  hair: [0x241c18, 0x4a3020, 0x7a5a34, 0x9a9a96, 0x111214, 0x9c3b2b],
};
export const MODEL_NAMES = ['Santai', 'Hoodie', 'Jas', 'Pekerja', 'Petani', 'Petualang', 'Punk', 'Pantai',
  'Santai', 'Formal', 'Jas', 'Pekerja', 'Petualang', 'Punk'];

// Nomor -1 berarti warna asli model.
export const cleanLook = (look) => ({
  model: Number.isInteger(look?.model) && look.model >= 0 && look.model < CIVILIANS.length ? look.model : 0,
  ...Object.fromEntries(Object.entries(PALETTE).map(
    ([k, list]) => [k, Number.isInteger(look?.[k]) && look[k] >= 0 && look[k] < list.length ? look[k] : -1],
  )),
});

export const UNIFORMS = {
  polisi: { male: 'm_swat', female: 'f_tentara', shirt: 0x8d714c, pants: 0x46382a },
  tentara: { male: 'm_swat', female: 'f_tentara', shirt: 0x596b35, pants: 0x3a4626 },
  medis: { male: 'm_jas', female: 'f_jas', shirt: 0xe6e8e3, pants: 0x2f4f66 },
};

const SCALE = 1.1;
const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const geometries = new Map();

// Geometri dengan warna baju, celana, dan rambut pilihan. Dibuat sekali per kombinasi.
function dress(id, source, colors) {
  const key = `${id}|${colors.join()}`;
  if (geometries.has(key)) return geometries.get(key);
  const out = new THREE.BufferGeometry();
  out.setIndex(source.index);
  for (const [name, attr] of Object.entries(source.attributes)) out.setAttribute(name, attr);
  const base = source.attributes.color, part = source.attributes.uv;
  const array = new Float32Array(base.count * 3), color = new THREE.Color();
  for (let i = 0; i < base.count; i++) {
    const chosen = colors[Math.round(part.getX(i) * 8) - 1];
    if (chosen === undefined || chosen === null) color.setRGB(base.getX(i), base.getY(i), base.getZ(i));
    else color.setHex(chosen);
    color.toArray(array, i * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(array, 3));
  geometries.set(key, out);
  return out;
}

// look: pilihan pemain; outfit: kunci UNIFORMS atau { model, shirt, pants, hair } berisi warna.
export function createCharacter(look, outfit) {
  const pick = cleanLook(look);
  let id = CIVILIANS[pick.model];
  let colors = [PALETTE.shirt[pick.shirt], PALETTE.pants[pick.pants], PALETTE.hair[pick.hair]];
  if (typeof outfit === 'string' && UNIFORMS[outfit]) {
    const u = UNIFORMS[outfit];
    id = id.startsWith('f') ? u.female : u.male;
    colors = [u.shirt, u.pants, colors[2]];
  } else if (outfit) {
    id = outfit.model || id;
    colors = [outfit.shirt, outfit.pants, outfit.hair];
  }

  const source = library.people[id];
  const model = clone(source.scene);
  let body = null;
  model.traverse((o) => { if (o.isSkinnedMesh) body = o; });
  body.geometry = dress(id, body.geometry, colors);
  body.material = skin;
  body.castShadow = body.receiveShadow = true;
  body.frustumCulled = false;
  const group = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(SCALE);
  inner.add(model);
  group.add(inner);

  const gender = id[0];
  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(library.anims[gender].animations.map((a) => [a.name.split('|').pop(), mixer.clipAction(a)]));
  for (const a of Object.values(actions)) a.play().setEffectiveWeight(0);
  actions.Idle.setEffectiveWeight(1);
  actions.Idle.time = Math.random() * actions.Idle.getClip().duration;

  const bone = (name) => model.getObjectByName(name);
  const bones = {
    hips: bone('Hips'), head: bone('Head'),
    ...Object.fromEntries(['L', 'R'].flatMap((s) => ['UpperArm', 'LowerArm', 'Wrist', 'UpperLeg', 'LowerLeg', 'Foot'].map((n) => [n + s, bone(n + s)]))),
  };
  return {
    group, inner, mixer, actions, bones,
    emote: null, pose: null, clip: null, aimPitch: 0, twoHands: false,
    gun: null, weights: {}, time: Math.random() * 9, gait: 0, stepped: false, step: 0, air: false,
    saved: [],
    hold(gun) {
      if (this.gun === gun) return;
      this.gun?.removeFromParent();
      this.gun = gun;
      if (gun) group.add(gun);
    },
  };
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), want = new THREE.Vector3(), have = new THREE.Vector3();
const q = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), worldQ = new THREE.Quaternion(), groupQ = new THREE.Quaternion();

// Putar tulang supaya mengarah ke (x, y, z) di ruang karakter: +z depan, -x kanan.
function point(c, bone, child, x, y, z) {
  bone.getWorldPosition(a);
  child.getWorldPosition(b);
  have.subVectors(b, a).normalize();
  c.group.getWorldQuaternion(groupQ);
  want.set(x, y, z).normalize().applyQuaternion(groupQ);
  q.setFromUnitVectors(have, want);
  bone.getWorldQuaternion(worldQ);
  bone.parent.getWorldQuaternion(parentQ);
  bone.quaternion.copy(parentQ.invert().multiply(q.multiply(worldQ)));
  bone.updateWorldMatrix(false, true);
}
const remember = (c, bone) => c.saved.push([bone, bone.position.clone(), bone.quaternion.clone()]);
function arm(c, side, upper, lower) {
  const k = c.bones;
  point(c, k[`UpperArm${side}`], k[`LowerArm${side}`], ...upper);
  point(c, k[`LowerArm${side}`], k[`Wrist${side}`], ...lower);
}
// Kaki model ini menempel ke akar, jadi telapak dipindah mengikuti ujung betis.
function leg(c, side, upper, lower, length) {
  const k = c.bones, foot = k[`Foot${side}`];
  point(c, k[`UpperLeg${side}`], k[`LowerLeg${side}`], ...upper);
  point(c, k[`LowerLeg${side}`], foot, ...lower);
  k[`LowerLeg${side}`].getWorldPosition(a);
  c.group.getWorldQuaternion(groupQ);
  b.set(...lower).normalize().applyQuaternion(groupQ).multiplyScalar(length).add(a);
  foot.position.copy(foot.parent.worldToLocal(b));
  foot.updateWorldMatrix(false, true);
}
function lower(c, bone, amount) {
  bone.getWorldPosition(a);
  a.y -= amount;
  bone.position.copy(bone.parent.worldToLocal(a));
  bone.updateWorldMatrix(false, true);
}

function applyPose(c, pose) {
  const k = c.bones;
  c.group.updateWorldMatrix(true, true);
  const arms = [k.UpperArmL, k.LowerArmL, k.UpperArmR, k.LowerArmR];
  const legs = [k.UpperLegL, k.LowerLegL, k.FootL, k.UpperLegR, k.LowerLegR, k.FootR];
  if (pose === 'aim') {
    for (const bone of arms) remember(c, bone);
    const up = c.aimPitch;
    arm(c, 'R', [-0.12, up - 0.08, 1], [0.1, up, 1]);
    if (c.twoHands) arm(c, 'L', [0.15, up - 0.55, 0.85], [-0.6, up + 0.15, 0.75]);
    else arm(c, 'L', [0.05, up - 0.35, 1], [-0.45, up + 0.05, 0.9]);
  } else if (pose === 'angkat') {
    for (const bone of arms) remember(c, bone);
    arm(c, 'R', [-0.75, 0.55, 0.1], [-0.05, 1, 0.1]);
    arm(c, 'L', [0.75, 0.55, 0.1], [0.05, 1, 0.1]);
  } else if (pose === 'phone') {
    remember(c, k.UpperArmR); remember(c, k.LowerArmR);
    arm(c, 'R', [-0.35, -0.75, 0.55], [0.3, 1, 0.05]);
  } else if (pose === 'ride' || pose === 'duduk') {
    for (const bone of [...arms, ...legs, k.hips]) remember(c, bone);
    k.UpperLegL.getWorldPosition(a);
    k.LowerLegL.getWorldPosition(b);
    const thigh = a.distanceTo(b);
    k.FootL.getWorldPosition(a);
    const shin = a.distanceTo(b);
    const drop = pose === 'ride' ? thigh * 0.55 : thigh * 1.35 + shin * 0.55;
    lower(c, k.hips, drop);
    for (const [side, x] of [['R', -1], ['L', 1]]) {
      if (pose === 'ride') {
        leg(c, side, [x * 0.3, -0.3, 1], [0, -1, 0.1], shin);
        arm(c, side, [x * 0.2, -0.55, 0.8], [-x * 0.05, -0.2, 1]);
      } else {
        leg(c, side, [x * 0.55, 0.15, 1], [-x * 0.6, -0.25, 0.25], shin);
        arm(c, side, [x * 0.3, -0.85, 0.4], [-x * 0.35, -0.35, 1]);
      }
    }
  } else if (pose === 'joget') {
    for (const bone of [...arms, k.hips]) remember(c, bone);
    const s = Math.sin(c.time * 7), t = Math.sin(c.time * 3.5);
    lower(c, k.hips, Math.abs(s) * 0.07);
    arm(c, 'R', [-0.9, 0.1 + s * 0.35, 0.3], [-0.1 + t * 0.4, 1, 0.3]);
    arm(c, 'L', [0.9, 0.1 - s * 0.35, 0.3], [0.1 + t * 0.4, 1, 0.3]);
  } else if (pose === 'lompat') {
    for (const bone of [...arms, ...legs]) remember(c, bone);
    k.UpperLegL.getWorldPosition(a);
    k.LowerLegL.getWorldPosition(b);
    k.FootL.getWorldPosition(a);
    const shin = a.distanceTo(b);
    leg(c, 'R', [-0.1, -0.55, 0.8], [0, -0.85, -0.5], shin);
    leg(c, 'L', [0.1, -1, 0.15], [0, -0.75, -0.65], shin);
    arm(c, 'R', [-0.55, -0.55, 0.45], [-0.2, -0.2, 1]);
    arm(c, 'L', [0.55, -0.55, 0.45], [0.2, -0.2, 1]);
  }
}

const hand = new THREE.Vector3(), elbow = new THREE.Vector3(), along = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3();
const basis = new THREE.Matrix4();
// Senjata mengikuti tangan kanan, larasnya searah lengan bawah.
function placeGun(c) {
  c.group.updateWorldMatrix(true, true);
  c.bones.WristR.getWorldPosition(hand);
  c.bones.LowerArmR.getWorldPosition(elbow);
  c.group.worldToLocal(hand);
  c.group.worldToLocal(elbow);
  along.subVectors(hand, elbow).normalize();
  up.set(0, 1, 0);
  if (Math.abs(along.y) > 0.9) up.set(0, 0, 1);
  right.crossVectors(up, along).normalize();
  up.crossVectors(along, right);
  c.gun.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, along));
  c.gun.position.copy(hand).addScaledVector(along, 0.09);
}

// speed: kecepatan gerak (unit/detik); air: di udara
export function animateCharacter(c, speed, air, dt) {
  const { smoothstep } = THREE.MathUtils;
  c.time += dt;
  c.gait += (speed - c.gait) * (1 - Math.exp(-9 * dt));
  // Kembalikan tulang yang diubah pose, supaya animasi mulai dari keadaan asli.
  for (let i = c.saved.length - 1; i >= 0; i--) { const [bone, p, r] = c.saved[i]; bone.position.copy(p); bone.quaternion.copy(r); }
  c.saved.length = 0;

  const moving = smoothstep(c.gait, 0.05, 1.3), run = smoothstep(c.gait, 3.3, 5.6);
  const still = !speed && !air;
  const wanted = { Idle: 1 - moving, Walk: moving * (1 - run), Run: moving * run };
  let override = c.clip;
  if (!override && still && c.emote === 'lambai') override = 'Wave';
  const names = override ? ['Idle', 'Walk', 'Run', override] : ['Idle', 'Walk', 'Run', ...Object.keys(c.weights)];
  for (const name of new Set(names)) {
    const goal = override ? (name === override ? 1 : 0) : wanted[name] || 0;
    const now = (c.weights[name] ?? (name === 'Idle' ? 1 : 0)) + (goal - (c.weights[name] ?? (name === 'Idle' ? 1 : 0))) * (1 - Math.exp(-12 * dt));
    c.weights[name] = now;
    c.actions[name].setEffectiveWeight(now < 0.005 ? 0 : now);
  }
  // Kecepatan klip disamakan dengan kecepatan gerak supaya kaki tidak meluncur.
  c.actions.Walk.timeScale = Math.max(0.5, c.gait / 1.9);
  c.actions.Run.timeScale = Math.max(0.7, c.gait / 5.6);
  c.mixer.update(dt);

  const lead = run > 0.5 ? c.actions.Run : c.actions.Walk;
  const half = Math.floor((lead.time / lead.getClip().duration) * 2);
  c.stepped = half !== c.step && moving > 0.4 && !air;
  c.step = half;

  const pose = c.pose || (air ? 'lompat' : still && c.emote && c.emote !== 'lambai' ? c.emote : null);
  if (pose) applyPose(c, pose);
  if (c.gun) placeGun(c);
}

export const poseRiding = (c) => { c.emote = null; c.pose = 'ride'; };
export function resetPose(c) {
  c.emote = null;
  c.pose = null;
  c.gait = 0;
}
