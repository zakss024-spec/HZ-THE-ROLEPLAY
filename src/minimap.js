// Peta kecil di pojok layar. Utara di atas.
import { colliders, places, LIMIT, ROADS } from './world.js';

const COLORS = { warung: '#c9654f', pos: '#6f9c66', polisi: '#c89a4a', rs: '#e06060', markas: '#8a9a55', masjid: '#5fbf96', pasar: '#d9895a', taman: '#7fae6a' };

export function createMinimap(canvas, game) {
  const size = 300;
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const scale = 2.2;       // piksel per meter

  const base = document.createElement('canvas');
  const span = (LIMIT + 10) * 2;
  base.width = base.height = span * scale;
  const b = base.getContext('2d');
  const at = (v) => (v + LIMIT + 10) * scale;
  b.fillStyle = '#59604f';
  b.fillRect(0, 0, base.width, base.height);
  b.fillStyle = '#c4c1b6';
  for (const r of ROADS) {
    b.fillRect(at(r - 4.5), 0, 9 * scale, base.height);
    b.fillRect(0, at(r - 4.5), base.width, 9 * scale);
  }
  b.fillStyle = '#3c4347';
  for (const c of colliders) b.fillRect(at(c.minX), at(c.minZ), (c.maxX - c.minX) * scale, (c.maxZ - c.minZ) * scale);
  for (const p of places) {
    b.fillStyle = COLORS[p.type];
    const size = p.name ? 22 : 12;
    b.fillRect(at(p.x) - size / 2, at(p.z) - size / 2, size, size);
  }
  // Peta besar: salinan yang sama ditambah nama tempat (peta kecil dibiarkan bersih).
  const named = document.createElement('canvas');
  named.width = base.width;
  named.height = base.height;
  const n = named.getContext('2d');
  n.drawImage(base, 0, 0);
  n.font = '700 30px sans-serif';
  n.textAlign = 'center';
  n.textBaseline = 'middle';
  n.lineWidth = 7;
  n.strokeStyle = '#17191b';
  n.fillStyle = '#f1ead8';
  for (const p of places) {
    if (!p.name) continue;
    n.strokeText(p.name, at(p.x), at(p.z) - 28);
    n.fillText(p.name, at(p.x), at(p.z) - 28);
  }

  function dot(x, z, me, color, r, clamp = false) {
    let px = size / 2 + (x - me.x) * scale, py = size / 2 + (z - me.z) * scale;
    if (clamp) {
      const dx = px - size / 2, dy = py - size / 2, d = Math.hypot(dx, dy), max = size / 2 - 12;
      if (d > max) { px = size / 2 + (dx / d) * max; py = size / 2 + (dy / d) * max; }
    }
    g.fillStyle = color;
    g.beginPath();
    g.arc(px, py, r, 0, Math.PI * 2);
    g.fill();
  }

  function draw(target, waypoint) {
    const { pos, heading } = game.info();
    g.fillStyle = '#59604f';
    g.fillRect(0, 0, size, size);
    g.drawImage(base, size / 2 - at(pos.x), size / 2 - at(pos.z));
    for (const v of game.vehicles()) dot(v.x, v.z, pos, v.kind === 'car' ? '#7b93ad' : '#d0a35a', 4);
    for (const o of game.others()) dot(o.x, o.z, pos, '#e8e8e8', 7);
    if (target) dot(target.x, target.z, pos, '#e8b62c', 11, true);
    if (waypoint) dot(waypoint.x, waypoint.z, pos, '#6db7ff', 10, true);
    g.save();
    g.translate(size / 2, size / 2);
    g.rotate(Math.PI - heading);
    g.fillStyle = '#e8b62c';
    g.strokeStyle = '#17191b';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -14); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
  draw.base = named;
  return draw;
}
