// Kerja ojek dan kurir. Upah dihitung serta disimpan di server (Supabase).
import * as THREE from 'three';
import { createCharacter, poseRiding, animateCharacter } from './people.js';
import { ROADS } from './world.js';

const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');

// Titik jemput/antar ada di tengah ruas jalan, jadi selalu bisa dijangkau.
const SPOTS = [];
for (const road of ROADS) {
  for (const t of [-144, -112, -80, -48, -16, 16, 48, 80, 112, 144]) SPOTS.push([road + 2.4, t], [t, road + 2.4]);
}

function beacon(color) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 7, 24, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
  );
  mesh.position.y = 3.5;
  return mesh;
}

export function createJobs({ supabase, game, ui, onSound }) {
  let job = null;   // { kind, stage, target, from, to, marker, cargo }
  let busy = false;

  const say = (text) => {
    if (ui.status.textContent !== text) ui.status.textContent = text;
    ui.bar.classList.toggle('hidden', !text);
    ui.arrow.classList.toggle('hidden', !job);
  };
  const show = (n) => { ui.money.textContent = rupiah(n); };

  async function loadMoney() {
    const { data, error } = await supabase.from('hz_players').select('money').maybeSingle();
    if (error) say('Uang belum bisa dimuat.');
    else show(data?.money || 0);
  }

  function setTarget([x, z]) {
    job.target = { x, z };
    job.marker.position.set(x, 3.5, z);
  }

  function cancel() {
    if (!job) return;
    game.scene.remove(job.marker);
    job.cargo?.removeFromParent();
    job = null;
    say('');
    ui.cancel.classList.add('hidden');
  }

  function start(kind) {
    cancel();
    const p = game.info().pos;
    const far = (a, min, max) => SPOTS.filter(([x, z]) => { const d = Math.hypot(x - a[0], z - a[1]); return d > min && d < max; });
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const from = pick(far([p.x, p.z], 20, 70));
    const to = pick(far(from, 50, 150));
    job = { kind, stage: 'pickup', from, to, marker: beacon(kind === 'ojek' ? 0x3fae83 : 0xe8b62c) };
    game.scene.add(job.marker);
    setTarget(from);
    ui.cancel.classList.remove('hidden');
  }

  function makeCargo() {
    if (job.kind === 'ojek') {
      const passenger = createCharacter({ model: Math.floor(Math.random() * 14) });
      poseRiding(passenger);
      animateCharacter(passenger, 0, false, 0.016);
      passenger.group.position.set(0, -0.02, -0.66);
      return passenger.group;
    }
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.4), new THREE.MeshStandardMaterial({ color: 0xa57c4f }));
    box.position.set(0, 1.35, -0.42);
    box.castShadow = true;
    return box;
  }

  async function pickUp() {
    busy = true;
    const distance = Math.round(Math.hypot(job.to[0] - job.from[0], job.to[1] - job.from[1]));
    const current = job;
    const { data, error } = await supabase.rpc('hz_start_job', { p_kind: job.kind, p_distance: distance });
    busy = false;
    if (job !== current) return;
    if (error) { say('Gagal mengambil pesanan.'); cancel(); return; }
    job.stage = 'deliver';
    onSound?.('ambil');
    job.reward = data;
    job.cargo = makeCargo();
    game.attach(job.cargo);
    setTarget(job.to);
  }

  async function deliver() {
    busy = true;
    const current = job;
    const { data, error } = await supabase.rpc('hz_finish_job');
    busy = false;
    if (job !== current) return;
    if (error) return;   // terlalu cepat: tunggu sebentar di titik tujuan
    const reward = job.reward;
    cancel();
    show(data);
    onSound?.('uang');
    ui.payout.textContent = `+ ${rupiah(reward)}`;
    ui.payout.classList.remove('show');
    void ui.payout.offsetWidth;   // ulangi animasi
    ui.payout.classList.add('show');
  }

  let wait = 0;
  function update(dt) {
    if (!job) return;
    const { pos, vehicle, speed, yaw } = game.info();
    // Panah menunjuk tujuan relatif terhadap arah kamera.
    const dx = job.target.x - pos.x, dz = job.target.z - pos.z;
    const angle = Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw));
    ui.arrow.style.transform = `rotate(${angle}rad)`;
    // Barang/penumpang ikut pindah saat naik atau turun kendaraan.
    if (job.cargo && job.kind === 'kurir') {
      job.cargo.visible = vehicle !== 'car';
      if (vehicle !== job.cargoOn) { job.cargoOn = vehicle; game.attach(job.cargo); }
    }
    if (job.cargo && job.kind === 'ojek') job.cargo.visible = vehicle === 'motor';

    const dist = Math.hypot(pos.x - job.target.x, pos.z - job.target.z);
    const needMotor = job.kind === 'ojek' && vehicle !== 'motor';
    const goal = job.stage === 'pickup'
      ? (job.kind === 'ojek' ? 'Jemput penumpang' : 'Ambil paket')
      : (job.kind === 'ojek' ? 'Antar penumpang' : 'Antar paket');
    say(needMotor ? `${goal}: naik motor dulu` : `${goal} · ${Math.round(dist)} m`);

    wait -= dt;
    if (busy || wait > 0 || needMotor || dist > 2.8 || speed > 4) return;
    wait = 1;
    if (job.stage === 'pickup') pickUp(); else deliver();
  }

  // Pindah motor saat membawa penumpang: pasang lagi di motor yang baru.
  let lastVehicle = null;
  function follow() {
    const { vehicle } = game.info();
    if (vehicle !== lastVehicle && job?.kind === 'ojek' && job.cargo && vehicle === 'motor') game.attach(job.cargo);
    lastVehicle = vehicle;
  }

  return {
    start,
    cancel,
    loadMoney,
    showMoney: show,
    update(dt) { follow(); update(dt); },
    get target() { return job?.target || null; },
  };
}
