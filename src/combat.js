// Senjata pemain: pegang, bidik, tembak, isi ulang. Hanya bisa mengenai sasaran latihan dan penjahat.
import * as THREE from 'three';
import { WEAPONS, makeGun } from './armory.js';
import { collide } from './world.js';

const SOUND = { pistol: 'pistol', smg: 'smg', rifle: 'rifle', shotgun: 'shotgun' };

export function createCombat({ effects, onSound }) {
  const targets = new Set();          // { pos: Vector3, radius, hit(damage) }
  const ammo = {};
  let allowed = [], id = null, gun = null, holder = null;
  let wait = 0, reloading = 0, held = false, pulled = false, aim = 0, kick = 0, shots = 0;
  const muzzle = new THREE.Vector3(), point = new THREE.Vector3(), dir = new THREE.Vector3(), to = new THREE.Vector3();

  function equip(next) {
    gun?.removeFromParent();
    gun = null; holder = null; id = next; reloading = 0; aim = 0;
    if (id) ammo[id] ??= WEAPONS[id].mag;
  }
  function attach(character) {
    if (!id || (gun && holder === character)) return;
    gun?.removeFromParent();
    gun = makeGun(id);
    if (!gun) return;
    holder = character;
    gun.position.set(0, -0.34, 0);
    character.elbows[0].add(gun);
  }
  const clear = (from, end) => {
    for (let t = 0.1; t < 0.95; t += 0.05) {
      if (collide({ x: from.x + (end.x - from.x) * t, z: from.z + (end.z - from.z) * t }, 0.05, true)) return false;
    }
    return true;
  };
  // Bantuan bidik: sasaran terdekat dengan arah kamera (layar sentuh sulit presisi).
  function pick(from, yaw) {
    let best = null, score = 0.3;
    for (const t of targets) {
      const dx = t.pos.x - from.x, dz = t.pos.z - from.z, d = Math.hypot(dx, dz);
      if (d > 40 || d < 0.5) continue;
      const a = Math.atan2(-dx, -dz) - yaw;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (off < score && clear(from, t.pos)) { best = t; score = off; }
    }
    return best;
  }
  function reload() {
    if (!id || reloading > 0 || ammo[id] === WEAPONS[id].mag) return;
    reloading = WEAPONS[id].reload;
    onSound?.(id === 'pistol' ? 'reload-pistol' : 'reload-rifle');
  }

  return {
    targets,
    setAllowed(list) {
      allowed = list;
      if (id && !allowed.includes(id)) equip(null);
    },
    cycle() {
      if (!allowed.length) return;
      equip(allowed[allowed.indexOf(id) + 1] || null);
      if (id) onSound?.('pump');
    },
    holster: () => equip(null),
    reload,
    trigger(down) { if (down && !held) pulled = true; held = down; },
    get allowed() { return allowed; },
    get weapon() { return id; },
    get aiming() { return Boolean(id) && aim > 0; },
    get shots() { return shots; },
    status: () => (id ? { name: WEAPONS[id].name, ammo: ammo[id], mag: WEAPONS[id].mag, reloading: reloading > 0 } : null),

    // Dipanggil setelah animasi jalan. Mengembalikan titik bidik untuk tanda silang.
    update(dt, { character, yaw, pitch, usable }) {
      wait -= dt;
      aim = Math.max(0, aim - dt);
      kick *= Math.exp(-14 * dt);
      if (reloading > 0 && (reloading -= dt) <= 0) ammo[id] = WEAPONS[id].mag;
      if (!id || !usable) { pulled = false; if (gun) gun.visible = false; return null; }
      attach(character);
      if (!gun) return null;
      gun.visible = true;
      const w = WEAPONS[id];
      if (held || pulled) aim = 1.6;

      const root = character.group.position;
      muzzle.set(root.x - Math.sin(yaw) * 0.6 + Math.cos(yaw) * 0.22, root.y + 1.42, root.z - Math.cos(yaw) * 0.6 - Math.sin(yaw) * 0.22);
      const target = pick(muzzle, yaw);
      if (target) point.copy(target.pos);
      else point.set(muzzle.x - Math.sin(yaw) * 18, muzzle.y + (0.28 - pitch) * 6, muzzle.z - Math.cos(yaw) * 18);

      if (aim > 0) {
        const lift = -Math.PI / 2 - Math.atan2(point.y - muzzle.y, Math.hypot(point.x - muzzle.x, point.z - muzzle.z)) - kick;
        character.arms[0].rotation.set(lift, 0, 0.2);
        character.elbows[0].rotation.set(0, 0, 0);
        character.arms[1].rotation.set(lift + 0.2, 0, w.two ? -0.62 : -0.5);
        character.elbows[1].rotation.set(-0.25, 0, 0);
        character.body.rotation.y = 0;
      }

      if ((pulled || (held && w.auto)) && wait <= 0 && reloading <= 0) {
        if (ammo[id] <= 0) { reload(); }
        else {
          ammo[id]--;
          wait = w.gap;
          kick = id === 'shotgun' ? 0.35 : 0.16;
          shots++;
          dir.copy(point).sub(muzzle);
          const far = dir.length();
          dir.normalize();
          to.copy(muzzle).addScaledVector(dir, target ? far : 30);
          if (!target) {              // peluru berhenti di tembok
            for (let t = 1; t < 30; t += 0.6) {
              to.copy(muzzle).addScaledVector(dir, t);
              if (to.y < 0 || collide({ x: to.x, z: to.z }, 0.05, true)) break;
            }
          }
          effects.shot(muzzle, to);
          onSound?.(SOUND[id]);
          if (id === 'shotgun') setTimeout(() => onSound?.('pump'), 420);
          target?.hit(w.damage);
          if (ammo[id] === 0) reload();
        }
      }
      pulled = false;
      return point;
    },
  };
}
