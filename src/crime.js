// Kejahatan NPC: penjahat beraksi, warga melapor, polisi datang. Berlangsung lokal di tiap HP.
import * as THREE from 'three';
import { createCharacter, animateCharacter, createCar, createBubble, animateVehicle } from './models.js';
import { createOfficer, makeGun } from './armory.js';
import { collide, places } from './world.js';

const ROADS = [-64, -32, 0, 32, 64];
const rand = (list) => list[Math.floor(Math.random() * list.length)];
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const KINDS = {
  copet: { label: 'pencopetan', shout: 'Copet! Dompet saya!' },
  rampok: { label: 'perampokan bersenjata', shout: 'Tolong! Jangan tembak!' },
  warung: { label: 'perampokan warung', shout: 'Tolong! Warung saya dirampok!' },
  geng: { label: 'geng bersenjata', shout: 'Awas, mereka bawa senjata!' },
};

export function createCrime({ scene, effects, combat, soundAt, onEvent }) {
  let s = null;                 // adegan yang sedang berjalan
  let wait = 25, hurtPlayer = () => {};
  const bubbles = [];

  function say(who, text, seconds = 3.5) {
    const sprite = createBubble(text);
    scene.add(sprite);
    bubbles.push({ sprite, who, left: seconds });
  }
  function drop(sprite) {
    scene.remove(sprite);
    sprite.material.map.dispose();
    sprite.material.dispose();
  }
  function person(look, outfit, x, z) {
    const c = createCharacter(look, outfit);
    c.group.position.set(x, 0, z);
    scene.add(c.group);
    return c;
  }
  // Gerakkan karakter ke titik; true kalau sudah sampai.
  function moveTo(c, x, z, speed, dt, stop = 0.4) {
    const p = c.group.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    const go = d > stop ? speed : 0;
    if (go) {
      p.x += (dx / d) * Math.min(d, go * dt);
      p.z += (dz / d) * Math.min(d, go * dt);
      collide(p, 0.4);
      face(c.group, x, z);
    }
    animateCharacter(c, go, false, dt);
    return !go;
  }
  const face = (group, x, z) => { group.rotation.y = Math.atan2(x - group.position.x, z - group.position.z); };

  // Titik di trotoar, tidak terlalu dekat dan tidak terlalu jauh dari pemain.
  function spot(player) {
    for (let i = 0; i < 80; i++) {
      const road = rand(ROADS), z = Math.round((Math.random() - 0.5) * 150), side = Math.random() > 0.5 ? 6 : -6;
      const x = road + side, d = Math.hypot(x - player.x, z - player.z);
      if (d > 16 && d < 40 && !collide({ x, z }, 0.6) && !collide({ x, z: z + 6 }, 0.6)) return { x, z, road };
    }
    return { x: 6, z: 25, road: 0 };
  }

  function start(player, forced) {
    end();
    const type = forced || rand(['copet', 'rampok', 'rampok', 'warung']);
    let at = spot(player);
    const stalls = places.filter((p) => p.type === 'warung').sort((a, b) => flat(a, player) - flat(b, player));
    const stall = stalls.find((p) => flat(p, player) > 12 && flat(p, player) < 55);
    if (type === 'warung' && stall) {
      const road = ROADS.reduce((a, b) => (Math.abs(b - stall.x) < Math.abs(a - stall.x) ? b : a));
      const z = [2.4, -2.4].map((d) => stall.z + d).find((v) => !collide({ x: stall.x, z: v }, 0.45));
      at = { x: stall.x, z: z ?? stall.z + 3, road };
    }
    const count = type === 'geng' ? 3 : 1;
    s = { type, at, road: at.road, stage: 'approach', time: 0, officers: [], fire: 1, sirenAt: null, shot: null };
    s.crooks = Array.from({ length: count }, (_, i) => {
      const c = person({ pants: 1, hair: 4 }, { top: rand([0x23252a, 0x3a1f1f, 0x1f2a3a]), pants: 0x1c1d20, cap: 0x121214, mask: true }, at.x + i * 1.6, at.z + 9 + i);
      const crook = { c, hp: 100, state: 'free', gun: null };
      crook.target = { pos: new THREE.Vector3(), radius: 0.5, hit: (damage) => wound(crook, damage) };
      return crook;
    });
    if (type !== 'geng') {
      s.victim = person({ shirt: Math.floor(Math.random() * 6), hair: 2 }, null, at.x, at.z);
      s.witness = person({ shirt: Math.floor(Math.random() * 6), pants: 3 }, null, at.x + (at.x > at.road ? 1.5 : -1.5), at.z - 7);
    }
  }

  function arm(crook) {
    if (crook.gun) return;
    crook.gun = makeGun(s.type === 'geng' ? 'smg' : 'pistol');
    if (!crook.gun) return;
    crook.gun.position.set(0, -0.34, 0);
    crook.c.elbows[0].add(crook.gun);
  }
  function aimPose(c, lift = -Math.PI / 2) { c.arms[0].rotation.set(lift, 0, 0.15); c.elbows[0].rotation.set(0, 0, 0); }

  function wound(crook, damage) {
    if (crook.state !== 'free') return;
    crook.hp -= damage;
    if (crook.hp <= 0) subdue(crook, true);
    else if (s.stage === 'crime' || s.stage === 'approach') report();
  }
  function subdue(crook, byPlayer) {
    crook.state = 'down';
    crook.byPlayer = byPlayer;
    crook.c.emote = 'duduk';
    crook.gun?.removeFromParent();
    crook.gun = null;
    combat.targets.delete(crook.target);
    say(crook.c, 'Ampun! Saya menyerah!');
  }
  function report() {
    if (s.reported) return;
    s.reported = true;
    s.stage = 'report';
    s.time = 0;
    if (s.witness) say(s.witness, `Halo 110? Ada ${KINDS[s.type].label} di sini!`, 4.5);
    onEvent('report', { label: KINDS[s.type].label, x: s.at.x, z: s.at.z });
  }

  function sendPolice() {
    const car = createCar(0x6d5a3c);
    const bar = new THREE.Group();
    const lamps = [0xff2a2a, 0x2a62ff].map((color, i) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), new THREE.MeshBasicMaterial({ color }));
      lamp.position.x = i ? 0.25 : -0.25;
      bar.add(lamp);
      return lamp;
    });
    bar.position.set(0, 1.68, -0.2);
    car.add(bar);
    const dir = s.at.z > 20 ? -1 : 1;
    s.car = { mesh: car, lamps, dir, stopZ: s.at.z - dir * 9, x: s.road + (s.at.x > s.road ? 1.7 : -1.7), speed: 17 };
    car.position.set(s.car.x, 0, s.car.stopZ - dir * 55);
    car.rotation.y = dir > 0 ? 0 : Math.PI;
    scene.add(car);
  }
  function exitCar() {
    const p = s.car.mesh.position;
    for (let i = 0; i < (s.type === 'geng' ? 3 : 2); i++) {
      const officer = createOfficer(s.type === 'geng' ? 'tentara' : 'polisi');
      if (!officer) continue;
      officer.group.position.set(p.x + (i % 2 ? 1.5 : -1.5), 0, p.z - s.car.dir * i * 0.9);
      scene.add(officer.group);
      s.officers.push(officer);
    }
    soundAt('pintu', p);
  }
  // Petugas bergerak; true kalau sudah sedekat 'stop'.
  function officerTo(o, x, z, speed, dt, stop, moving = 'Run', idle = 'Idle_Shoot') {
    const p = o.group.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    face(o.group, x, z);
    if (d > stop) {
      p.x += (dx / d) * speed * dt;
      p.z += (dz / d) * speed * dt;
      collide(p, 0.4);
      o.play(moving);
      return false;
    }
    o.play(idle);
    return true;
  }
  function shoot(from, to, miss = 0.6, sound = 'pistol') {
    const a = new THREE.Vector3(from.x, from.y + 1.4, from.z);
    const b = new THREE.Vector3(to.x + (Math.random() - 0.5) * miss * 3, to.y + 1 + Math.random() * miss, to.z + (Math.random() - 0.5) * miss * 3);
    a.lerp(b, 0.6 / Math.max(1, a.distanceTo(b)));
    effects.shot(a, b);
    soundAt(sound, from);
  }

  function end() {
    if (!s) return;
    if (!s.solved) onEvent('lost');
    for (const c of [...s.crooks.map((k) => k.c), s.victim, s.witness]) if (c) scene.remove(c.group);
    for (const k of s.crooks) combat.targets.delete(k.target);
    for (const o of s.officers) scene.remove(o.group);
    if (s.car) scene.remove(s.car.mesh);
    for (const b of bubbles.splice(0)) drop(b.sprite);
    s = null;
    wait = 55 + Math.random() * 50;
    onEvent('clear');
  }

  function step(dt, player, police) {
    s.time += dt;
    const lead = s.crooks[0], free = s.crooks.filter((k) => k.state === 'free');
    const robber = lead.c.group.position;

    if (s.stage === 'approach') {
      const goal = s.victim ? s.victim.group.position : s.at;
      let arrived = true;
      for (const [i, k] of s.crooks.entries()) arrived = moveTo(k.c, goal.x + i * 1.6, goal.z + 1.2, s.victim ? 2.6 : 1.8, dt) && arrived;
      if (s.victim) { face(s.victim.group, robber.x, robber.z); animateCharacter(s.victim, 0, false, dt); }
      if (arrived || s.time > 8) { s.stage = 'crime'; s.time = 0; }
      return;
    }
    if (s.stage === 'crime') {
      for (const k of free) {
        combat.targets.add(k.target);
        animateCharacter(k.c, 0, false, dt);
        if (s.type !== 'copet') { arm(k); aimPose(k.c); }
      }
      if (s.victim) {
        s.victim.emote = s.type === 'copet' ? null : 'angkat';
        animateCharacter(s.victim, 0, false, dt);
        face(s.victim.group, robber.x, robber.z);
      }
      if (!s.shouted && s.time > 0.6) {
        s.shouted = true;
        if (s.victim) say(s.victim, KINDS[s.type].shout);
        if (s.type !== 'copet') shoot(robber, { x: robber.x, y: 8, z: robber.z + 1 }, 0.1, s.type === 'geng' ? 'smg' : 'pistol');
        say(lead.c, s.type === 'copet' ? 'Minggir!' : 'Serahkan uangnya!');
      }
      if (s.time > 4) report();
    }

    if (s.witness) {
      moveTo(s.witness, s.witness.group.position.x, s.witness.group.position.z, 0, dt);
      face(s.witness.group, robber.x, robber.z);
      if (s.reported && !s.car) { s.witness.arms[0].rotation.x = -0.5; s.witness.elbows[0].rotation.x = -2.2; }
    }
    if (s.victim && s.stage !== 'crime') { s.victim.emote = null; animateCharacter(s.victim, 0, false, dt); }

    if (s.stage === 'report') {
      // Penjahat masih menguras korban; pemain polisi bisa mendahului.
      for (const k of free) {
        animateCharacter(k.c, 0, false, dt);
        if (s.type !== 'copet') aimPose(k.c);
      }
      const delay = police ? 30 : s.type === 'copet' ? 2 : 6;
      if (s.time > delay) { sendPolice(); s.stage = 'drive'; s.time = 0; }
    }

    if (s.car) {
      const car = s.car, mesh = car.mesh;
      const blink = Math.floor(performance.now() / 180) % 2;
      car.lamps[0].visible = blink === 0;
      car.lamps[1].visible = blink === 1;
      let speed = 0;
      if (s.stage === 'drive') {
        const left = (car.stopZ - mesh.position.z) * car.dir;
        speed = Math.min(17, Math.max(2.5, left * 0.9));
        mesh.position.z += car.dir * Math.min(Math.max(0, left), speed * dt);
        s.sirenAt = mesh.position;
        if (left < 0.3) {
          exitCar();
          s.stage = 'confront';
          s.time = 0;
          onEvent('arrive', { car: mesh.position, crook: robber });
          if (s.officers[0]) say(s.officers[0], 'Polisi! Jangan bergerak!');
        }
      } else if (s.stage === 'leave') {
        speed = Math.min(14, s.time * 6);
        mesh.position.z += car.dir * speed * dt;
        s.sirenAt = mesh.position;
        if (s.time > 7) return end();
      } else {
        s.sirenAt = s.time < 2.5 ? mesh.position : null;
      }
      animateVehicle(mesh, speed, 0, 0, dt);
    }

    // Penjahat mendahului menembak polisi pemain yang mendekat.
    if ((s.stage === 'report' || s.stage === 'drive') && police && s.type !== 'copet') {
      for (const k of free) {
        const p = k.c.group.position;
        if (flat(p, player) > 18) continue;
        face(k.c.group, player.x, player.z);
        arm(k);
        aimPose(k.c);
        s.fire -= dt / free.length;
        if (s.fire <= 0) {
          s.fire = 1.1 + Math.random() * 0.8;
          const hit = Math.random() < 0.4;
          shoot(p, player, hit ? 0.1 : 1, s.type === 'geng' ? 'smg' : 'pistol');
          if (hit) hurtPlayer(s.type === 'geng' ? 9 : 12);
        }
      }
    }

    if (s.stage === 'confront') {
      s.officers.forEach((o, i) => officerTo(o, robber.x + (i - 0.5) * 2.4, robber.z, 5.2, dt, 6));
      for (const k of free) {
        animateCharacter(k.c, 0, false, dt);
        if (s.type !== 'copet') { arm(k); aimPose(k.c); }
        if (s.officers[0]) face(k.c.group, s.officers[0].group.position.x, s.officers[0].group.position.z);
      }
      if (!free.length) { s.stage = 'cuff'; s.time = 0; }
      else if (s.time > 3.2) {
        const roll = Math.random();
        s.stage = s.type === 'geng' ? 'shootout' : s.type === 'copet' ? (roll < 0.5 ? 'flee' : 'surrender') : roll < 0.3 ? 'surrender' : roll < 0.6 ? 'flee' : 'shootout';
        s.time = 0;
        if (s.stage === 'surrender') for (const k of free) { k.c.emote = 'angkat'; say(k.c, 'Jangan tembak, saya menyerah!'); }
        if (s.stage === 'flee') { say(lead.c, 'Kabur!', 2); if (s.officers[0]) say(s.officers[0], 'Berhenti!', 2); }
      }
    } else if (s.stage === 'surrender') {
      for (const k of free) animateCharacter(k.c, 0, false, dt);
      s.officers.forEach((o, i) => officerTo(o, robber.x + (i - 0.5) * 1.6, robber.z, 1.8, dt, 2.2, 'Walk'));
      if (s.time > 3.5) { for (const k of free) subdue(k, false); s.time = 0; s.stage = 'cuff'; }
    } else if (s.stage === 'flee') {
      const away = robber.z + (s.car.dir > 0 ? 8 : -8);
      for (const k of free) moveTo(k.c, s.at.x, away, 4.6, dt, 0);
      s.officers.forEach((o) => officerTo(o, robber.x, robber.z, 5.6, dt, 1.4, 'Run', 'Idle'));
      if (s.time > 6 || s.officers.some((o) => flat(o.group.position, robber) < 1.6)) { for (const k of free) subdue(k, false); s.time = 0; s.stage = 'cuff'; }
    } else if (s.stage === 'shootout') {
      for (const k of free) {
        animateCharacter(k.c, 0, false, dt);
        arm(k);
        aimPose(k.c);
        if (s.officers[0]) face(k.c.group, s.officers[0].group.position.x, s.officers[0].group.position.z);
      }
      s.officers.forEach((o, i) => officerTo(o, robber.x + (i - 1) * 3, robber.z, 3, dt, 8));
      s.fire -= dt;
      if (s.fire <= 0 && free.length && s.officers.length) {
        s.fire = 0.25 + Math.random() * 0.4;
        const o = rand(s.officers), k = rand(free);
        if (Math.random() < 0.6) shoot(o.group.position, k.c.group.position, 0.5, s.type === 'geng' ? 'rifle' : 'pistol');
        else shoot(k.c.group.position, o.group.position, 1, s.type === 'geng' ? 'smg' : 'pistol');
      }
      if (s.time > (s.type === 'geng' ? 9 : 5)) { for (const k of free) subdue(k, false); s.time = 0; s.stage = 'cuff'; }
    } else if (s.stage === 'cuff') {
      for (const k of s.crooks) animateCharacter(k.c, 0, false, dt);
      const near = s.officers.map((o, i) => { const k = s.crooks[i % s.crooks.length].c.group.position; return officerTo(o, k.x, k.z, 1.8, dt, 1.1, 'Walk', 'Idle'); });
      if (s.time > 1.5 && !s.cuffed && near.some(Boolean)) { s.cuffed = true; soundAt('borgol', robber); }
      if (s.time > 4) {
        s.stage = 'escort';
        s.time = 0;
        for (const k of s.crooks) k.c.emote = null;
      }
    } else if (s.stage === 'escort') {
      const car = s.car.mesh.position;
      let inside = true;
      for (const k of s.crooks) inside = moveTo(k.c, car.x, car.z - s.car.dir * 1.6, 2, dt, 1) && inside;
      s.officers.forEach((o) => officerTo(o, car.x, car.z, 1.9, dt, 2, 'Walk', 'Idle'));
      if (inside || s.time > 14) {
        for (const k of s.crooks) k.c.group.visible = false;
        for (const o of s.officers) o.group.visible = false;
        s.stage = 'leave';
        s.time = 0;
        soundAt('pintu', car);
        s.solved = true;
        onEvent('solved');
      }
    }
    for (const o of s.officers) o.update(dt);
    // Semua penjahat dilumpuhkan pemain sebelum polisi tiba.
    if (!s.car && s.crooks.every((k) => k.state === 'down')) {
      s.reported = true;
      sendPolice();
      s.stage = 'drive';
      s.time = 0;
    }
  }

  return {
    update(dt, { player, police, active }) {
      if (!active) { if (s) end(); return; }
      if (!s) { if ((wait -= dt) <= 0) start(player); }
      else {
        step(dt, player, police);
        if (s) {
          for (const k of s.crooks) k.target.pos.copy(k.c.group.position).y += 1.2;
          if (s.time > 60 || flat(s.at, player) > 110) end();
        }
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.left -= dt;
        const at = b.who.group.position;
        b.sprite.position.set(at.x, at.y + 2.3, at.z);
        if (b.left <= 0) { drop(b.sprite); bubbles.splice(i, 1); }
      }
    },
    start,
    onHurt(fn) { hurtPlayer = fn; },
    // Penjahat yang bisa diborgol pemain polisi dari jarak dekat.
    arrestable(player) {
      return s?.crooks.find((k) => k.state !== 'gone' && !s.car && flat(k.c.group.position, player) < 3.2 && (k.state === 'down' || s.type === 'copet')) || null;
    },
    arrest(crook) {
      if (crook.state === 'free') subdue(crook, true);
      soundAt('borgol', crook.c.group.position);
      crook.byPlayer = true;
      report();
    },
    get playerCaught() { return Boolean(s?.crooks.some((k) => k.byPlayer)); },
    get siren() { return s?.sirenAt || null; },
    get marker() { return s?.reported && s.stage !== 'leave' ? s.at : null; },
    get active() { return Boolean(s); },
    get state() { return s && { stage: s.stage, type: s.type, at: s.at }; },
  };
}
