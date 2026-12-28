// Siang-malam. Satu hari game = 24 menit nyata, dihitung dari jam sehingga sama untuk semua pemain.
import * as THREE from 'three';

export const gameHour = () => (Date.now() / 60000) % 24;
const ramp = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);
const mix = (night, day, d) => new THREE.Color(night).lerp(new THREE.Color(day), d);

export function createDayNight(scene, { sun, city, sky }) {
  let next = 0;
  return function update(dt) {
    next -= dt;
    if (next > 0) return;
    next = 0.5;
    const h = gameHour();
    const day = ramp(5, 7, h) * (1 - ramp(17, 19, h));
    const dusk = Math.max(0, 1 - Math.abs(h - 6) / 1.2) + Math.max(0, 1 - Math.abs(h - 18) / 1.2);
    const night = 1 - day;

    sun.intensity = 0.5 + 1.9 * day;
    sun.color.copy(mix(0x8fa6d6, 0xffdfb4, day)).lerp(new THREE.Color(0xff9a5c), dusk * 0.6);
    city.hemi.intensity = 0.8 + 0.2 * day;
    scene.environmentIntensity = 0.14 + 0.31 * day;
    scene.fog.color.copy(mix(0x1b2333, 0xb9c1c0, day)).lerp(new THREE.Color(0xc9967a), dusk * 0.35);
    sky.tint(mix(0x2a3452, 0xffffff, day).lerp(new THREE.Color(0xffc2a0), dusk * 0.5));
    for (const m of city.windows) m.emissiveIntensity = night * 0.7;
    city.lampHeads.emissiveIntensity = night * 1.4;
    city.pools.opacity = night * 0.55;
    city.pools.visible = night > 0.02;
  };
}
