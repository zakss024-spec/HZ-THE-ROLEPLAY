// Sumber tunggal logo ASTERRA ROLEPLAY. Jalankan: node tools/brand.mjs
// Simbol: huruf A yang sekaligus jalan menuju satu titik. Puncaknya terlepas sebagai
// bintang penunjuk arah (aster), garis marka di tengahnya menapak tanah (terra).
import { writeFileSync, mkdirSync } from 'node:fs';

export const COLORS = { green: '#1c5743', yellow: '#e8b62c', ink: '#17191b', paper: '#ecebe4' };
const { green, yellow, ink, paper } = COLORS;

export const mark = (legs = paper, accent = yellow) => `
<path fill="${legs}" d="M37.7 32H62.3L92 90H73L50 42L27 90H8Z"/>
<path fill="${accent}" d="M50 8L60.2 28H39.8ZM48 57H52L52.9 66H47.1ZM46.6 72H53.4L55.5 90H44.5Z"/>`;

// Huruf buatan sendiri: tinggi 70, lebar 48, sudut dipotong seperti plat kendaraan.
const GLYPHS = {
  A: 'M6 70V22L22 6H26L42 22V70M6 45H42',
  S: 'M44 6H14L6 14V27L14 35H34L42 43V56L34 64H4',
  T: 'M0 6H48M24 6V70',
  E: 'M44 6H6V64H44M6 35H38',
  R: 'M6 70V6H34L42 14V29L34 37H6M24 37L41 64V70',
  O: 'M15 6H33L42 15V55L33 64H15L6 55V15Z',
  L: 'M6 0V64H44',
  P: 'M6 70V6H34L42 14V31L34 39H6',
  Y: 'M6 0V10L24 36L42 10V0M24 36V70',
};
const word = (text, gap, color, width) => [...text].map((c, i) =>
  `<path transform="translate(${i * (48 + gap)} 0)" d="${GLYPHS[c]}" fill="none" stroke="${color}" stroke-width="${width}" stroke-miterlimit="6"/>`).join('');
const wordWidth = (text, gap) => text.length * 48 + (text.length - 1) * gap;

const svg = (w, h, body, label = 'ASTERRA ROLEPLAY') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>\n`;

// ASTERRA besar, ROLEPLAY renggang tepat selebar kata di atasnya.
export const wordmark = (main = paper, sub = yellow) => {
  const top = wordWidth('ASTERRA', 14);           // 420
  const scale = 0.42;
  const gap = (top / scale - 8 * 48) / 7;
  return { w: top, h: 112, body: `${word('ASTERRA', 14, main, 12)}<g transform="translate(0 82) scale(${scale})">${word('ROLEPLAY', gap, sub, 13)}</g>` };
};

export const icon = (radius = 22) => svg(100, 100, `<rect width="100" height="100" rx="${radius}" fill="${green}"/><g transform="translate(13 12.5) scale(.74)">${mark()}</g>`);
export const emblem = (legs, accent) => svg(100, 100, mark(legs, accent));
export const lockup = () => {
  const t = wordmark();
  return svg(580, 120, `<g transform="scale(1.2)">${mark()}</g><g transform="translate(148 4)">${t.body}</g>`);
};

mkdirSync('assets/brand', { recursive: true });
const t = wordmark();
writeFileSync('assets/brand/mark.svg', emblem());
writeFileSync('assets/brand/mark-mono.svg', emblem('#ffffff', '#ffffff'));
writeFileSync('assets/brand/app-icon.svg', icon());
writeFileSync('assets/brand/wordmark.svg', svg(t.w, t.h, t.body));
writeFileSync('assets/brand/lockup.svg', lockup());

// ----- PNG dan sumber daya Android -----
const { default: sharp } = await import('sharp');
const png = (source, size, file) => sharp(Buffer.from(source), { density: 72 * size / 100 * 2 }).resize(size, size).png().toFile(file);
const sized = (source, size) => source.replace('<svg ', `<svg width="${size}" height="${size}" `);
for (const s of [180, 192, 512]) await png(sized(icon(s === 180 ? 0 : 22), s), s, `assets/brand/app-icon-${s}.png`);

const res = 'android/app/src/main/res';
const round = icon(50);
for (const [dir, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  await png(sized(icon(), s), s, `${res}/mipmap-${dir}/ic_launcher.png`);
  await png(sized(round, s), s, `${res}/mipmap-${dir}/ic_launcher_round.png`);
}

// Vektor untuk ikon adaptif dan splash: simbol pas di dalam lingkaran aman.
const vector = (legs, accent) => {
  const [a, b] = [...mark(legs, accent).matchAll(/d="([^"]+)"/g)].map((m) => m[1]);
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Dibuat oleh tools/brand.mjs -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:scaleX="0.55" android:scaleY="0.55" android:translateX="26.5" android:translateY="27">
        <path android:fillColor="${legs}" android:pathData="${a}" />
        <path android:fillColor="${accent}" android:pathData="${b}" />
    </group>
</vector>
`;
};
writeFileSync(`${res}/drawable/ic_asterra_mark.xml`, vector(paper, yellow));
writeFileSync(`${res}/drawable/ic_asterra_mono.xml`, vector('#ffffff', '#ffffff'));

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/asterra_green" />
    <foreground android:drawable="@drawable/ic_asterra_mark" />
    <monochrome android:drawable="@drawable/ic_asterra_mono" />
</adaptive-icon>
`;
writeFileSync(`${res}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
writeFileSync(`${res}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);
writeFileSync(`${res}/values/colors.xml`, `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="asterra_green">${green}</color>
    <color name="colorPrimary">${green}</color>
    <color name="colorPrimaryDark">${ink}</color>
    <color name="colorAccent">${yellow}</color>
</resources>
`);
console.log('Aset brand selesai');
