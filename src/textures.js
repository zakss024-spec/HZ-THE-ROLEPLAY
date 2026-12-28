// Tekstur digambar lewat canvas, jadi tidak perlu file gambar.
import * as THREE from 'three';

function make(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function speckle(g, size, count, colors, max = 2) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[i % colors.length];
    g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * max, 1 + Math.random() * max);
  }
}

const fill = (g, color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

export const asphalt = () => make(256, (g, s) => {
  fill(g, '#45484a', 0, 0, s, s);
  speckle(g, s, 5000, ['#35383a', '#56595b', '#4d5052', '#2f3133']);
});

export const pavement = () => make(256, (g, s) => {
  fill(g, '#97958d', 0, 0, s, s);
  speckle(g, s, 2500, ['#8a8880', '#a3a199', '#7f7d76']);
  g.strokeStyle = '#6c6a64';
  g.lineWidth = 3;
  for (let i = 0; i <= s; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
  }
});

export const grass = () => make(256, (g, s) => {
  fill(g, '#66744f', 0, 0, s, s);
  speckle(g, s, 6000, ['#55663f', '#778659', '#5e6d47', '#82895f'], 3);
});

export const bark = () => make(128, (g, s) => {
  fill(g, '#665341', 0, 0, s, s);
  for (let i = 0; i < 90; i++) fill(g, i % 2 ? '#4c3d2f' : '#77624d', Math.random() * s, Math.random() * s, 2 + Math.random() * 3, 14 + Math.random() * 30);
});

export const leaves = () => make(256, (g, s) => {
  fill(g, '#50664a', 0, 0, s, s);
  const colors = ['#3f533b', '#61795a', '#72875f', '#465b40'];
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = colors[i % colors.length];
    g.beginPath();
    g.ellipse(Math.random() * s, Math.random() * s, 7, 3.5, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
});

export const fabric = () => make(128, (g, s) => {
  fill(g, '#e6e6e6', 0, 0, s, s);
  for (let i = 0; i < s; i += 4) { fill(g, 'rgba(0,0,0,.10)', i, 0, 1, s); fill(g, 'rgba(0,0,0,.07)', 0, i, s, 1); }
  speckle(g, s, 500, ['rgba(0,0,0,.14)', 'rgba(255,255,255,.3)']);
});

export const roof = () => make(128, (g, s) => {
  fill(g, '#6b6964', 0, 0, s, s);
  speckle(g, s, 1500, ['#5c5a56', '#7a7872'], 3);
});

// Satu petak = satu jendela di satu lantai. style 0: plester, 1: bata.
export const facade = (wall, style) => make(256, (g, s) => {
  fill(g, wall, 0, 0, s, s);
  if (style === 1) {
    for (let y = 0; y < s; y += 16) {
      for (let x = (y / 16) % 2 ? -16 : 0; x < s; x += 32) {
        fill(g, Math.random() > 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.06)', x + 1, y + 1, 30, 14);
      }
      fill(g, 'rgba(230,225,210,.35)', 0, y, s, 1.5);
    }
  } else {
    speckle(g, s, 3000, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.08)'], 3);
  }
  fill(g, 'rgba(0,0,0,.22)', 0, s - 14, s, 14);          // garis lantai
  fill(g, '#cfc9bb', 56, 50, 144, 150);                  // kusen
  const glass = g.createLinearGradient(64, 58, 192, 192);
  glass.addColorStop(0, '#76909c');
  glass.addColorStop(0.5, '#3b4d57');
  glass.addColorStop(1, '#2b3940');
  fill(g, glass, 66, 60, 124, 130);
  fill(g, '#cfc9bb', 124, 60, 8, 130);
  fill(g, '#cfc9bb', 66, 104, 124, 6);
  fill(g, '#aaa393', 46, 200, 164, 14);                  // ambang
  fill(g, 'rgba(0,0,0,.25)', 46, 214, 164, 8);
});

// Jendela yang menyala di malam hari: 4x4 jendela, sebagian gelap.
export const lights = () => make(256, (g, s) => {
  fill(g, '#000', 0, 0, s, s);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      if (Math.random() > 0.4) continue;
      const color = Math.random() > 0.25 ? '#ffc36b' : '#cfe2ff';
      fill(g, color, col * 64 + 17, row * 64 + 15, 30, 32);
    }
  }
});
