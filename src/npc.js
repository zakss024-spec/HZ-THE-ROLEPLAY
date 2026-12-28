// Warga dan lalu lintas. Hanya hiasan lokal: tidak dikirim lewat jaringan.
import { createCharacter, animateCharacter, createCar, animateVehicle } from './models.js';

const LANE = 1.7, END = 96;
// [sumbu, posisi jalan, arah, titik awal]. Beberapa lewat di depan titik muncul pemain.
const ROUTES = [['z', 0, 1, -55], ['z', 0, -1, 45], ['x', 0, 1, -35], ['x', 0, -1, 60], ['z', 32, 1, -10], ['z', -32, -1, 30], ['x', 32, 1, 15], ['x', -32, -1, -5]];
const PAINT = [0x4b5a66, 0x7d6b52, 0x5f6f5a, 0x8b8d8a, 0x6d4650, 0x3f4a5c, 0x84704a, 0x56606b];
const BLOCKS = [[-16, 16], [16, -16], [-16, -16], [16, 16], [48, 16], [-48, -16], [16, 48], [-16, -48], [-16, 16], [16, -16], [-16, -16], [16, 16]];
const HALF = 10.5, LOOP = HALF * 8;

// Titik pada keliling trotoar, plus arah hadapnya.
function onLoop(s) {
  const side = Math.floor(s / (HALF * 2)), t = (s % (HALF * 2)) - HALF;
  return [[t, -HALF, Math.PI / 2], [HALF, t, 0], [-t, HALF, -Math.PI / 2], [-HALF, -t, Math.PI]][side];
}

export function createNpcs(scene) {
  const cars = ROUTES.map(([axis, road, dir, at], i) => {
    const mesh = createCar(PAINT[i]);
    scene.add(mesh);
    return { axis, road, dir, at, mesh, speed: 0, cruise: 6 + (i % 3), stuck: 0, pass: 0 };
  });
  const walkers = BLOCKS.map(([cx, cz], i) => {
    const c = createCharacter({ shirt: (i + 1) % 6, pants: i % 5, hair: (i * 2) % 5 });
    c.group.traverse((o) => { o.castShadow = false; });
    scene.add(c.group);
    return { c, cx, cz, s: (i * 23) % LOOP, dir: i % 2 ? -1 : 1, pace: 1.1 + (i % 4) * 0.15, speed: 0 };
  });

  const place = (car) => {
    const lane = car.dir * LANE;
    if (car.axis === 'z') car.mesh.position.set(car.road + lane, 0, car.at);
    else car.mesh.position.set(car.at, 0, car.road - lane);
    car.mesh.rotation.y = car.axis === 'z' ? (car.dir > 0 ? 0 : Math.PI) : (car.dir * Math.PI) / 2;
  };
  cars.forEach(place);

  // Ada sesuatu di jalur depan mobil?
  const ahead = (car, p, reach) => {
    const h = car.mesh.rotation.y, dx = p.x - car.mesh.position.x, dz = p.z - car.mesh.position.z;
    const front = dx * Math.sin(h) + dz * Math.cos(h), side = Math.abs(dx * Math.cos(h) - dz * Math.sin(h));
    return front > 0 && front < reach && side < 1.9;
  };

  return {
    update(dt, eye, people) {
      for (const car of cars) {
        car.pass = Math.max(0, car.pass - dt);
        const person = people.some((p) => ahead(car, p, 7));
        car.honk = person && car.speed > 2.5;   // klakson sekali saat terpaksa mengerem
        const queue = !car.pass && cars.some((o) => o !== car && ahead(car, o.mesh.position, 7));
        // Dua mobil bisa saling menunggu di perempatan: salah satunya jalan dulu.
        car.stuck = queue && car.speed < 0.3 ? car.stuck + dt : 0;
        if (car.stuck > 3) car.pass = 2.5;
        const want = person || queue ? 0 : car.cruise;
        car.speed += (want - car.speed) * (1 - Math.exp(-(want ? 1.5 : 6) * dt));
        car.at += car.speed * car.dir * dt;
        if (car.at * car.dir > END) car.dir *= -1;
        place(car);
        car.mesh.visible = car.mesh.position.distanceTo(eye) < 120;
        if (car.mesh.visible) animateVehicle(car.mesh, car.speed, 0, 0, dt);
      }
      for (const w of walkers) {
        const [x, z] = onLoop(w.s);
        const px = w.cx + x, pz = w.cz + z;
        const blocked = people.some((p) => Math.hypot(p.x - px, p.z - pz) < 1.3);
        w.speed = blocked ? 0 : w.pace;
        w.s = (w.s + w.speed * w.dir * dt + LOOP) % LOOP;
        const [nx, nz, face] = onLoop(w.s);
        const g = w.c.group;
        g.position.set(w.cx + nx, 0.05, w.cz + nz);
        const turn = face + (w.dir < 0 ? Math.PI : 0) - g.rotation.y;
        g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-8 * dt));
        g.visible = g.position.distanceTo(eye) < 55;
        if (g.visible) animateCharacter(w.c, w.speed, false, dt);
      }
    },
    cars: () => cars.map((c) => c.mesh),
    list: cars,
  };
}
