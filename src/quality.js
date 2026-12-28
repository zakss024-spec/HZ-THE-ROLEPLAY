// Kualitas grafik: otomatis turun kalau HP mulai patah-patah.
export function createQuality(renderer, fine) {
  const top = Math.min(devicePixelRatio, fine ? 1.6 : 1.35), low = Math.min(devicePixelRatio, 0.8);
  let mode = 'otomatis', ratio = top, frames = 0, time = 0, warmup = 3;
  try { mode = localStorage.getItem('asterra-grafik') || mode; } catch { /* pakai otomatis */ }
  const apply = (next, shadows) => {
    ratio = Math.max(low, Math.min(top, next));
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = shadows;
  };
  const reset = () => apply(mode === 'hemat' ? low : top, mode !== 'hemat');
  reset();
  return {
    get mode() { return mode; },
    set(next) {
      mode = next;
      try { localStorage.setItem('asterra-grafik', next); } catch { /* tidak tersimpan */ }
      reset();
    },
    tick(dt) {
      if (mode !== 'otomatis') return;
      if (warmup > 0) { warmup -= dt; return; }
      frames++; time += dt;
      if (time < 2) return;
      const ms = (time / frames) * 1000;
      frames = time = 0;
      const shadows = renderer.shadowMap.enabled;
      if (ms > 26) apply(ratio - 0.15, shadows && ratio > 1);
      else if (ms < 18 && ratio < top) apply(ratio + 0.1, true);
    },
  };
}
