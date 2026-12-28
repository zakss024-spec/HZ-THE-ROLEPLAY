// Peta kota penuh. Ketuk untuk memasang penanda tujuan.
import * as THREE from 'three';
import { LIMIT } from './world.js';

export function createBigMap({ canvas, game, base, getTarget }) {
  const g = canvas.getContext('2d');
  const span = (LIMIT + 10) * 2;
  canvas.width = canvas.height = base.width;
  const k = base.width / span;
  const at = (v) => (v + LIMIT + 10) * k;
  let waypoint = null;

  const marker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 14, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x6db7ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
  );
  marker.visible = false;
  game.scene.add(marker);

  const dot = (x, z, color, r) => { g.fillStyle = color; g.beginPath(); g.arc(at(x), at(z), r, 0, Math.PI * 2); g.fill(); };
  function draw() {
    const { pos } = game.info();
    g.drawImage(base, 0, 0);
    for (const o of game.others()) dot(o.x, o.z, '#ffffff', 6);
    const job = getTarget();
    if (job) dot(job.x, job.z, '#e8b62c', 10);
    if (waypoint) dot(waypoint.x, waypoint.z, '#6db7ff', 10);
    dot(pos.x, pos.z, '#17191b', 11);
    dot(pos.x, pos.z, '#e8b62c', 7);
  }
  function set(next) {
    waypoint = next;
    marker.visible = Boolean(next);
    if (next) marker.position.set(next.x, 7, next.z);
  }
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * span - LIMIT - 10, z = ((e.clientY - r.top) / r.height) * span - LIMIT - 10;
    set(waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < 10 ? null : { x, z });
    draw();
  });

  return {
    draw,
    clear: () => set(null),
    // Jarak ke penanda; penanda hilang begitu sampai.
    distance() {
      if (!waypoint) return null;
      const { pos } = game.info();
      const d = Math.hypot(pos.x - waypoint.x, pos.z - waypoint.z);
      if (d < 5) { set(null); return null; }
      return Math.round(d);
    },
    get target() { return waypoint; },
  };
}
