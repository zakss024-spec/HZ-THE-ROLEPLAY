// Lapar dan haus. Disimpan di perangkat; uang jajan dipotong di server.
export const MENU = [
  { id: 'es_teh', name: 'Es teh', price: 3000, haus: 35 },
  { id: 'kopi', name: 'Kopi tubruk', price: 4000, haus: 20, lapar: 5 },
  { id: 'gorengan', name: 'Gorengan', price: 2000, lapar: 12 },
  { id: 'nasi_goreng', name: 'Nasi goreng', price: 15000, lapar: 60 },
];
const MINUTES = { lapar: 40, haus: 30 };   // dari penuh sampai habis

export function createNeeds({ bars }) {
  let user = null, value = { lapar: 100, haus: 100 }, since = 0;
  const key = () => `asterra-needs-${user}`;
  const clamp = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 100);
  const draw = () => {
    for (const k of Object.keys(MINUTES)) {
      bars[k].style.setProperty('--fill', `${value[k]}%`);
      bars[k].classList.toggle('low', value[k] < 20);
      bars[k].setAttribute('aria-valuenow', Math.round(value[k]));
    }
  };
  const save = () => { try { if (user) localStorage.setItem(key(), JSON.stringify(value)); } catch { /* penyimpanan penuh atau ditutup */ } };
  return {
    load(id) {
      user = id;
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(key())); } catch { /* mulai dari penuh */ }
      value = { lapar: clamp(saved?.lapar), haus: clamp(saved?.haus) };
      draw();
    },
    update(dt) {
      for (const k of Object.keys(MINUTES)) value[k] = clamp(value[k] - (100 / (MINUTES[k] * 60)) * dt);
      since += dt;
      if (since > 2) { since = 0; draw(); save(); }
    },
    consume(item) {
      for (const k of Object.keys(MINUTES)) value[k] = clamp(value[k] + (item[k] || 0));
      draw(); save();
    },
    get tired() { return value.lapar <= 0 || value.haus <= 0; },
  };
}
