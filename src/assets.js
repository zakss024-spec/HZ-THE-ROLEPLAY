// Semua model 3D dimuat sekali di awal, sebelum kota dibangun.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const CIVILIANS = ['m_santai', 'm_hoodie', 'm_jas', 'm_pekerja', 'm_petani', 'm_petualang', 'm_punk', 'm_pantai',
  'f_santai', 'f_formal', 'f_jas', 'f_pekerja', 'f_petualang', 'f_punk'];
export const GUNS = ['pistol', 'smg', 'rifle', 'shotgun'];
export const library = { people: {}, anims: {}, kits: {}, guns: {} };

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = [
    ...[...CIVILIANS, 'm_swat', 'f_tentara'].map((id) => ['people', id, `people/${id}`]),
    ...['m', 'f'].map((id) => ['anims', id, `people/anim-${id}`]),
    ...['mobil', 'gedung', 'rumah', 'benda'].map((id) => ['kits', id, `kit/${id}`]),
    ...GUNS.map((id) => ['guns', id, `weapons/${id}`]),
  ];
  let done = 0;
  await Promise.all(files.map(async ([group, id, path]) => {
    library[group][id] = await loader.loadAsync(`./assets/${path}.glb`);
    onProgress?.(++done / files.length);
  }));
}

// Salinan satu model dari paket (nama = nama file asalnya).
export function fromKit(kit, name) {
  const node = library.kits[kit].scene.children.find((c) => c.name === name);
  if (!node) throw new Error(`Model ${kit}/${name} tidak ada`);
  return node.clone();
}
