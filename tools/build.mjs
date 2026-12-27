// Bundel game ke www/ untuk APK: semua pustaka dan font ikut di dalam aplikasi.
import { build } from 'esbuild';
import { rmSync, mkdirSync, cpSync, readFileSync, writeFileSync } from 'node:fs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www/fonts', { recursive: true });
await build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: true, outfile: 'www/src/main.js', target: 'chrome90' });
cpSync('style.css', 'www/style.css');
cpSync('assets', 'www/assets', { recursive: true });

let fonts = '';
for (const [slug, family, weights] of [['barlow', 'Barlow', [400, 500, 600]], ['barlow-semi-condensed', 'Barlow Semi Condensed', [600, 700]]]) {
  for (const w of weights) {
    const file = `${slug}-latin-${w}-normal.woff2`;
    cpSync(`node_modules/@fontsource/${slug}/files/${file}`, `www/fonts/${file}`);
    fonts += `@font-face{font-family:'${family}';font-weight:${w};font-display:swap;src:url(./${file}) format('woff2')}\n`;
  }
}
writeFileSync('www/fonts/fonts.css', fonts);

const html = readFileSync('index.html', 'utf8');
const out = html
  .replace(/\s*<link rel="preconnect"[^>]*>/, '')
  .replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis[^>]*>/, '<link rel="stylesheet" href="./fonts/fonts.css">')
  .replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
if (/https:\/\/(cdn|esm|fonts)/.test(out)) throw new Error('Masih ada aset dari internet di index.html');
writeFileSync('www/index.html', out);
console.log('www/ siap');
