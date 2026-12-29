// Semua suara disintesis dengan Web Audio: asli, tanpa file, dan jalan tanpa internet.
export function createAudio() {
  let ctx = null, master, noise, engine, traffic, city;
  let on = true;
  try { on = localStorage.getItem('asterra-suara') !== 'mati'; } catch { /* default menyala */ }
  let chirp = 2, siren;
  // Rekaman senjata asli (CC0, lihat assets/CREDITS.md).
  const SAMPLES = ['pistol', 'smg', 'rifle', 'shotgun', 'distant', 'reload-pistol', 'reload-rifle', 'pump'];
  const buffers = {};
  const files = SAMPLES.map((name) => fetch(`./assets/sounds/${name}.ogg`).then((r) => r.arrayBuffer()).then((data) => [name, data]).catch(() => null));
  function sample(name, volume) {
    const src = ctx.createBufferSource();
    src.buffer = buffers[name];
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    src.connect(gain(volume));
    src.start();
  }

  const gain = (value, to = master) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
  const filter = (type, freq, to, q = 1) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; };

  // Nada pendek yang memudar; to = frekuensi akhir untuk nada meluncur.
  function tone(freq, length, { type = 'sine', volume = 0.2, to = freq, delay = 0 } = {}) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = gain(0);
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g);
    o.start(t);
    o.stop(t + length + 0.02);
  }
  // Desis tersaring: langkah, tabrakan, rem, gesekan.
  function burst(length, { freq = 800, type = 'lowpass', volume = 0.2, q = 1, delay = 0 } = {}) {
    const t = ctx.currentTime + delay, src = ctx.createBufferSource(), g = gain(0);
    src.buffer = noise;
    src.connect(filter(type, freq, g, q));
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.start(t, Math.random());
    src.stop(t + length);
  }
  function loop(freq, type) {
    const src = ctx.createBufferSource(), g = gain(0);
    src.buffer = noise;
    src.loop = true;
    src.connect(filter(type, freq, g));
    src.start();
    return g;
  }

  const SOUNDS = {
    langkah: (v) => burst(0.09, { freq: 380 + Math.random() * 180, volume: 0.45 * v }),
    lompat: (v) => tone(210, 0.16, { to: 420, volume: 0.12 * v }),
    mendarat: (v) => burst(0.16, { freq: 260, volume: 0.6 * v }),
    pintu: (v) => { burst(0.07, { freq: 1600, volume: 0.2 * v }); burst(0.14, { freq: 220, volume: 0.55 * v, delay: 0.09 }); },
    starter: (v) => { for (let i = 0; i < 4; i++) tone(70 + i * 12, 0.08, { type: 'sawtooth', volume: 0.12 * v, delay: i * 0.09 }); },
    tabrak: (v) => { burst(0.3, { freq: 500, volume: 0.8 * v }); tone(90, 0.22, { to: 40, volume: 0.3 * v }); },
    decit: (v) => burst(0.06, { freq: 2600, type: 'bandpass', q: 9, volume: 0.14 * v }),
    klakson: (v) => { for (const f of [392, 494]) tone(f, 0.45, { type: 'square', volume: 0.09 * v }); },
    'klakson-motor': (v) => { tone(640, 0.13, { type: 'square', volume: 0.08 * v }); tone(640, 0.17, { type: 'square', volume: 0.08 * v, delay: 0.17 }); },
    klik: (v) => tone(900, 0.045, { to: 600, type: 'triangle', volume: 0.09 * v }),
    pesan: (v) => { tone(880, 0.09, { volume: 0.1 * v }); tone(1320, 0.14, { volume: 0.1 * v, delay: 0.08 }); },
    ambil: (v) => { tone(520, 0.12, { type: 'triangle', volume: 0.16 * v }); tone(780, 0.18, { type: 'triangle', volume: 0.16 * v, delay: 0.1 }); },
    uang: (v) => [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.22, { type: 'triangle', volume: 0.13 * v, delay: i * 0.07 })),
    makan: (v) => { for (let i = 0; i < 3; i++) burst(0.08, { freq: 1100, type: 'bandpass', volume: 0.3 * v, delay: i * 0.17 }); },
    borgol: (v) => { for (const d of [0, 0.11, 0.19]) burst(0.045, { freq: 3400, type: 'bandpass', q: 6, volume: 0.5 * v, delay: d }); },
    gagal: (v) => tone(220, 0.22, { to: 150, type: 'sawtooth', volume: 0.1 * v }),
  };

  function start() {
    if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = on ? 1 : 0;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Mesin: dua gelombang sedikit sumbang, disaring.
    const out = gain(0), cut = filter('lowpass', 400, out);
    const oscs = ['sawtooth', 'square'].map((type) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = 50; o.connect(cut); o.start(); return o; });
    engine = { out, cut, oscs };
    traffic = loop(330, 'lowpass');
    city = loop(180, 'lowpass');
    for (const file of files) file.then((got) => got && ctx.decodeAudioData(got[1]).then((b) => { buffers[got[0]] = b; }).catch(() => {}));
    // Sirene: nada dua tingkat yang berayun.
    const horn = gain(0), tone1 = ctx.createOscillator(), sweep = ctx.createOscillator(), depth = ctx.createGain();
    tone1.type = 'sawtooth';
    tone1.frequency.value = 760;
    sweep.frequency.value = 0.55;
    depth.gain.value = 230;
    sweep.connect(depth);
    depth.connect(tone1.frequency);
    tone1.connect(filter('lowpass', 2200, horn));
    tone1.start();
    sweep.start();
    siren = horn;
  }
  // Perangkat hanya mengizinkan suara setelah disentuh.
  addEventListener('pointerdown', start);
  addEventListener('keydown', start);
  addEventListener('click', (e) => { if (e.target.closest?.('button')) api.play('klik'); });
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  const api = {
    get on() { return on; },
    set on(value) {
      on = value;
      try { localStorage.setItem('asterra-suara', on ? 'nyala' : 'mati'); } catch { /* tidak tersimpan */ }
      if (master) master.gain.value = on ? 1 : 0;
    },
    play(name, volume = 1) {
      if (ctx?.state !== 'running' || !on) return;
      if (buffers[name]) {
        if (volume < 0.3 && buffers.distant && !name.startsWith('reload')) sample('distant', volume * 2);
        else sample(name, volume * 0.8);
      } else SOUNDS[name]?.(volume);
    },
    // Dipanggil tiap frame: mesin, lalu lintas, dan suasana kota.
    frame(dt, { kind, speed, traffic: near, siren: police = 0 }, hour) {
      if (ctx?.state !== 'running' || !on) return;
      const t = ctx.currentTime;
      const gear = speed < 0.5 ? 0 : (speed % 7) / 7;
      const base = kind === 'motor' ? 68 : 42;
      const pitch = base + speed * (kind === 'motor' ? 4.2 : 2.6) + gear * 18;
      engine.oscs[0].frequency.setTargetAtTime(pitch, t, 0.06);
      engine.oscs[1].frequency.setTargetAtTime(pitch * 0.503, t, 0.06);
      engine.cut.frequency.setTargetAtTime(280 + speed * 45, t, 0.1);
      engine.out.gain.setTargetAtTime(kind ? 0.07 + Math.min(0.06, speed * 0.004) : 0, t, 0.12);
      traffic.gain.setTargetAtTime(near * 0.28, t, 0.2);
      city.gain.setTargetAtTime(0.05, t, 0.5);
      siren.gain.setTargetAtTime(police * police * 0.11, t, 0.15);
      chirp -= dt;
      if (chirp > 0) return;
      const day = hour > 5.5 && hour < 18;
      chirp = day ? 3 + Math.random() * 5 : 0.9 + Math.random();
      if (day) for (let i = 0; i < 3; i++) tone(2400 + Math.random() * 900, 0.09, { to: 3300 + Math.random() * 600, volume: 0.025, delay: i * 0.13 });
      else for (let i = 0; i < 6; i++) tone(4200, 0.035, { volume: 0.014, delay: i * 0.055 });
    },
  };
  return api;
}
