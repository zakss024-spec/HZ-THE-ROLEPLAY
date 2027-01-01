// Karier berjenjang: latihan dulu, baru boleh dinas. XP dan gaji dihitung server (hz_career_task).
import * as THREE from 'three';
import { createCharacter, animateCharacter } from './people.js';

const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
export const CAREERS = {
  polisi: {
    name: 'Polisi', about: 'Patroli, jawab laporan warga, tangkap penjahat.',
    ranks: [[0, 'Calon Polisi'], [100, 'Bripda'], [300, 'Briptu'], [700, 'Brigadir'], [1500, 'Aipda'], [3000, 'Ipda']],
    weapons: [[100, 'pistol'], [700, 'smg']],
    training: 'pistol',
    tasks: [['latihan', 'Latihan fisik'], ['tembak', 'Latihan tembak'], ['patroli', 'Patroli kota'], ['tangkap', 'Jawab laporan 110']],
  },
  tentara: {
    name: 'Tentara', about: 'Latihan militer, jaga pos, operasi lawan geng bersenjata.',
    ranks: [[0, 'Calon Prajurit'], [100, 'Prada'], [300, 'Pratu'], [700, 'Kopral'], [1500, 'Sersan'], [3000, 'Letda']],
    weapons: [[100, 'pistol'], [100, 'rifle'], [700, 'shotgun']],
    training: 'rifle',
    tasks: [['latihan', 'Latihan fisik'], ['tembak', 'Latihan tembak'], ['jaga', 'Jaga pos'], ['ops', 'Operasi geng']],
  },
  medis: {
    name: 'Medis', about: 'Tolong warga yang terluka di jalan.',
    ranks: [[0, 'Relawan'], [100, 'Perawat'], [300, 'Perawat senior'], [700, 'Dokter muda'], [1500, 'Dokter'], [3000, 'Dokter kepala']],
    weapons: [],
    tasks: [['latihan', 'Pelatihan P3K'], ['tolong', 'Panggilan darurat']],
  },
};
const TRAINING = ['latihan', 'tembak'];
const RUN = [[22, 10], [22, 22], [10, 22], [10, 10], [16, 16]];
const PATROL = [[2.4, -16], [34.4, 16], [16, 34.4], [-29.6, 16], [-16, -29.6], [2.4, 48], [48, 2.4], [-48, 34.4], [66.4, -48], [-66.4, 48], [48, -66.4], [-48, 66.4]];
const POSTS = [[80, 93.6], [93.6, 80], [66.4, 80], [80, 66.4]];      // sekeliling Markas TNI
const TARGETS = [[8, 9], [12.5, 7], [23, 9], [24, 17], [8, 18]];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export const rankOf = (career, xp) => CAREERS[career].ranks.filter(([need]) => xp >= need).at(-1)[1];

export function createCareer({ supabase, game, ui, onSound, onStart, onChange, onPay }) {
  const xp = { polisi: 0, tentara: 0, medis: 0 };
  let duty = null, open = 'polisi', mission = null, pending = null, sending = false;

  const marker = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 6, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x6db7ff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));

  function status(text) {
    if (ui.status.textContent !== text) ui.status.textContent = text;
    ui.bar.classList.toggle('hidden', !text);
    ui.cancel.classList.toggle('hidden', !text);
  }
  function weapons() {
    const list = duty ? CAREERS[duty].weapons.filter(([need]) => xp[duty] >= need).map(([, id]) => id) : [];
    if (mission?.task === 'tembak') list.push(CAREERS[mission.career].training);
    game.combat.setAllowed([...new Set(list)]);
  }
  function refresh() {
    weapons();
    game.setUniform(duty || (mission && TRAINING.includes(mission.task) ? mission.career : null));
    ui.rank.textContent = duty ? `${rankOf(duty, xp[duty])}, sedang dinas` : '';
    render();
    onChange?.(duty);
  }

  function render() {
    const box = ui.box;
    box.replaceChildren();
    const tabs = document.createElement('div');
    tabs.className = 'career-tabs';
    for (const [id, c] of Object.entries(CAREERS)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.name;
      b.setAttribute('aria-pressed', id === open);
      b.addEventListener('click', () => { open = id; render(); });
      tabs.append(b);
    }
    const c = CAREERS[open], have = xp[open];
    const next = c.ranks.find(([need]) => need > have);
    const info = document.createElement('p');
    info.className = 'career-info';
    info.textContent = `${rankOf(open, have)}. ${have} XP${next ? `, ${next[1]} di ${next[0]} XP` : ''}. ${c.about}`;
    const meter = document.createElement('i');
    meter.className = 'career-meter';
    const floor = c.ranks.filter(([need]) => have >= need).at(-1)[0];
    meter.style.setProperty('--fill', `${next ? ((have - floor) / (next[0] - floor)) * 100 : 100}%`);
    const grid = document.createElement('div');
    grid.className = 'grid2';
    for (const [task, name] of c.tasks) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'secondary';
      b.textContent = name;
      b.disabled = !TRAINING.includes(task) && have < 100;
      b.addEventListener('click', () => start(open, task));
      grid.append(b);
    }
    const shift = document.createElement('button');
    shift.type = 'button';
    shift.className = 'secondary shift';
    shift.disabled = have < 100;
    shift.textContent = have < 100 ? 'Selesaikan latihan untuk mulai dinas' : duty === open ? 'Selesai dinas' : `Mulai dinas ${c.name.toLowerCase()}`;
    shift.addEventListener('click', () => { cancel(); duty = duty === open ? null : open; refresh(); });
    box.append(tabs, info, meter, grid, shift);
  }

  async function load() {
    const { data, error } = await supabase.from('hz_careers').select('career, xp');
    if (error) return;
    for (const row of data || []) xp[row.career] = row.xp;
    render();
  }

  function clearScene() {
    if (!mission) return;
    game.scene.remove(marker);
    for (const t of mission.targets || []) { game.scene.remove(t.mesh); game.combat.targets.delete(t.target); }
    if (mission.patient) game.scene.remove(mission.patient.group);
  }
  function cancel() {
    if (!mission) return;
    clearScene();
    mission = null;
    status('');
    refresh();
  }

  function place([x, z]) {
    marker.position.set(x, 3, z);
    game.scene.add(marker);
    mission.target = { x, z };
  }

  function makeTarget(x, z) {
    const mesh = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x5c4630 }));
    post.position.y = 0.55;
    const board = new THREE.Group();
    board.position.y = 1.35;
    [[0.42, 0xe9e4d6], [0.28, 0x9c3f35], [0.12, 0xe9e4d6]].forEach(([r, color], i) => {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05 + i * 0.012, 24), new THREE.MeshStandardMaterial({ color }));
      disc.rotation.x = Math.PI / 2;
      board.add(disc);
    });
    mesh.add(post, board);
    mesh.position.set(x, 0, z);
    game.scene.add(mesh);
    const entry = { mesh, down: false };
    entry.target = {
      pos: new THREE.Vector3(x, 1.35, z), radius: 0.45,
      hit() {
        entry.down = true;
        game.combat.targets.delete(entry.target);
        mesh.rotation.x = -1.35;
        onSound?.('borgol', 0.6);
      },
    };
    game.combat.targets.add(entry.target);
    return entry;
  }

  function start(career, task) {
    onStart?.();
    cancel();
    mission = { career, task, step: 0, hold: 0 };
    ui.close();
    const p = game.info().pos;
    if (task === 'latihan') { mission.points = RUN; mission.hold = 0; place(RUN[0]); }
    if (task === 'patroli') { mission.points = [...PATROL].sort(() => Math.random() - 0.5).slice(0, 4); place(mission.points[0]); }
    if (task === 'jaga') place(pick(POSTS));
    if (task === 'tembak') { mission.targets = TARGETS.map(([x, z]) => makeTarget(x, z)); place([16, 16]); }
    if (task === 'tolong') {
      const far = PATROL.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) > 25);
      const [x, z] = pick(far);
      const patient = createCharacter({ model: Math.floor(Math.random() * 14) });
      patient.group.position.set(x + 2.4, 0.16, z);
      patient.group.rotation.x = -Math.PI / 2;
      game.scene.add(patient.group);
      mission.patient = patient;
      place([x + 2.4, z]);
    }
    if (task === 'tangkap' || task === 'ops') {
      duty = career;
      if (task === 'ops') game.crime.start(p, 'geng');
      else if (!game.crime.marker) game.crime.start(p);
    }
    refresh();
    if (task === 'tembak') { game.combat.cycle(); }
  }

  async function submit() {
    if (!pending || sending) return;
    sending = true;
    const job = pending;
    const { data, error } = await supabase.rpc('hz_career_task', { p_career: job.career, p_task: job.task });
    sending = false;
    if (error) {
      if (error.message.includes('too soon')) return;   // server memberi jeda, coba lagi nanti
      pending = null;
      ui.toast('Tugas tidak tersimpan. Cek internet lalu ulangi.');
      return;
    }
    pending = null;
    const before = rankOf(job.career, xp[job.career]);
    xp[job.career] = data.xp;
    onPay?.(data.money, data.pay);
    const after = rankOf(job.career, data.xp);
    ui.toast(after !== before ? `Naik pangkat: ${after}` : `+${data.gain} XP${data.pay ? `, gaji ${rupiah(data.pay)}` : ''}`);
    onSound?.('uang');
    refresh();
  }

  function done() {
    pending = { career: mission.career, task: mission.task };
    clearScene();
    mission = null;
    status('');
    refresh();
    submit();
  }

  let retry = 0;
  return {
    load,
    cancel,
    start,
    // Dipanggil saat kejahatan selesai dengan andil pemain.
    solved() {
      if (mission?.task === 'tangkap' || mission?.task === 'ops') done();
      else if (duty === 'polisi' && xp.polisi >= 100) { pending = { career: 'polisi', task: 'tangkap' }; submit(); }
    },
    failed() { if (mission?.task === 'tangkap' || mission?.task === 'ops') { cancel(); ui.toast('Operasi gagal. Coba lagi.'); } },
    reset() { cancel(); duty = null; pending = null; for (const k of Object.keys(xp)) xp[k] = 0; refresh(); },
    update(dt) {
      if (pending && (retry -= dt) <= 0) { retry = 5; submit(); }
      if (!mission) return;
      const { pos, vehicle, yaw } = game.info();
      const target = mission.task === 'tangkap' || mission.task === 'ops' ? game.crime.marker : mission.target;
      let dist = 0;
      if (target) {
        const dx = target.x - pos.x, dz = target.z - pos.z;
        dist = Math.hypot(dx, dz);
        ui.arrow.style.transform = `rotate(${Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw))}rad)`;
      }
      ui.arrow.classList.toggle('hidden', !target);
      const meters = `${Math.round(dist)} m`;
      const { task } = mission;
      if (task === 'latihan' || task === 'patroli') {
        status(`${task === 'latihan' ? 'Latihan' : 'Patroli'} ${mission.step + 1}/${mission.points.length}: ${meters}`);
        if (dist < (task === 'patroli' ? 4 : 1.8) && (task === 'patroli' || !vehicle)) {
          onSound?.('ambil');
          if (++mission.step === mission.points.length) done(); else place(mission.points[mission.step]);
        }
      } else if (task === 'tembak') {
        const left = mission.targets.filter((t) => !t.down).length;
        status(game.combat.weapon ? `Jatuhkan sasaran di taman: sisa ${left}` : 'Ketuk Senjata, lalu tembak sasaran');
        if (!left) done();
      } else if (task === 'jaga' || task === 'tolong') {
        const need = task === 'jaga' ? 25 : 5;
        const there = dist < (task === 'jaga' ? 4 : 2.2) && !vehicle;
        mission.hold = there ? mission.hold + dt : 0;
        status(there ? `${task === 'jaga' ? 'Berjaga' : 'Menolong'}: ${Math.ceil(need - mission.hold)} detik` : `${task === 'jaga' ? 'Ke pos jaga' : 'Datangi korban'}: ${meters}`);
        if (mission.patient) animateCharacter(mission.patient, 0, false, dt);
        if (mission.hold >= need) done();
      } else {
        status(target ? `${task === 'ops' ? 'Lumpuhkan geng' : 'Ke lokasi kejadian'}: ${meters}` : 'Menunggu laporan warga...');
      }
    },
    get duty() { return duty; },
    // Polisi dinas, atau tentara yang sedang operasi: penjahat melawan mereka.
    get fighting() { return duty === 'polisi' || mission?.task === 'ops'; },
    get target() { return mission?.target || null; },
    get busy() { return Boolean(mission); },
  };
}
