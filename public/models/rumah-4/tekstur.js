// Tekstur & material Rumah 4 (basis Rumah 3 + travertin, marmer Carrara, onyx, emas, perunggu, kristal)
// - tekstur scan CC0 (Poly Haven, disalin dari RumahA/textures_pbr) dimuat dari ./textures
// - granit lantai, panel marmer fasad, dan papan nama gerbang dibuat di canvas (prosedural)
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
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// granit 60x60 (canvas = 2x2 ubin = 1,2 m): bintik halus krem-abu, nat tipis
function granit(base = [222, 216, 205]) {
  const r = rng(7);
  const draw = (g, w, h) => {
    const img = g.createImageData(w, h), d = img.data;
    for (let i = 0; i < w * h; i++) {
      const n = r(), k = n < 0.03 ? -60 : n < 0.12 ? -22 : n > 0.97 ? 18 : (r() - 0.5) * 10;
      d[i * 4] = base[0] + k; d[i * 4 + 1] = base[1] + k; d[i * 4 + 2] = base[2] + k * 1.1; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // awan warna lembut supaya tiap ubin sedikit beda
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '150,140,128' : '250,246,238'},0.05)`;
      g.beginPath(); g.arc(r() * w, r() * h, 20 + r() * 60, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(120,112,100,0.9)';
    for (const p of [0, w / 2]) { g.fillRect(p, 0, 2, h); g.fillRect(0, p, w, 2); }
  };
  const map = canvasTex(512, 512, draw);
  const rough = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2e2e2e'; g.fillRect(0, 0, w, h);            // mengilap
    g.fillStyle = '#b0b0b0'; for (const p of [0, w / 2]) { g.fillRect(p, 0, 2, h); g.fillRect(0, p, w, 2); }
  }, false);
  const normal = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, w, h);
    for (const p of [0, w / 2]) {                                    // nat cekung
      g.fillStyle = 'rgb(100,128,240)'; g.fillRect(p, 0, 1, h); g.fillStyle = 'rgb(156,128,240)'; g.fillRect(p + 1, 0, 1, h);
      g.fillStyle = 'rgb(128,156,240)'; g.fillRect(0, p, w, 1); g.fillStyle = 'rgb(128,100,240)'; g.fillRect(0, p + 1, w, 1);
    }
  }, false);
  return { map, rough, normal, period: 1.2 };
}

// panel marmer abu 60x120 di fasad lantai 1 (canvas = 1,2 x 2,4 m = 2 x 2 panel)
function marmer() {
  const r = rng(31);
  const map = canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = '#c9c9c6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '235,235,232' : '160,160,158'},0.08)`; g.beginPath(); g.arc(r() * w, r() * h, 30 + r() * 120, 0, 7); g.fill(); }
    // urat diagonal
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(${90 + r() * 50},${90 + r() * 50},${95 + r() * 50},${0.25 + r() * 0.45})`;
      g.lineWidth = 0.6 + r() * 2.4;
      let x = r() * w * 1.4 - w * 0.2, y = -20;
      g.beginPath(); g.moveTo(x, y);
      while (y < h + 20) { x += (r() - 0.35) * 26; y += 14 + r() * 26; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = 'rgba(110,110,108,0.85)';
    g.fillRect(0, 0, w, 2); g.fillRect(0, h / 2, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(w / 2, 0, 2, h);
  });
  map.repeat.set(1 / 1.2, 1 / 2.4);
  return map;
}


// travertin krem 60x30 (fasad pagar depan & pilar): blok bersusun, urat horizontal, lubang pori kecil (canvas = 1,2 x 1,2 m)
function travertin() {
  const r = rng(17);
  const map = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#d8c39b'; g.fillRect(0, 0, w, h);
    const bw = w / 2, bh = h / 4;
    for (let row = 0; row < 4; row++) for (let c = -1; c < 3; c++) {
      const x = c * bw + (row % 2 ? bw / 2 : 0), y = row * bh;
      const k = 0.88 + r() * 0.24;
      g.fillStyle = `rgb(${216 * k | 0},${195 * k | 0},${155 * k | 0})`; g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
      for (let i = 0; i < 7; i++) {   // urat horizontal bergelombang
        g.strokeStyle = `rgba(${150 + r() * 40},${120 + r() * 30},${80 + r() * 30},${0.15 + r() * 0.3})`; g.lineWidth = 0.6 + r() * 2.2;
        const yy = y + 4 + r() * (bh - 8); g.beginPath(); g.moveTo(x, yy);
        for (let xx = x; xx < x + bw; xx += 14) g.lineTo(xx, yy + (r() - 0.5) * 5);
        g.stroke();
      }
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(110,85,55,${0.2 + r() * 0.3})`; g.beginPath(); g.ellipse(x + r() * bw, y + r() * bh, 1 + r() * 2.5, 0.6 + r(), 0, 0, 7); g.fill(); }
    }
    g.fillStyle = 'rgba(90,72,50,0.9)';
    for (let row = 0; row <= 4; row++) g.fillRect(0, row * bh - 1, w, 2);
    for (let row = 0; row < 4; row++) for (let c = -1; c < 3; c++) g.fillRect(c * bw + (row % 2 ? bw / 2 : 0) - 1, row * bh, 2, bh);
  });
  map.repeat.set(1 / 1.2, 1 / 1.2);
  return map;
}
// marmer lantai 120x120 (canvas = 1 ubin 1,2 m): dasar putih, urat abu bercabang (Carrara)
function marmerLantai(base = [240, 239, 236], vein = [120, 122, 128], seed = 5, nvein = 9) {
  const r = rng(seed);
  const draw = (g, w, h) => {
    g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '190,192,196'},0.06)`; g.beginPath(); g.arc(r() * w, r() * h, 30 + r() * 110, 0, 7); g.fill(); }
    const branch = (x, y, a, len, wd, depth) => {
      g.strokeStyle = `rgba(${vein},${0.25 + r() * 0.45})`; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y);
      let px = x, py = y;
      for (let s = 0; s < len; s += 10) { a += (r() - 0.5) * 0.55; px += Math.cos(a) * 10; py += Math.sin(a) * 10; g.lineTo(px, py); if (depth < 2 && r() < 0.06) branch(px, py, a + (r() - 0.5) * 1.6, len * 0.4, wd * 0.5, depth + 1); }
      g.stroke();
    };
    for (let i = 0; i < nvein; i++) branch(r() * w, r() < 0.5 ? -10 : h * r(), Math.PI / 2 + (r() - 0.5) * 1.1, 360 + r() * 300, 0.8 + r() * 2.6, 0);
    g.fillStyle = 'rgba(150,150,150,0.55)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);   // nat tipis
  };
  const map = canvasTex(1024, 1024, draw);
  const rough = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#262626'; g.fillRect(0, 0, w, h); }, false);   // sangat mengilap
  return { map, rough, period: 1.2 };
}
// onyx abu-cokelat berurat vertikal (panel dinding KM utama; canvas = 1,2 x 2,4 m)
function onyx() {
  const r = rng(53);
  const map = canvasTex(512, 1024, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#6f6a60'); gr.addColorStop(0.5, '#8a8478'); gr.addColorStop(1, '#5d5950');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {   // pita vertikal cokelat/abu/krem
      const x = r() * w, wd = 3 + r() * 26, tone = r();
      g.fillStyle = tone < 0.4 ? `rgba(40,36,30,${0.1 + r() * 0.3})` : tone < 0.75 ? `rgba(200,188,160,${0.08 + r() * 0.22})` : `rgba(120,100,70,${0.1 + r() * 0.25})`;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 40) g.lineTo(x + Math.sin(y * 0.01 + i) * 14 + (r() - 0.5) * 6, y);
      for (let y = h; y >= 0; y -= 40) g.lineTo(x + wd + Math.sin(y * 0.01 + i) * 14 + (r() - 0.5) * 6, y);
      g.fill();
    }
    g.fillStyle = 'rgba(30,26,20,0.8)'; g.fillRect(0, h / 2 - 1, w, 2); g.fillRect(w / 2 - 1, 0, 2, h);   // nat panel
  });
  map.repeat.set(1 / 1.2, 1 / 2.4);
  return map;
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
  std('Marmer', { color: '#ffffff', roughness: 0.35, map: marmer() });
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
  std('Travertine', { color: '#ffffff', roughness: 0.75, map: travertin() });
  const ml = marmerLantai();
  std('Lantai_Marmer', { color: '#ffffff', map: scaled(ml.map, ml.period), roughnessMap: scaled(ml.rough, ml.period), roughness: 1, metalness: 0 });
  M.Lantai_Marmer.userData.periode = ml.period;
  const mg = granit([214, 196, 168]);   // keramik garasi krem 60x60
  std('Lantai_Garasi', { color: '#ffffff', map: scaled(mg.map, mg.period), roughnessMap: scaled(mg.rough, mg.period), normalMap: scaled(mg.normal, mg.period), roughness: 1 });
  M.Lantai_Garasi.userData.periode = mg.period;
  const mo = marmerLantai([196, 180, 158], [90, 80, 66], 12, 6);   // lantai KM utama: marmer beige berurat cokelat
  std('Lantai_Onyx', { color: '#ffffff', map: scaled(mo.map, mo.period), roughnessMap: scaled(mo.rough, mo.period), roughness: 1 });
  M.Lantai_Onyx.userData.periode = mo.period;
  std('Dinding_Onyx', { color: '#ffffff', roughness: 0.15, metalness: 0.05, map: onyx() });
  std('Dinding_Garasi', { color: '#e8e4da', roughness: 0.95, ...plester() });
  std('Marmer_Carrara', { color: '#ffffff', roughness: 0.12, map: scaled(marmerLantai([244, 244, 242], [110, 112, 118], 88, 5).map, 0.6) });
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
  const gr = granit();
  std('Lantai_Granit', { color: '#ffffff', map: scaled(gr.map, gr.period), roughnessMap: scaled(gr.rough, gr.period), normalMap: scaled(gr.normal, gr.period), roughness: 1 });
  M.Lantai_Granit.userData.periode = gr.period;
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
