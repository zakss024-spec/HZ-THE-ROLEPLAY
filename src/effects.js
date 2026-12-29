// Kilatan moncong, jejak peluru, dan percikan. Semua dibuat sekali lalu dipakai ulang.
import * as THREE from 'three';

export function createEffects(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,220,1)');
  glow.addColorStop(0.35, 'rgba(255,180,60,.85)');
  glow.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;

  const live = [];
  const pool = (count, make) => {
    const items = Array.from({ length: count }, () => { const o = make(); o.visible = false; scene.add(o); return o; });
    let i = 0;
    return () => items[i++ % count];
  };
  const flash = pool(6, () => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  const spark = pool(8, () => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })));
  const tracer = pool(8, () => new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.8 })));
  const light = new THREE.PointLight(0xffb060, 0, 14, 2);
  scene.add(light);
  const show = (o, seconds) => { o.visible = true; live.push({ o, left: seconds }); };

  return {
    shot(from, to) {
      const f = flash();
      f.position.copy(from);
      f.scale.setScalar(0.45 + Math.random() * 0.2);
      show(f, 0.05);
      light.position.copy(from);
      light.intensity = 14;
      const line = tracer();
      const p = line.geometry.attributes.position;
      p.setXYZ(0, from.x, from.y, from.z);
      p.setXYZ(1, to.x, to.y, to.z);
      p.needsUpdate = true;
      line.geometry.computeBoundingSphere();
      show(line, 0.05);
      const s = spark();
      s.position.copy(to);
      s.scale.setScalar(0.3);
      show(s, 0.08);
    },
    update(dt) {
      light.intensity = Math.max(0, light.intensity - dt * 220);
      for (let i = live.length - 1; i >= 0; i--) {
        if ((live[i].left -= dt) <= 0) { live[i].o.visible = false; live.splice(i, 1); }
      }
    },
  };
}
