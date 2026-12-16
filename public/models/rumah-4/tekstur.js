// Tekstur & material Rumah 4 (basis Rumah 3 + travertin, marmer Carrara, onyx, emas, perunggu, kristal)
// - tekstur scan CC0 (Poly Haven, disalin dari RumahA/textures_pbr) dimuat dari ./textures
// - granit, marmer (abu, Carrara, krem), onyx, dan travertin: scan CC0 ambientCG di ./textures, dipilih
//   agar sesuai foto listing (Granite002A, Marble012, Marble019, Marble020, Onyx008, Travertine003)
// - papan nama gerbang dibuat di canvas karena berisi teks
// UV semua geometri dalam METER (lihat worldUV di rumah.js), jadi repeat = 1 / ukuran fisik tekstur.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = {};
// r169: salinan (clone) berbagi gambar tapi versinya sendiri -> ikut ditandai saat gambar selesai dimuat
const copies = new Map();
function load(path, srgb) {
  const key = path + srgb;
  if (!cache[key]) {
    const t = loader.load('textures/' + path, () => copies.get(t)?.forEach(c => (c.needsUpdate = true)));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    cache[key] = t;
  }
  return cache[key];
}
// salinan tekstur dengan skala sendiri (gambar tetap dibagi)
function scaled(t, period, rot = 0) {
  const c = t.clone();
  if (!t.image) c.version = 0;   // clone() menandai needsUpdate; gambar belum ada -> tunggu onLoad
  c.repeat.set(1 / period, 1 / period);
  if (rot) { c.center.set(0.5, 0.5); c.rotation = rot; }
  if (t.image) c.needsUpdate = true;
  else { if (!copies.has(t)) copies.set(t, []); copies.get(t).push(c); }
  return c;
}
function canvasTex(w, h, draw, srgb = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// relief ukir pada pilar gerbang (motif daun) dipakai textTex dengan glyph; tidak perlu fungsi khusus

// papan nama / teks (gerbang, nomor rumah)
export function textTex(lines, { w = 1024, h = 256, bg = '#1f2326', fg = '#e9e4d8', font = '600 120px "Plus Jakarta Sans", sans-serif' } = {}) {
  const t = canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
    const L = [].concat(lines);
    L.forEach((s, i) => g.fillText(s, w / 2, h * (i + 0.5) / L.length + 4));
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ------------------------------------------------------------ material
export function createMaterials() {
  const M = {};
  const std = (name, o) => (M[name] = new THREE.MeshStandardMaterial({ name: 'MAT_' + name, ...o }));
  const scan = (key, period, rot = 0, small = false) => {
    const s = small ? '_512' : '';
    return { map: scaled(load(`${key}/albedo${s}.jpg`, true), period, rot), normalMap: scaled(load(`${key}/normal${s}.jpg`), period, rot), roughnessMap: scaled(load(`${key}/rough${s}.jpg`), period, rot) };
  };
  // plester dinding: hanya normal + roughness (warna dari cat, bisa diganti)
  const plester = (period = 3) => ({ normalMap: scaled(load('Cat_Dinding_Luar/normal.jpg'), period), normalScale: new THREE.Vector2(0.6, 0.6) });

  // fasad
  std('Dinding_Luar', { color: '#ece3c4', roughness: 0.92, ...plester() });
  std('Putih', { color: '#f3f2ee', roughness: 0.85, ...plester() });
  std('Charcoal', { color: '#3d3e40', roughness: 0.8, ...plester() });
  std('Kayu_Fasad', { color: '#f4b08a', roughness: 1, ...scan('Kayu_Louver', 1.8, Math.PI / 2) });
  std('Marmer', { color: '#ffffff', roughness: 1, ...scan('Marmer_Abu', 1.2) });
  std('Alu_Hitam', { color: '#1d1e20', roughness: 0.38, metalness: 0.55 });
  std('Besi_Pagar', { color: '#2a2b2d', roughness: 0.55, metalness: 0.4 });
  M.Kaca = new THREE.MeshPhysicalMaterial({ name: 'MAT_Kaca', color: '#a7b9c0', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.3, envMapIntensity: 1.4 });
  M.Kaca_Buram = new THREE.MeshPhysicalMaterial({ name: 'MAT_Kaca_Buram', color: '#dfe6e8', roughness: 0.5, transparent: true, opacity: 0.75 });
  std('Beton', { color: '#d8d5cf', roughness: 1, ...scan('Beton', 2.0) });
  std('Beton_Halus', { color: '#bdbab3', roughness: 0.9, ...plester(2) });
  std('Rumput', { color: '#ffffff', roughness: 1, ...scan('Rumput', 2.5, 0, true) });
  std('Tanah', { color: '#5a4636', roughness: 1 });
  std('Roster', { color: '#e7e4dd', roughness: 0.9 });
  std('Atap_Membran', { color: '#8f8d88', roughness: 0.95 });


  // ---- khas Rumah 4
  std('Travertine', { color: '#ffffff', roughness: 1, ...scan('Travertin', 1.2) });
  std('Lantai_Marmer', { color: '#ffffff', roughness: 1, metalness: 0, ...scan('Marmer_Carrara', 1.2) });   // marmer putih berurat abu (foto)
  M.Lantai_Marmer.userData.periode = 1.2;
  std('Lantai_Garasi', { color: '#ffffff', roughness: 1, ...scan('Granit', 1.2) });   // lantai garasi granit
  M.Lantai_Garasi.userData.periode = 1.2;
  std('Lantai_Onyx', { color: '#ffffff', roughness: 1, ...scan('Marmer_Krem', 1.2) });   // lantai KM utama: marmer krem berurat cokelat (foto)
  M.Lantai_Onyx.userData.periode = 1.2;
  std('Dinding_Onyx', { color: '#ffffff', roughness: 1, metalness: 0.05, ...scan('Onyx', 1.2, Math.PI / 6) });   // pita urat dibuat tegak seperti foto
  std('Dinding_Garasi', { color: '#e8e4da', roughness: 0.95, ...plester() });
  std('Marmer_Carrara', { color: '#ffffff', roughness: 1, ...scan('Marmer_Carrara', 0.6) });
  std('Emas', { color: '#c9a24a', roughness: 0.28, metalness: 1 });
  std('Plafon_Emas', { color: '#f1e7cc', roughness: 0.9, emissive: '#c99b45', emissiveIntensity: 0.05 });
  std('Cermin_Perunggu', { color: '#7b6a58', roughness: 0.06, metalness: 1 });
  std('Kayu_Gerbang', { color: '#e0924f', roughness: 0.7, ...scan('Kayu_Louver', 1.8, Math.PI / 2) });
  std('Louver', { color: '#e2cba8', roughness: 0.6, ...scan('Kayu_Louver', 1.8, Math.PI / 2) });
  std('Kulit_Maroon', { color: '#3d1218', roughness: 0.42, metalness: 0.05 });
  M.Kristal = new THREE.MeshPhysicalMaterial({ name: 'MAT_Kristal', color: '#f4f8ff', roughness: 0.02, metalness: 0, transmission: 0.0, transparent: true, opacity: 0.8, envMapIntensity: 2.2 });
  std('Genteng_Atap', { color: '#8a4a3a', roughness: 1, ...scan('Genteng', 4.0, 0, true) });

  // dalam rumah
  std('Dinding_Dalam', { color: '#F6F5F1', roughness: 0.95, ...plester() });
  std('Plafon', { color: '#fbfaf7', roughness: 0.95, ...plester(3) });
  std('Lantai_Granit', { color: '#ffffff', roughness: 1, ...scan('Granit', 1.2) });
  M.Lantai_Granit.userData.periode = 1.2;
  std('Keramik_Abu', { color: '#ffffff', roughness: 1, ...scan('Keramik20_Abu', 1.8) });
  M.Keramik_Abu.userData.periode = 1.8;
  const km = { map: scaled(load('keramik_dinding_km_albedo.jpg', true), 0.6), normalMap: scaled(load('keramik_dinding_km_normal.jpg'), 0.6), roughnessMap: scaled(load('keramik_dinding_km_rough.jpg'), 0.6) };
  std('Keramik_Dinding', { color: '#e4e2de', roughness: 1, ...km });
  std('Kayu_Louver', { color: '#ffffff', roughness: 1, ...scan('Kayu_Louver', 1.8, Math.PI / 2) });   // oak: lantai kayu, furnitur
  M.Kayu_Louver.userData.periode = 1.8;
  std('Kayu_Pintu', { color: '#ffffff', roughness: 1, ...scan('Kayu_Pintu', 2.0, Math.PI / 2) });
  std('Kayu_Pintu_Depan', { color: '#c98a6a', roughness: 1, ...scan('Kayu_Pintu', 2.0, Math.PI / 2) });
  std('Kusen_Merah', { color: '#7a3b2a', roughness: 0.55, metalness: 0.2 });
  std('Pintu_Dalam', { color: '#efede8', roughness: 0.6 });
  std('Kain_Gorden', { color: '#ece6da', roughness: 1, side: THREE.DoubleSide, map: scaled(load('linen_albedo.jpg', true), 0.8), normalMap: scaled(load('linen_normal.jpg'), 0.8) });
  std('Porselen', { color: '#f4f3f0', roughness: 0.18 });
  std('Krom', { color: '#c9cbce', roughness: 0.15, metalness: 1 });
  std('Cermin', { color: '#e3e8ec', roughness: 0.02, metalness: 1 });
  std('Granit_Hitam', { color: '#242424', roughness: 0.25 });
  std('Kabinet_Putih', { color: '#e9e6df', roughness: 0.45 });
  std('Kabinet_Kayu', { color: '#ffffff', roughness: 1, ...scan('Kayu_Louver', 1.8) });
  std('Plastik_Putih', { color: '#f0f0ee', roughness: 0.4 });
  std('Lampu', { color: '#fffaf0', emissive: '#ffd9a8', emissiveIntensity: 1.5, roughness: 0.4 });
  std('Lampu_Teras', { color: '#fffaf0', emissive: '#ffd9a8', emissiveIntensity: 1.5, roughness: 0.4 });

  // lingkungan (tekstur 512 px, dilihat dari jauh)
  std('Aspal', { color: '#ffffff', roughness: 1, ...scan('Aspal', 3.0, 0, true) });
  std('Paving', { color: '#ffffff', roughness: 1, ...scan('Paving_Carport', 1.8, 0, true) });
  std('Genteng', { color: '#ffffff', roughness: 1, ...scan('Genteng', 4.0, 0, true) });
  std('Beton_Lingkungan', { color: '#cfccc6', roughness: 1, ...scan('Beton', 2.0, 0, true) });
  // nama material ini dibaca lingkungan.js rumah-1 untuk efek malam
  std('Lampu_Jalan_Emisi', { color: '#fff6e5', emissive: '#ffe2bd', emissiveIntensity: 0.15 });
  std('Lampu_Teras_Emisi', { color: '#fff6e5', emissive: '#ffd9a8', emissiveIntensity: 0.1 });
  std('Kaca_Tetangga_Lampu', { color: '#2b3338', roughness: 0.15, metalness: 0.3, emissive: '#ffcf96', emissiveIntensity: 0 });
  std('Kaca_Tetangga', { color: '#2b3338', roughness: 0.15, metalness: 0.3 });

  // kartu daun (pohon & semak); nama MAT_Kartu_* -> patchLeaf (goyang angin)
  for (const n of ['ketapang', 'mangga', 'palem', 'pucukmerah', 'tabebuya', 'bugenvil']) {
    const t = load(`daun_${n}.png`, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    M['Kartu_' + n] = new THREE.MeshStandardMaterial({ name: 'MAT_Kartu_' + n, map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
  }
  M.Batang = new THREE.MeshStandardMaterial({ name: 'MAT_Batang', color: '#5b4636', roughness: 1 });
  return M;
}
