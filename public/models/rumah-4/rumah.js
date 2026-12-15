// =====================================================================
// Rumah 4 — rumah mewah 2½ lantai, kavling 12 x 20 m (Green Valley, Citra Gran Cibubur)
// Dibangun prosedural di Three.js dari denah.json (SATU sumber data yang sama dipakai
// script Blender Rumah4/build_rumah4.py). Tampak depan, material, dan perabot utama
// mengikuti foto (public/images/rumah-4/). Denah & ukuran ruang = PROYEKSI (data dummy):
// foto hanya menunjukkan fasad, garasi, dapur, ruang tamu, void tangga, dan kamar mandi utama.
//
// Konvensi sama dengan Rumah A dan Rumah 3 (RumahA/README_RumahA.md):
//   1 unit = 1 m, origin = pojok depan-kiri kavling, fasad menghadap +Z, rumah memanjang ke -Z.
//   Data denah memakai (x, d): d = jarak dari batas depan kavling, z = -d.
//   GRP_*, SWAP_Lantai_/SWAP_Dinding_<Ruang>, PLAFON_<Ruang>, PINTU_* (origin di engsel),
//   LAMPU_<Ruang>_*, KACA*/KUSEN*, HOTSPOT_<Ruang>, CAM_<Nama>(_Target), LUAR_*, TANGGA_*, AMBANG_*.
// Beda dengan Rumah 3: lantai diberi indeks 0 (garasi & ruang tamu), 1, 2 (lantai ½ di depan saja).
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { textTex } from './tekstur.js';
import { semak } from './lingkungan.js';
import DENAH from './denah.js';

const T = DENAH.meta.tebal, h = T / 2;   // tebal dinding
export const LV = Object.fromEntries(Object.entries(DENAH.lantai).map(([k, v]) => [+k, v]));
export const ROOMS = DENAH.ruang;
export const OPENINGS = DENAH.bukaan;
const LB = DENAH.meta.lebar, DF = DENAH.meta.d_fasad, DB = DENAH.meta.d_belakang, D2 = DENAH.meta.d_lantai2_belakang;
const TOP = (r) => LV[r.tinggi ?? r.lt];   // lantai yang menentukan tinggi dinding & plafon (ruang void = lantai atasnya)

const areaOf = (r) => r.rects.reduce((s, [x0, x1, d0, d1]) => s + (x1 - x0) * (d1 - d0), 0) - (r.holes || []).reduce((s, [x0, x1, d0, d1]) => s + (x1 - x0) * (d1 - d0), 0);

// cek mandiri denah: ruang tidak bertumpuk, jumlah kamar & luas cocok dengan data listing
export function cekDenah() {
  const ok = [], m = DENAH.meta;
  for (const lt of [0, 1, 2]) {
    const rs = ROOMS.filter(r => r.lt === lt).flatMap(r => r.rects.map(q => ({ k: r.kode, q })));
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const [a, b] = [rs[i].q, rs[j].q];
      const ov = Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1e-6 && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 1e-6;
      console.assert(!ov, `ruang bertumpuk: ${rs[i].k} & ${rs[j].k}`); ok.push(!ov);
    }
  }
  const kt = ROOMS.filter(r => r.kt).length, km = ROOMS.filter(r => r.km).length;
  const art = ROOMS.filter(r => r.art).length, kmart = ROOMS.filter(r => r.kmart).length;
  console.assert(kt === m.kt && art === m.art, `kamar tidur ${kt}+${art}, data ${m.kt}+${m.art}`);
  console.assert(km === m.km && kmart === m.kmart, `kamar mandi ${km}+${kmart}, data ${m.km}+${m.kmart}`);
  // luas bangunan kotor: L0 + L1 penuh, L2 hanya di depan, ditambah teras & balkon
  const lb = 2 * LB * (DB - DF) + LB * (D2 - DF) + 5.5 * 4.4 + 3.4 * 1.0;
  console.assert(Math.abs(lb - m.luas_bangunan_listing) < 40, `luas bangunan ${lb.toFixed(1)} m², data ${m.luas_bangunan_listing} m²`);
  const bersih = ROOMS.reduce((s, r) => s + areaOf(r), 0);
  console.assert(bersih > 250 && bersih < lb, `luas bersih ${bersih.toFixed(1)} m²`);
  return { kt, art, km, kmart, lb, bersih, overlap: ok.includes(false) };
}


// ------------------------------------------------------------ geometri
function worldUV(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i), -p.getZ(i));
    else if (ax >= az) uv.setXY(i, -p.getZ(i) * Math.sign(n.getX(i)), p.getY(i));
    else uv.setXY(i, p.getX(i) * Math.sign(n.getZ(i)), p.getY(i));
  }
  return g;
}
function clean(g) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  return g;
}
export function merge(geos) {
  let gs = geos.map(clean);
  if (gs.some(g => !g.index)) gs = gs.map(g => (g.index ? g.toNonIndexed() : g));
  return gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
}

// kotak dari rentang denah -> geometri dunia (UV dalam meter)
function kotak(x0, x1, y0, y1, d0, d1) {
  return worldUV(new THREE.BoxGeometry(x1 - x0, y1 - y0, d1 - d0).translate((x0 + x1) / 2, (y0 + y1) / 2, -(d0 + d1) / 2));
}
function subtract(iv, a, b) {
  const out = [];
  for (const [p, q] of iv) { if (b <= p || a >= q) { out.push([p, q]); continue; } if (a > p) out.push([p, a]); if (b < q) out.push([b, q]); }
  return out;
}

// ------------------------------------------------------------ pembangun
export function buildRumah(M) {
  const root = new THREE.Group(); root.name = 'Rumah4';
  const G = {};
  for (const n of ['Struktur', 'Lantai', 'Plafon', 'Atap', 'Bukaan', 'Fixture', 'Furnitur', 'Luar', 'Penanda']) {
    G[n] = new THREE.Group(); G[n].name = 'GRP_' + n; root.add(G[n]);
  }
  const batches = new Map();
  const add = (name, grp, mat, geo) => {
    const key = name + '|' + mat.uuid;
    let b = batches.get(key);
    if (!b) batches.set(key, (b = { name, grp, mat, geos: [] }));
    b.geos.push(geo);
  };
  const box = (name, grp, mat, x0, x1, y0, y1, d0, d1) => add(name, grp, mat, kotak(x0, x1, y0, y1, d0, d1));
  // dinding/strip dengan lubang: ax 'x' -> sepanjang x, tebal di d (s0..s1)
  function strip(name, grp, mat, ax, a0, a1, s0, s1, y0, y1, holes) {
    const cuts = [a0, a1];
    for (const o of holes) if (o.a1 > a0 && o.a0 < a1) cuts.push(Math.max(a0, o.a0), Math.min(a1, o.a1));
    const xs = [...new Set(cuts)].sort((p, q) => p - q);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1];
      if (b - a < 1e-4) continue;
      const m = (a + b) / 2;
      let iv = [[y0, y1]];
      for (const o of holes) if (o.a0 < m && o.a1 > m) iv = subtract(iv, o.y0, o.y1);
      for (const [p, q] of iv) if (q - p > 1e-4) {
        if (ax === 'x') box(name, grp, mat, a, b, p, q, s0, s1); else box(name, grp, mat, s0, s1, p, q, a, b);
      }
    }
  }
  const holesFor = (lt, ax, s0, s1) => OPENINGS
    .filter(o => (lt === 'all' || o.lt === lt) && o.ax === ax && o.at >= s0 - 0.01 && o.at <= s1 + 0.01)
    .map(o => ({ a0: o.a[0], a1: o.a[1], y0: LV[o.lt].y + o.y[0] - (o.y[0] === 0 ? 0.05 : 0), y1: LV[o.lt].y + o.y[1] }));
  const FLOORMAT = { marmer: M.Lantai_Marmer, garasi: M.Lantai_Garasi, onyx: M.Lantai_Onyx, keramik: M.Keramik_Abu, granit: M.Lantai_Granit };
  const WALLMAT = { keramik: M.Keramik_Dinding, onyx: M.Dinding_Onyx, luar_dalam: M.Dinding_Garasi };

  // ================================================================ ruang: lantai, dinding dalam, plafon, plint
  for (const r of ROOMS) {
    const L = LV[r.lt], U = TOP(r);
    const baseWall = WALLMAT[r.dinding] || (r.keramik ? M.Keramik_Dinding : M.Dinding_Dalam);
    const baseFloor = FLOORMAT[r.lantai] || (r.keramik ? M.Keramik_Abu : M.Lantai_Marmer);
    const wallMat = baseWall.clone(); wallMat.name = 'MAT_Dinding_' + r.kode;
    const floorMat = baseFloor.clone(); floorMat.name = 'MAT_Lantai_' + r.kode;
    floorMat.userData.periode = baseFloor.userData.periode;
    // dinding ber-tekstur khusus (onyx, keramik) tidak diganti warna lewat "warna dinding"
    if (baseWall === M.Dinding_Onyx || baseWall === M.Keramik_Dinding) wallMat.userData.tetap = true;
    // lantai (dikurangi lubang void)
    for (const q of r.rects) {
      let parts = [q];
      for (const hq of r.holes || []) parts = parts.flatMap(p => cutRect(p, hq));
      for (const [x0, x1, d0, d1] of parts) box('SWAP_Lantai_' + r.kode, G.Lantai, floorMat, x0, x1, L.y - 0.04, L.y, d0, d1);
    }
    // plafon satu sisi menghadap bawah (tak terlihat dari atas)
    r.rects.forEach((q, i) => {
      if (r.plafon && !r.plafon.includes(i)) return;
      let parts = [q];
      for (const hq of r.holes || []) parts = parts.flatMap(p => cutRect(p, hq));
      for (const [x0, x1, d0, d1] of parts) {
        const g = new THREE.PlaneGeometry(x1 - x0, d1 - d0).rotateX(Math.PI / 2).translate((x0 + x1) / 2, U.ceil - 0.003, -(d0 + d1) / 2);
        add('PLAFON_' + r.kode, G.Plafon, r.kode === 'KamarMandiUtama' ? M.Plafon_Emas : M.Plafon, worldUV(g));
      }
    });
    // dinding: kulit setengah tebal di luar tiap sisi persegi
    r.rects.forEach((q, ri) => {
      const [x0, x1, d0, d1] = q;
      const openOf = (e) => (r.open || []).filter(o => o.r === ri && o.e === e).map(o => o.a || (e[0] === 'd' ? [x0, x1] : [d0, d1]));
      const openAt = (e, c) => openOf(e).some(([p, s]) => c >= p - 1e-3 && c <= s + 1e-3);
      const E = {
        d0: { ax: 'x', s: [d0 - h, d0], a: [x0, x1], c0: ['x0', d0], c1: ['x1', d0] },
        d1: { ax: 'x', s: [d1, d1 + h], a: [x0, x1], c0: ['x0', d1], c1: ['x1', d1] },
        x0: { ax: 'd', s: [x0 - h, x0], a: [d0, d1], c0: ['d0', x0], c1: ['d1', x0] },
        x1: { ax: 'd', s: [x1, x1 + h], a: [d0, d1], c0: ['d0', x1], c1: ['d1', x1] },
      };
      for (const [e, w] of Object.entries(E)) {
        // perpanjang setengah tebal di ujung (mengisi sudut), kecuali sisi tegak lurusnya terbuka di sudut itu
        const a0 = w.a[0] - (openAt(...w.c0) ? 0 : h), a1 = w.a[1] + (openAt(...w.c1) ? 0 : h);
        const holes = holesFor(r.lt, w.ax, w.s[0], w.s[1]);
        for (const [p, s] of openOf(e)) holes.push({ a0: p <= w.a[0] + 1e-3 ? a0 - 1 : p, a1: s >= w.a[1] - 1e-3 ? a1 + 1 : s, y0: -1, y1: 99 });
        // tepi terbuka: lantai menerus melewati celah dinding (0,15 m) supaya bisa dilalui di mode Jalan
        for (const [p, s] of openOf(e)) {
          if (w.ax === 'x') box('SWAP_Lantai_' + r.kode, G.Lantai, floorMat, p, s, L.y - 0.04, L.y, w.s[0], w.s[1]);
          else box('SWAP_Lantai_' + r.kode, G.Lantai, floorMat, w.s[0], w.s[1], L.y - 0.04, L.y, p, s);
        }
        strip('SWAP_Dinding_' + r.kode, G.Struktur, wallMat, w.ax, a0, a1, w.s[0], w.s[1], L.y - 0.04, U.top, holes);
        // plint 8 cm (terpotong di pintu) dan list plafon gypsum
        if (!r.keramik && r.dinding !== 'onyx') {
          const inward = e === 'd0' || e === 'x0' ? 1 : -1, face = e === 'd0' || e === 'x0' ? w.s[1] : w.s[0];
          const ps = [face, face + inward * 0.012].sort((p, q) => p - q);
          strip('DETAIL_Plint', G.Fixture, M.Lantai_Marmer, w.ax, w.a[0], w.a[1], ps[0], ps[1], L.y, L.y + 0.08, holes.filter(o => o.y0 <= L.y + 0.01));
          if (!r.plafon || r.plafon.includes(ri)) {
            const ps2 = [face, face + inward * 0.04].sort((p, q) => p - q);
            strip('DETAIL_ListPlafon', G.Plafon, M.Plafon, w.ax, w.a[0], w.a[1], ps2[0], ps2[1], U.ceil - 0.07, U.ceil, holes.filter(o => o.y0 < 0));
          }
        }
      }
    });
    // lampu plafon (downlight): 1 per ±5 m² di persegi utama; ruang dengan lampu gantung dilewati
    const [x0, x1, d0, d1] = r.rects[0];
    const nx = Math.max(1, Math.round((x1 - x0) / 2.2)), nd = Math.max(1, Math.round((d1 - d0) / 2.2));
    let li = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nd; j++) {
      if (['RuangTamu', 'RuangMakan', 'Tangga', 'Tangga2'].includes(r.kode)) continue;
      const lx = x0 + (i + 0.5) * (x1 - x0) / nx, ld = d0 + (j + 0.5) * (d1 - d0) / nd;
      if ((r.holes || []).some(([a, b, c, e]) => lx > a && lx < b && ld > c && ld < e)) continue;
      lampu(`LAMPU_${r.kode}_${++li}`, r.kode, lx, U.ceil, ld);
    }
    // penanda ruang
    const [cx, cd] = r.pusat || [(x0 + x1) / 2, (d0 + d1) / 2];
    const hs = new THREE.Object3D(); hs.name = 'HOTSPOT_' + r.kode;
    hs.position.set(cx, L.y + 1.4, -cd);
    hs.userData = { judul: r.judul, luas_m2: +areaOf(r).toFixed(1), deskripsi: r.desk, lantai: r.lt, ruang: r.judul };
    G.Penanda.add(hs);
  }
  function lampu(name, ruang, x, y, d, gantung = false) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(gantung ? 0.14 : 0.06, gantung ? 0.2 : 0.06, gantung ? 0.18 : 0.02, 20), M.Lampu);
    m.position.set(x, y - (gantung ? 0.8 : 0.012), -d); m.name = name; m.userData.ruang = ruang;
    G.Fixture.add(m);
    if (gantung) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.71, 4), M.Alu_Hitam); c.position.set(x, y - 0.355, -d); c.name = 'DETAIL_KabelLampu'; G.Fixture.add(c); }
  }

  // ================================================================ cangkang luar (setengah tebal sisi luar)
  const Y1 = LV[1].top, Y2 = LV[2].top, BAS = 1.0;
  {
    const front = holesFor('all', 'x', DF, DF + 0.075);
    strip('SWAP_Dinding_Luar', G.Struktur, M.Dinding_Luar, 'x', 0, LB, DF, DF + 0.075, 0, Y2, front);
    // dinding belakang lantai 2 (rumah ½ lantai: hanya sampai d = D2) dan belakang lantai 1
    strip('SWAP_Dinding_Luar', G.Struktur, M.Dinding_Luar, 'x', 0, LB, D2 - 0.075, D2, LV[2].y - 0.04, Y2, holesFor('all', 'x', D2 - 0.075, D2));
    strip('SWAP_Dinding_Luar', G.Struktur, M.Dinding_Luar, 'x', 0, LB, DB - 0.075, DB, 0, Y1 + 0.35, holesFor('all', 'x', DB - 0.075, DB));
    // sisi kiri & kanan (dinding batas kavling): penuh sampai lantai 2 di depan, hanya lantai 1 di belakang
    for (const [s0, s1] of [[0, 0.075], [LB - 0.075, LB]]) {
      const sideHoles = holesFor('all', 'd', s0, s1);
      strip('SWAP_Dinding_Luar', G.Struktur, M.Dinding_Luar, 'd', DF, D2, s0, s1, 0, Y2, sideHoles);
      strip('SWAP_Dinding_Luar', G.Struktur, M.Dinding_Luar, 'd', D2, DB, s0, s1, 0, Y1 + 0.35, sideHoles);
    }
    // pelat lantai dasar
    box('STRUKTUR_Pelat', G.Struktur, M.Beton_Halus, 0.075, LB - 0.075, 0, 0.16, DF + 0.075, DB - 0.075);
    // balok tepi void ruang tamu (menutup rongga antara plafon L0 dan lantai L1) + balok atas ambang
    box('STRUKTUR_BalokVoid', G.Struktur, M.Dinding_Dalam, 5.6, 11.85, LV[0].ceil, LV[1].y, 10.0, 10.15);
    box('STRUKTUR_BalokVoid', G.Struktur, M.Dinding_Dalam, 5.45, 5.6, LV[0].ceil, LV[1].y, 4.65, 10.15);
  }

  // ================================================================ tangga (balok pejal; permukaan injak = TANGGA_*)
  for (const s of DENAH.tangga) {
    const [x0, x1] = s.x, R = (s.y[1] - s.y[0]) / s.n, dir = Math.sign(s.ke - s.dari);
    const run = Math.abs(s.ke - s.dari), tr = run / (s.n - 1);
    const base = s.y[0] - 0.04;
    for (let i = 0; i < s.n - 1; i++) {
      const dA = s.dari + dir * i * tr, dB = s.dari + dir * (i + 1) * tr, top = s.y[0] + (i + 1) * R;
      box('TANGGA_Anak', G.Fixture, M.Lantai_Marmer, x0, x1, top - 0.04, top, Math.min(dA, dB), Math.max(dA, dB));
      box('TANGGA_Badan', G.Fixture, M.Dinding_Dalam, x0, x1, base, top - 0.04, Math.min(dA, dB), Math.max(dA, dB));
    }
    // bordes awal dan akhir (menyambung ke lantai ruang)
    const e0 = s.dari, e1 = s.ke;
    box('TANGGA_Bordes', G.Fixture, M.Lantai_Marmer, x0, x1, s.y[1] - 0.04, s.y[1], Math.min(e1, e1 + dir * 0.4), Math.max(e1, e1 + dir * 0.4));
    box('TANGGA_Bordes', G.Fixture, M.Lantai_Marmer, x0, x1, s.y[0] - 0.04, s.y[0], Math.min(e0, e0 - dir * 0.35), Math.max(e0, e0 - dir * 0.35));
    // pegangan stainless di sisi x1
    const rise = (d) => s.y[0] + ((d - s.dari) / (s.ke - s.dari)) * (s.y[1] - s.y[0]);
    add('DETAIL_Pegangan', G.Fixture, M.Krom, slopedX(x1 - 0.07, x1 - 0.045, Math.min(s.dari, s.ke), Math.max(s.dari, s.ke), (d) => rise(d) + 0.9, (d) => rise(d) + 0.93));
  }
  function slopedX(x0, x1, d0, d1, yb, yt) {
    // prisma sepanjang d dengan tinggi bawah/atas berubah (dibagi per ±0,135 m supaya tangga rapi)
    const gs = [], n = Math.ceil((d1 - d0) / 0.135);
    for (let i = 0; i < n; i++) {
      const a = d0 + (d1 - d0) * i / n, b = d0 + (d1 - d0) * (i + 1) / n, m = (a + b) / 2;
      const y0 = yb(m), y1 = yt(m);
      if (y1 - y0 > 0.005) gs.push(kotak(x0, x1, y0, y1, a, b));
    }
    return merge(gs);
  }
  // ---- railing kaca + pegangan (void, teras, balkon)
  for (const p of DENAH.pagar_kaca) {
    const y = LV[p.lt].y, [a0, a1] = p.a, c = p.at;
    const along = (q0, q1, s0, s1, y0, y1) => p.ax === 'x' ? kotak(q0, q1, y0, y1, s0, s1) : kotak(s0, s1, y0, y1, q0, q1);
    add('KACA_Railing' + p.id, G.Bukaan, M.Kaca, along(a0, a1, c - 0.01, c + 0.01, y + 0.1, y + p.h));
    add('DETAIL_Pegangan', G.Fixture, M.Krom, along(a0, a1, c - 0.03, c + 0.03, y + p.h, y + p.h + 0.04));
    const n = Math.max(1, Math.round((a1 - a0) / 1.2));
    for (let i = 0; i <= n; i++) { const q = a0 + (a1 - a0) * i / n; add('DETAIL_Pegangan', G.Fixture, M.Krom, along(q - 0.02, q + 0.02, c - 0.02, c + 0.02, y, y + p.h)); }
  }

  // ================================================================ bukaan: kusen, kaca, daun pintu
  for (const o of OPENINGS) {
    const L = LV[o.lt], y0 = L.y + o.y[0], y1 = L.y + o.y[1], [a0, a1] = o.a, c = o.at;
    const along = (p0, p1, q0, q1, yy0, yy1) => o.ax === 'x' ? kotak(p0, p1, yy0, yy1, q0, q1) : kotak(q0, q1, yy0, yy1, p0, p1);
    const ext = !!o.ext;
    const kmat = o.merah || o.k === 'pintuDepan' ? M.Kusen_Merah : o.k === 'pintu' ? M.Kabinet_Putih : M.Alu_Hitam;
    const id = `${o.id}`;
    // ambang lantai di pintu/bukaan (permukaan injak)
    if (o.y[0] === 0) add('AMBANG_' + id, G.Lantai, ext ? M.Travertine : M.Lantai_Marmer, along(a0, a1, c - h, c + h, L.y - 0.04, L.y));
    if (o.k === 'bukaan') continue;
    if (o.k === 'roster') {
      // roster beton (kotak berlubang) sebagai dinding ventilasi
      const gs = [];
      for (let x = a0; x < a1 - 0.01; x += 0.2) for (let y = y0; y < y1 - 0.01; y += 0.2) {
        gs.push(along(x, x + 0.2, c - h, c + h, y, y + 0.025), along(x, x + 0.025, c - h, c + h, y, y + 0.2));
      }
      gs.push(along(a0, a1, c - h, c + h, y1 - 0.025, y1), along(a1 - 0.025, a1, c - h, c + h, y0, y1));
      add('KUSEN_Roster', G.Bukaan, M.Roster, merge(gs));
      continue;
    }
    const fw = 0.05, fd = 0.08;
    const frame = [];
    frame.push(along(a0, a0 + fw, c - fd / 2, c + fd / 2, y0, y1), along(a1 - fw, a1, c - fd / 2, c + fd / 2, y0, y1), along(a0, a1, c - fd / 2, c + fd / 2, y1 - fw, y1));
    if (o.k === 'jendela' || o.k === 'geser') {
      frame.push(along(a0, a1, c - fd / 2, c + fd / 2, y0, y0 + fw));
      const cols = o.cols || 1;
      for (let i = 1; i < cols; i++) { const x = a0 + (a1 - a0) * i / cols; frame.push(along(x - 0.025, x + 0.025, c - fd / 2, c + fd / 2, y0, y1)); }
      for (const f of o.rows || []) { const y = y0 + (y1 - y0) * (1 - f); frame.push(along(a0, a1, c - fd / 2, c + fd / 2, y - 0.025, y + 0.025)); }
      if (o.k === 'geser') {
        // pintu geser kaca 2 daun: daun kanan digeser ke belakang daun kiri (setengah terbuka)
        const mid = (a0 + a1) / 2, cw = 0.045;
        const leaf = (p0, p1, off) => {
          const gs = [along(p0, p0 + cw, c + off - 0.02, c + off + 0.02, y0, y1), along(p1 - cw, p1, c + off - 0.02, c + off + 0.02, y0, y1),
            along(p0, p1, c + off - 0.02, c + off + 0.02, y0, y0 + 0.08), along(p0, p1, c + off - 0.02, c + off + 0.02, y1 - cw, y1),
            along(p0, p1, c + off - 0.02, c + off + 0.02, y0 + 0.95, y0 + 0.99)];
          frame.push(...gs);
          add('KACA_' + id, G.Bukaan, M.Kaca, along(p0 + cw, p1 - cw, c + off - 0.005, c + off + 0.005, y0 + 0.08, y1 - cw));
        };
        frame.length = 3;   // tanpa ambang/mullion jendela
        frame.push(along(a0, a1, c - fd / 2, c + fd / 2, y0 - 0.01, y0 + 0.012));
        leaf(a0 + fw, mid + 0.03, -0.022);
        leaf(a0 + fw + 0.04, mid + 0.07, 0.022);
      } else {
        add('KACA_' + id, G.Bukaan, o.buram ? M.Kaca_Buram : M.Kaca, along(a0 + fw, a1 - fw, c - 0.005, c + 0.005, y0 + fw, y1 - fw));
        // ambang jendela marmer di sisi dalam (sisi dalam: ke arah rumah)
        const inw = o.ax === 'x' ? (c < 10 ? 1 : -1) : (c < 6 ? 1 : -1);
        if (!o.merah) add('DETAIL_AmbangJendela', G.Fixture, M.Travertine, along(a0 - 0.03, a1 + 0.03, c + (inw > 0 ? h : -h - 0.04), c + (inw > 0 ? h + 0.04 : -h), y0 - 0.025, y0));
      }
    }
    add('KUSEN_' + id, G.Bukaan, kmat, merge(frame));
    if (o.k === 'pintu' || o.k === 'pintuDepan') pintu(o, y0, y1);
  }
  function pintu(o, y0, y1) {
    const [a0, a1] = o.a, w = a1 - a0 - 0.1, H = y1 - y0 - 0.06;
    // engsel & arah daun dari sisi bukaan (rotasi +90° = terbuka)
    let hx, hz, v;
    if (o.ax === 'x') { v = [o.sw, 0]; hx = o.sw > 0 ? a0 + 0.05 : a1 - 0.05; hz = -o.at; }
    else { v = [0, o.sw]; hx = o.at; hz = o.sw > 0 ? -(a1 - 0.05) : -(a0 + 0.05); }
    const closed = Math.atan2(-v[1], v[0]);
    const g = new THREE.Group(); g.name = 'PINTU_' + o.id;
    g.position.set(hx, y0 + 0.005, hz); g.rotation.y = closed + Math.PI / 2;
    g.userData.sudut_buka_deg = 90;
    const depan = o.k === 'pintuDepan';
    const mat = depan ? M.Kayu_Pintu_Depan : o.putih ? M.Pintu_Dalam : o.kaca ? M.Alu_Hitam : M.Kayu_Pintu;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, H, 0.04), mat); leaf.position.set(w / 2, H / 2, 0);
    leaf.name = `PINTU_${o.id}_Daun`; g.add(leaf);
    if (o.kaca) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, H - 0.2, 0.045), M.Kaca); k.position.set(w / 2, H / 2 + 0.03, 0); k.name = `KACA_${o.id}_Daun`; g.add(k);
    }
    if (depan) {   // alur vertikal pintu kayu jati
      const n = Math.max(3, Math.round(w / 0.28));
      for (let i = 1; i < n; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.008, H - 0.3, 0.044), M.Alu_Hitam); s.position.set(i * w / n, H / 2, 0); s.name = `PINTU_${o.id}_Alur`; g.add(s); }
    }
    // gagang
    for (const sz of [-1, 1]) {
      const hd = new THREE.Mesh(new THREE.BoxGeometry(depan ? 0.025 : 0.12, depan ? 0.9 : 0.02, 0.025), M.Krom);
      hd.position.set(w - 0.09, depan ? 1.1 : 1.0, sz * 0.04); hd.name = `PINTU_${o.id}_Gagang`; g.add(hd);
    }
    g.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    G.Bukaan.add(g);
  }

  // ================================================================ FASAD (sesuai foto 01)
  {
    // --- teras kaca di atas garasi (lantai 2 listing), menjorok sampai batas kavling
    box('LUAR_BalkonTerasAtas', G.Luar, M.Lantai_Marmer, 0.075, 5.6, 2.77, LV[1].y, 0.1, DF);
    box('LUAR_TerasTepi', G.Luar, M.Putih, 0.075, 5.6, 2.69, 2.77, 0.1, DF);
    box('LUAR_TerasTepi', G.Luar, M.Putih, 5.6 - 0.12, 5.6, LV[1].y, LV[1].y + 0.15, 0.1, DF);   // tepi kanan teras (di bawah railing)
    for (const x of [0.5, 2.0, 3.5, 5.0]) add('PLAFON_TerasBawah', G.Plafon, M.Lampu, worldUV(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16).translate(x, 2.76, -2.4)));
    add('PLAFON_GarasiDepan', G.Plafon, M.Plafon, worldUV(new THREE.PlaneGeometry(5.3, DF - 0.1).rotateX(Math.PI / 2).translate(2.8, 2.765, -(0.1 + DF) / 2)));
    // --- dinding samping carport (kiri = batas kavling, kanan = pilar ke taman) dengan pintu pejalan kaki
    strip('SWAP_Dinding_Luar', G.Struktur, M.Dinding_Luar, 'd', 0.1, DF, 0, 0.15, 0, 2.77, []);
    strip('LUAR_PilarCarport', G.Luar, M.Travertine, 'd', 0.25, DF, 5.45, 5.6, 0, 2.77, holesFor('all', 'd', 5.45, 5.6));
    // --- lantai carport (paving + inlay belah ketupat di depan gerbang, seperti foto)
    box('LUAR_Carport', G.Luar, M.Lantai_Garasi, 0.15, 5.45, 0.0, 0.15, 0.0, DF);
    for (const [x0, x1] of [[0.8, 1.9], [2.1, 3.2], [3.4, 4.5]]) box('LUAR_CarportInlay', G.Luar, M.Dinding_Onyx, x0, x1, 0.15, 0.152, 0.55, 1.2);
    // --- pagar depan: tembok travertin 2,5 m + pilar relief di kanan gerbang
    const WH = DENAH.meta.tembok_depan_tinggi;
    box('LUAR_PilarGerbang', G.Luar, M.Travertine, 0, 0.2, 0, WH + 0.1, 0.0, 0.3);
    box('LUAR_PilarGerbang', G.Luar, M.Travertine, 5.2, 6.4, 0, WH + 0.1, 0.0, 0.3);
    box('LUAR_TembokDepan', G.Luar, M.Travertine, 6.4, LB, 0, WH, 0.02, 0.28);
    box('LUAR_TembokDepan', G.Luar, M.Putih, 5.15, LB, WH, WH + 0.08, 0.0, 0.32);   // coping putih
    box('LUAR_PilarGerbang', G.Luar, M.Putih, -0.05, 0.25, WH + 0.1, WH + 0.18, -0.03, 0.33);
    const rel = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.4), new THREE.MeshStandardMaterial({ name: 'MAT_Relief', map: textTex(['', '❦', ''], { w: 256, h: 512, bg: '#d9c9a6', fg: '#a38b5c', font: '400 190px serif' }), roughness: 0.8 }));
    rel.position.set(5.8, 1.45, 0.305); rel.name = 'LUAR_Relief'; G.Luar.add(rel);
    // gerbang: dua daun besi hitam dengan kisi kayu jati oranye (bisa dibuka, ikut tombol "Pintu terbuka")
    const daun = (w, nm, hx) => {
      const g = new THREE.Group(); g.name = nm; g.userData.sudut_buka_deg = 80;
      const hh = 2.3, gs = [], sl = [];
      const b = (x0, x1, y0, y1) => gs.push(worldUV(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.08).translate((x0 + x1) / 2, (y0 + y1) / 2, 0)));
      b(0, w, 0.05, 0.12); b(0, w, hh - 0.07, hh); b(0, 0.06, 0.05, hh); b(w - 0.06, w, 0.05, hh);
      for (let x = 0.13; x < w - 0.1; x += 0.13) sl.push(worldUV(new THREE.BoxGeometry(0.075, hh - 0.2, 0.03).translate(x + 0.04, hh / 2, 0)));
      const f = new THREE.Mesh(merge(gs), M.Alu_Hitam); f.name = nm + '_Rangka'; f.castShadow = true;
      const k = new THREE.Mesh(merge(sl), M.Kayu_Gerbang); k.name = nm + '_Kisi'; k.castShadow = true;
      g.add(f, k);
      g.position.set(hx, 0, -0.1); g.rotation.y = THREE.MathUtils.degToRad(80);
      G.Bukaan.add(g);
    };
    daun(2.5, 'PINTU_Gerbang_A', 0.2); daun(2.5, 'PINTU_Gerbang_B', 2.7);
    box('LUAR_RelGerbang', G.Luar, M.Alu_Hitam, 0.2, 5.2, 0, 0.02, 0.06, 0.14);
    // --- taman depan kanan: rumput + kerb abu gelap, jalur granit ke pintu utama
    box('LUAR_TamanDepan', G.Luar, M.Charcoal, 6.4, 11.9, 0.0, 0.1, 0.28, DF - 0.05);
    box('LUAR_TamanDepan', G.Luar, M.Rumput, 6.5, 11.8, 0.1, 0.11, 0.38, 3.2);
    box('LUAR_Teras', G.Luar, M.Lantai_Granit, 5.6, 11.8, 0.0, 0.15, 3.2, DF);
    box('LUAR_TerasUndak', G.Luar, M.Travertine, 7.1, 9.1, 0.15, 0.2, 4.3, DF + 0.02);   // undakan di depan pintu
    box('LUAR_Teras', G.Luar, M.Lantai_Granit, 5.6, 6.4, 0.0, 0.15, 0.28, 3.2);
    const bush = semak(M, 'pucukmerah', 0.8, 0.8, 5); bush.position.set(7.6, 0.11, -1.6); bush.name = 'LUAR_Tanaman_Kartu_Depan'; G.Luar.add(bush);
    const bush2 = semak(M, 'bugenvil', 0.9, 1.0, 6); bush2.position.set(10.8, 0.11, -2.4); bush2.name = 'LUAR_Tanaman_Kartu_Depan2'; G.Luar.add(bush2);
    // --- balkon kamar utama (lantai 3) + louver di atasnya
    box('LUAR_BalkonUtama', G.Luar, M.Putih, 6.2, 10.0, 5.62, LV[2].y, 3.45, DF);
    box('LUAR_BalkonUtama', G.Luar, M.Charcoal, 6.2, 10.0, 5.56, 5.62, 3.45, DF);
    [6.8, 8.1, 9.4].forEach((x, i) => lampu('LAMPU_Balkon_' + (i + 1), 'Teras', x, 5.56, 4.0));
    for (let y = 7.95; y < 8.65; y += 0.14) box('LUAR_Louver', G.Luar, M.Louver, 6.2, 10.0, y, y + 0.09, DF - 0.08, DF - 0.01);
    box('LUAR_LouverBingkai', G.Luar, M.Charcoal, 6.15, 10.05, 7.88, 8.72, DF - 0.1, DF - 0.07);
    // --- kanopi tipis + lis horizontal fasad (garis jendela putih seperti foto)
    box('LUAR_LisFasad', G.Luar, M.Putih, 0, LB, LV[1].top - 0.1, LV[1].top + 0.06, DF - 0.12, DF);
    box('LUAR_LisFasad', G.Luar, M.Putih, 0, LB, LV[2].top - 0.05, LV[2].top + 0.1, DF - 0.2, DF);
    for (const [a0, a1] of [[3.1, 5.8], [10.15, 11.65]]) box('LUAR_Hood', G.Luar, M.Putih, a0, a1, LV[2].y + 2.65, LV[2].y + 2.72, DF - 0.2, DF);
    // --- atap pelana/perisai genteng tanah liat (hip) di atas lantai 3
    const E = { x0: -0.5, x1: LB + 0.5, d0: DF - 0.6, d1: D2 + 0.65, y: Y2 + 0.12, ridge: Y2 + 1.75 };
    const mid = (E.d0 + E.d1) / 2, inset = (E.d1 - E.d0) / 2;
    const rx0 = E.x0 + inset, rx1 = E.x1 - inset;
    const tri = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2)); return g; };
    const V = (x, y, d) => [x, y, -d];
    const roofGeos = [
      // depan, belakang (trapesium = 2 segitiga), dua sisi (segitiga)
      tri(V(E.x0, E.y, E.d0), V(E.x1, E.y, E.d0), V(rx1, E.ridge, mid)), tri(V(E.x0, E.y, E.d0), V(rx1, E.ridge, mid), V(rx0, E.ridge, mid)),
      tri(V(E.x1, E.y, E.d1), V(E.x0, E.y, E.d1), V(rx0, E.ridge, mid)), tri(V(E.x1, E.y, E.d1), V(rx0, E.ridge, mid), V(rx1, E.ridge, mid)),
      tri(V(E.x0, E.y, E.d1), V(E.x0, E.y, E.d0), V(rx0, E.ridge, mid)), tri(V(E.x1, E.y, E.d0), V(E.x1, E.y, E.d1), V(rx1, E.ridge, mid)),
    ];
    const lumpUV = (g) => { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * (Math.abs(n.getX(i)) > 0.5 ? 0 : 1) + p.getZ(i) * (Math.abs(n.getX(i)) > 0.5 ? -1 : 0), p.getY(i) * 1.2 + (Math.abs(n.getZ(i)) > 0.2 ? p.getZ(i) * 0.4 : 0)); return g; };
    add('ATAP_Genteng', G.Atap, M.Genteng_Atap, merge(roofGeos.map(lumpUV)));
    // sisi bawah atap (plafon luar/soffit) + lis tepi
    box('ATAP_Soffit', G.Atap, M.Putih, E.x0, E.x1, Y2, Y2 + 0.12, E.d0, E.d1);
    box('ATAP_Lis', G.Atap, M.Charcoal, E.x0, E.x1, E.y - 0.02, E.y + 0.1, E.d0 - 0.03, E.d0 + 0.03);
    // atap datar lantai 2 di belakang (dak beton + parapet) dan menara tangga
    for (const [x0, x1, d0, d1] of cutRect([0, LB, D2, DB], [7.075, 8.625, D2, 14.575])) box('ATAP_Pelat', G.Atap, M.Beton_Halus, x0, x1, Y1, Y1 + 0.2, d0, d1);
    for (const [x0, x1, d0, d1] of [[0.075, LB - 0.075, DB - 0.15, DB - 0.075]]) box('ATAP_Parapet', G.Atap, M.Dinding_Luar, 0, LB, Y1 + 0.2, Y1 + 0.35, DB - 0.075, DB);
    box('ATAP_Parapet', G.Atap, M.Dinding_Luar, 0, 0.075, Y1 + 0.2, Y1 + 0.35, D2, DB);
    box('ATAP_Parapet', G.Atap, M.Dinding_Luar, LB - 0.075, LB, Y1 + 0.2, Y1 + 0.35, D2, DB);
    box('ATAP_Membran', G.Atap, M.Atap_Membran, 0.1, 7.07, Y1 + 0.2, Y1 + 0.21, D2 + 0.1, DB - 0.1);
    box('ATAP_Membran', G.Atap, M.Atap_Membran, 8.63, LB - 0.1, Y1 + 0.2, Y1 + 0.21, D2 + 0.1, DB - 0.1);
    box('ATAP_Membran', G.Atap, M.Atap_Membran, 7.07, 8.63, Y1 + 0.2, Y1 + 0.21, 14.58, DB - 0.1);
    box('ATAP_PelatMenara', G.Atap, M.Beton_Halus, 7.0, 8.7, Y2, Y2 + 0.2, 10.0, 14.65);
    // dinding belakang menara tangga di atas dak: poros tangga tertutup (sebelumnya terbuka ke udara luar)
    box('SWAP_Dinding_Luar', G.Struktur, M.Dinding_Luar, 7.0, 8.7, Y1, Y2, 14.5, 14.65);
    // toren air & unit AC luar di atap belakang
    const tor = new THREE.Group();
    cylp(tor, 0.55, 0.55, 1.2, M.Plastik_Putih, 0, 0.35, 0); cylp(tor, 0.2, 0.25, 0.12, M.Plastik_Putih, 0, 1.55, 0);
    bxp(tor, 1.3, 0.35, 1.3, M.Beton_Halus, 0, 0, 0);
    tor.position.set(10.6, Y1 + 0.21, -16.6); furn('ATAP_Toren', tor, G.Atap);
    for (const [x, d] of [[1.2, 16.9], [2.4, 16.9], [3.6, 16.9], [10.2, 12.6]]) {
      const ac = new THREE.Group(); bxp(ac, 0.8, 0.55, 0.3, M.Plastik_Putih, 0, 0.1, 0);
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20).rotateX(Math.PI / 2), M.Alu_Hitam); fan.position.set(-0.12, 0.38, 0.155); ac.add(fan);
      bxp(ac, 0.7, 0.1, 0.25, M.Alu_Hitam, 0, 0, 0);
      ac.position.set(x, Y1 + 0.21, -d); furn('ATAP_AC', ac, G.Atap);
    }
  }

  // ================================================================ PERABOT TETAP & FURNITUR FOTO
  const W = (x, d, lt, ry, obj, name, grp = G.Furnitur) => { obj.position.set(x, LV[lt].y, -d); obj.rotation.y = ry; furn(name, obj, grp); };
  const RX = Math.PI / 2;   // hadap +x; -RX hadap -x; 0 hadap depan (+Z / jalan); Math.PI hadap belakang
  // ---- lantai 0 (garasi & ruang tamu)
  W(2.6, 8.6, 0, 0.12, mobil(), 'FURN_Mobil');
  ac('FIX_AC_Tamu', 11.85, 7.4, 0, -RX, 3.1);
  // ruang tamu: sofa Chesterfield maroon + 2 kursi, lukisan berbingkai emas, guci kuning, lampu kristal
  W(11.4, 7.3, 0, -RX, chesterfield(1.9), 'FURN_SofaChesterfield');
  W(7.4, 5.7, 0, RX * 0 + 0.7, chesterfield(0.95), 'FURN_KursiChesterfield1');
  W(7.5, 9.0, 0, Math.PI - 0.7, chesterfield(0.95), 'FURN_KursiChesterfield2');
  W(8.7, 7.4, 0, 0, mejaKopi(), 'FURN_MejaKopi');
  W(11.8, 5.2, 0, 0, guci(), 'FURN_Guci');
  lukisan('FIX_Lukisan_Tamu', 11.83, 7.3, 0, -RX, 0.8, 1.15);
  lampuKristal('LAMPU_RuangTamu_Gantung1', 'RuangTamu', 8.7, 7.4, LV[1].ceil, 0.55);
  lampuKristal('LAMPU_RuangTamu_Gantung2', 'RuangTamu', 8.7, 5.9, LV[1].ceil, 0.25);
  // ruang makan & dapur (kitchen set L cermin perunggu, backsplash motif)
  W(9.5, 11.4, 0, 0, mejaMakan(), 'FURN_MejaMakan');
  lampu('LAMPU_RuangMakan_Gantung1', 'RuangMakan', 9.0, LV[0].ceil, 11.4, true);
  lampu('LAMPU_RuangMakan_Gantung2', 'RuangMakan', 10.0, LV[0].ceil, 11.4, true);
  W(9.35, 15.4 - 0.3, 0, 0, kitchenSet(3.4, M.Cermin_Perunggu), 'FIX_KitchenSet');
  W(11.85 - 0.3, 14.3, 0, -RX, kitchenSet(1.8, M.Cermin_Perunggu), 'FIX_KitchenSetL');
  W(7.15 + 0.38, 13.7, 0, RX, kulkas(), 'FIX_Kulkas');
  W(9.1, 17.85 - 0.3, 0, 0, kloset(), 'FIX_Kloset_KMART');
  shower('FIX_Shower_KMART', 0, 8.25, 8.85, 16.9, 17.85, null);
  W(11.85 - 0.33, 17.5, 0, -RX, mesinCuci(), 'FIX_MesinCuci');
  W(11.85 - 0.3, 16.5, 0, -RX, bakCuci(), 'FIX_BakCuci');
  W(10.6, 17.4, 0, 0, jemuran(), 'FIX_Jemuran');
  // ---- lantai 1
  ac('FIX_AC_Keluarga', 0.15, 7.0, 1, RX, 2.75);
  W(0.17, 7.2, 1, 0, cerminLebar(3.2), 'FIX_CerminHall', G.Fixture);
  W(10.3, 17.85 - 0.3, 1, 0, kloset(), 'FIX_Kloset_KM1');
  W(8.7 + 0.25, 17.0, 1, RX, wastafel(0.6), 'FIX_Wastafel_KM1');
  shower('FIX_Shower_KM1', 1, 11.0, 11.85, 17.0, 17.85, 'x0d0');
  ac('FIX_AC_Kamar1', 11.85, 12.3, 1, -RX, 2.75);
  // ---- lantai 2 (kamar utama, KM onyx & emas)
  ac('FIX_AC_KU', 5.6, 6.4, 2, RX, 2.75);
  ac('FIX_AC_K2', 5.45, 6.4, 2, -RX, 2.75);
  W(10.3, 11.0 - 0.3, 2, 0, vanityApung(1.2), 'FIX_Vanity_KMU', G.Fixture);
  W(10.3, 11.0 - 0.02, 2, 0, cerminEmas(0.55, 1.75), 'FIX_CerminEmas_KMU', G.Fixture);
  W(9.45, 9.45, 2, 0, bathtub(), 'FIX_Bathtub_KMU', G.Fixture);
  W(11.45, 10.4, 2, -RX, kloset(), 'FIX_Kloset_KMU');
  shower('FIX_Shower_KMU', 2, 11.1, 11.85, 8.65, 9.4, 'x0d0');
  lampuDinding('LAMPU_KMUtama_Dinding1', 'KamarMandiUtama', 9.3, 2.0, 10.95, 2);
  lampuDinding('LAMPU_KMUtama_Dinding2', 'KamarMandiUtama', 11.3, 2.0, 10.95, 2);
  W(1.3, 11.0 - 0.3, 2, 0, kloset(), 'FIX_Kloset_KM2');
  W(0.15 + 0.25, 9.5, 2, RX, wastafel(0.6), 'FIX_Wastafel_KM2');
  shower('FIX_Shower_KM2', 2, 1.6, 2.5, 8.6, 9.3, 'x0d0');
  // ---- gorden linen di jendela (sheer krem, seperti foto)
  for (const id of ['Depan_Kaca1', 'Depan_Kaca2', 'Teras_Geser', 'Keluarga_Jendela', 'KU_Balkon', 'KU_Jendela1', 'KU_Jendela2', 'K2_Jendela1', 'K2_Jendela2', 'K2_Jendela3', 'ART_Jendela', 'Baca_Jendela', 'Kerja_Jendela', 'Serbaguna_Pintu']) gorden(OPENINGS.find(o => o.id === id));

  // ---- perabot khas rumah 4
  function mobil() {
    const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ name: 'MAT_MobilHijau', color: '#7fc241', roughness: 0.3, metalness: 0.5 });
    bxp(g, 1.65, 0.62, 3.9, body, 0, 0.3, 0); bxp(g, 1.5, 0.5, 1.9, body, 0, 0.92, -0.2);
    bxp(g, 1.52, 0.46, 1.92, M.Kaca, 0, 0.94, -0.2);
    for (const sx of [-1, 1]) for (const sz of [-1.25, 1.25]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16).rotateZ(Math.PI / 2), M.Alu_Hitam); w.position.set(sx * 0.82, 0.3, sz); g.add(w); }
    bxp(g, 0.5, 0.08, 0.02, M.Putih, 0, 0.45, 1.96);
    return g;
  }
  function chesterfield(len) {
    // sofa kulit maroon tufted: dudukan, sandaran bergelombang (kancing), lengan melengkung, kaki kayu
    const g = new THREE.Group(), kulit = M.Kulit_Maroon;
    bxp(g, len, 0.3, 0.85, kulit, 0, 0.14, 0);
    bxp(g, len, 0.62, 0.22, kulit, 0, 0.44, -0.32);
    const nb = Math.max(2, Math.round(len / 0.32));
    for (let i = 0; i < nb; i++) for (const y of [0.6, 0.88]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), M.Emas); b.position.set(-len / 2 + (i + 0.5) * len / nb, y, -0.205); g.add(b); }
    for (const sx of [-1, 1]) { bxp(g, 0.2, 0.46, 0.85, kulit, sx * (len / 2 - 0.1), 0.3, 0); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 14).rotateX(Math.PI / 2), kulit); r.position.set(sx * (len / 2 - 0.1), 0.78, 0); g.add(r); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bxp(g, 0.06, 0.14, 0.06, M.Kayu_Pintu, sx * (len / 2 - 0.1), 0, sz * 0.36);
    return g;
  }
  function mejaKopi() { const g = new THREE.Group(); bxp(g, 1.2, 0.04, 0.7, M.Kaca, 0, 0.42, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bxp(g, 0.04, 0.42, 0.04, M.Emas, sx * 0.54, 0, sz * 0.29); bxp(g, 1.1, 0.02, 0.6, M.Emas, 0, 0.12, 0); return g; }
  function guci() { const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ name: 'MAT_GuciKuning', color: '#d8a52b', roughness: 0.4 }); cylp(g, 0.28, 0.22, 0.6, m, 0, 0, 0); cylp(g, 0.14, 0.28, 0.5, m, 0, 0.6, 0); cylp(g, 0.2, 0.14, 0.16, M.Kayu_Pintu, 0, 1.1, 0); return g; }
  function lukisan(name, x, d, lt, ry, w, hh) {
    const g = new THREE.Group();
    bxp(g, w + 0.14, hh + 0.14, 0.05, M.Emas, 0, 0, 0);
    const pm = new THREE.MeshStandardMaterial({ name: 'MAT_Lukisan', map: textTex(['', '', ''], { w: 256, h: 384, bg: '#c9a98a', fg: '#7a1f1f' }), roughness: 0.7 });
    const cv = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), pm); cv.position.set(0, hh / 2 + 0.07, 0.027); g.add(cv);
    g.position.set(x, LV[lt].y + 1.0, -d); g.rotation.y = ry; furn(name, g, G.Fixture);
  }
  function lampuKristal(name, ruang, x, d, yTop, r) {
    // lampu gantung kristal bertingkat: rantai, cincin emas, untaian kristal
    const g = new THREE.Group(), n = 14;
    cylp(g, 0.01, 0.01, 0.9, M.Emas, 0, -0.9, 0);
    for (let k = 0; k < 3; k++) { const rr = r * (1 - k * 0.28), y = -1.05 - k * 0.2; const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.015, 6, 28).rotateX(Math.PI / 2), M.Emas); ring.position.y = y; g.add(ring);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0).scale(1, 2.4, 1), M.Kristal); c.position.set(Math.cos(a) * rr, y - 0.1, Math.sin(a) * rr); g.add(c); } }
    g.position.set(x, yTop, -d); furn('FIX_LampuKristal', g, G.Fixture);
    lampu(name, ruang, x, yTop, d, true);
  }
  function lampuDinding(name, ruang, x, y, d, lt) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.4, 0.1), M.Lampu); m.name = name; m.userData.ruang = ruang;
    m.position.set(x, LV[lt].y + y, -d); G.Fixture.add(m);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.02), M.Emas); f.position.set(x, LV[lt].y + y, -d + 0.05); f.name = 'DETAIL_BingkaiLampu'; G.Fixture.add(f);
  }
  function cerminLebar(len) { const g = new THREE.Group(); bxp(g, 0.02, 2.2, len, M.Cermin, 0, 0.5, 0); bxp(g, 0.03, 2.24, len + 0.04, M.Alu_Hitam, 0, 0.48, 0); return g; }
  function cerminEmas(w, hh) { const g = new THREE.Group(); bxp(g, w + 0.06, hh + 0.06, 0.02, M.Emas, 0, 0.65, 0); bxp(g, w, hh, 0.025, M.Cermin, 0, 0.68, -0.005); return g; }
  function vanityApung(w) {
    const g = new THREE.Group();
    bxp(g, w, 0.04, 0.5, M.Marmer_Carrara, 0, 0.9, 0);                        // top marmer
    bxp(g, w, 0.04, 0.46, M.Emas, 0, 0.5, 0); bxp(g, 0.04, 0.4, 0.46, M.Emas, -w / 2 + 0.02, 0.5, 0); bxp(g, 0.04, 0.4, 0.46, M.Emas, w / 2 - 0.02, 0.5, 0);
    bxp(g, w, 0.04, 0.46, M.Emas, 0, 0.86, 0);
    const bw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.14, 24).scale(1.2, 1, 0.9), M.Porselen); bw.position.set(0, 1.01, 0); g.add(bw);
    for (const sx of [-1, 1]) cylp(g, 0.012, 0.012, 0.28, M.Krom, sx * 0.12, 0.94, -0.17);
    return g;
  }
  function bathtub() {
    const g = new THREE.Group();
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 18).scale(1.65, 0.8, 0.9), M.Porselen); t.position.y = 0.4; g.add(t);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 14).scale(1.6, 0.7, 0.8), M.Porselen); inner.position.y = 0.55; g.add(inner);
    cylp(g, 0.015, 0.015, 0.8, M.Krom, 0.85, 0, 0.0); bxp(g, 0.2, 0.02, 0.02, M.Krom, 0.8, 0.8, 0);
    return g;
  }

    // ---- helper furnitur (dari Rumah 3)
  function ac(name, x, d, lt, ry, y = 2.7) {
    const g = new THREE.Group(); bxp(g, 0.85, 0.28, 0.2, M.Plastik_Putih, 0, 0, 0); bxp(g, 0.75, 0.02, 0.03, M.Alu_Hitam, 0, 0.03, 0.09);
    g.position.set(x + (ry > 0 ? 0.11 : -0.11), LV[lt].y + y, -d); g.rotation.y = ry; furn(name, g, G.Fixture);
  }
  function mejaMakan() {
    const g = new THREE.Group();
    bxp(g, 1.8, 0.04, 0.9, M.Kayu_Louver, 0, 0.72, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bxp(g, 0.06, 0.72, 0.06, M.Alu_Hitam, sx * 0.8, 0, sz * 0.37);
    const kursi = (x, z, ry) => {
      const c = new THREE.Group();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bxp(c, 0.03, 0.45, 0.03, M.Kayu_Pintu, sx * 0.19, 0, sz * 0.19);
      bxp(c, 0.44, 0.06, 0.44, M.Kain_Gorden, 0, 0.45, 0); bxp(c, 0.42, 0.45, 0.04, M.Kain_Gorden, 0, 0.51, -0.2);
      c.position.set(x, 0, z); c.rotation.y = ry; g.add(c);
    };
    for (const x of [-0.55, 0, 0.55]) { kursi(x, 0.62, Math.PI); kursi(x, -0.62, 0); }
    for (const x of [-0.3, 0.35]) cylp(g, 0.06, 0.05, 0.16, M.Porselen, x, 0.76, 0);
    return g;
  }
  function kloset() {
    const g = new THREE.Group();
    cylp(g, 0.17, 0.14, 0.38, M.Porselen, 0, 0, 0.05); bxp(g, 0.38, 0.06, 0.46, M.Porselen, 0, 0.38, 0.03);
    bxp(g, 0.4, 0.4, 0.18, M.Porselen, 0, 0.4, -0.17); bxp(g, 0.06, 0.015, 0.03, M.Krom, 0.1, 0.8, -0.12);
    return g;
  }
  function wastafel(w) {
    const g = new THREE.Group();
    bxp(g, w, 0.45, 0.48, M.Kabinet_Kayu, 0, 0.35, 0); bxp(g, w + 0.02, 0.03, 0.5, M.Granit_Hitam, 0, 0.8, 0);
    cylp(g, 0.2, 0.16, 0.12, M.Porselen, 0, 0.83, 0.03); cylp(g, 0.015, 0.015, 0.22, M.Krom, 0, 0.83, -0.18);
    bxp(g, 0.025, 0.025, 0.12, M.Krom, 0, 1.03, -0.12);
    bxp(g, w, 0.8, 0.02, M.Cermin, 0, 1.15, -0.24);
    return g;
  }
  function shower(name, lt, x0, x1, d0, d1, sisi) {
    const y = LV[lt].y, gs = [];
    // tray & kepala shower
    add(name, G.Fixture, M.Granit_Hitam, kotak(x0, x1, y, y + 0.03, d0, d1));
    const cx = (x0 + x1) / 2, cd = (d0 + d1) / 2;
    add(name, G.Fixture, M.Krom, new THREE.CylinderGeometry(0.11, 0.11, 0.015, 20).translate(cx, y + 2.15, -cd));
    add(name, G.Fixture, M.Krom, kotak(cx - 0.01, cx + 0.01, y + 2.15, y + 2.4, cd - 0.01, cd + 0.01));
    if (sisi === 'x1') gs.push(kotak(x1 - 0.01, x1, y + 0.03, y + 2.0, d0, d1));
    if (sisi === 'x0d0') gs.push(kotak(x0, x0 + 0.01, y + 0.03, y + 2.0, d0, d1), kotak(x0, x1 - 0.6, y + 0.03, y + 2.0, d0, d0 + 0.01));
    if (gs.length) add('KACA_' + name, G.Bukaan, M.Kaca, merge(gs));
  }
  function kitchenSet(len, door = M.Kabinet_Kayu) {
    const g = new THREE.Group();
    bxp(g, len, 0.1, 0.55, M.Alu_Hitam, 0, 0, -0.02);
    bxp(g, len, 0.75, 0.6, M.Kabinet_Putih, 0, 0.1, 0);
    const n = Math.round(len / 0.6);
    for (let i = 0; i < n; i++) { const x = -len / 2 + (i + 0.5) * len / n; bxp(g, len / n - 0.006, 0.72, 0.02, door, x, 0.115, 0.3); bxp(g, 0.18, 0.015, 0.025, M.Alu_Hitam, x, 0.78, 0.32); }
    bxp(g, len, 0.03, 0.62, M.Granit_Hitam, 0, 0.85, 0.01);
    bxp(g, len, 0.6, 0.015, M.Keramik_Dinding, 0, 0.88, -0.3);
    // bak cuci + kran, kompor tanam, cooker hood, kabinet atas
    bxp(g, 0.6, 0.01, 0.42, M.Krom, -len / 2 + 0.55, 0.875, 0.02);
    cylp(g, 0.012, 0.012, 0.28, M.Krom, -len / 2 + 0.55, 0.88, -0.22); bxp(g, 0.02, 0.02, 0.18, M.Krom, -len / 2 + 0.55, 1.15, -0.15);
    bxp(g, 0.6, 0.012, 0.5, M.Granit_Hitam, len / 2 - 0.7, 0.88, 0.02);
    for (const [x, z] of [[-0.14, -0.1], [0.14, -0.1], [-0.14, 0.13], [0.14, 0.13]]) cylp(g, 0.07, 0.07, 0.01, M.Alu_Hitam, len / 2 - 0.7 + x, 0.892, z);
    bxp(g, 0.7, 0.12, 0.48, M.Krom, len / 2 - 0.7, 1.55, -0.05); bxp(g, 0.28, 0.55, 0.25, M.Krom, len / 2 - 0.7, 1.67, -0.17);
    for (const [x0, x1] of [[-len / 2, len / 2 - 1.1], [len / 2 - 0.3, len / 2]]) {
      const w = x1 - x0; bxp(g, w, 0.7, 0.35, M.Kabinet_Putih, (x0 + x1) / 2, 1.5, -0.125);
      const k = Math.max(1, Math.round(w / 0.45));
      for (let i = 0; i < k; i++) bxp(g, w / k - 0.006, 0.68, 0.02, door, x0 + (i + 0.5) * w / k, 1.51, 0.055);
    }
    return g;
  }
  function kulkas() { const g = new THREE.Group(); bxp(g, 0.75, 1.8, 0.7, M.Krom, 0, 0, 0); bxp(g, 0.004, 1.7, 0.01, M.Alu_Hitam, 0, 0.05, 0.351); for (const sx of [-1, 1]) bxp(g, 0.02, 0.5, 0.03, M.Alu_Hitam, sx * 0.04, 0.9, 0.36); return g; }
  function mejaPulau(len) { const g = new THREE.Group(); bxp(g, len, 0.85, 0.6, M.Kabinet_Kayu, 0, 0, 0); bxp(g, len + 0.1, 0.04, 0.9, M.Granit_Hitam, 0, 0.85, 0.12); return g; }
  function kursiBar() { const g = new THREE.Group(); cylp(g, 0.2, 0.22, 0.02, M.Alu_Hitam, 0, 0, 0); cylp(g, 0.025, 0.025, 0.64, M.Alu_Hitam, 0, 0.02, 0); cylp(g, 0.19, 0.17, 0.06, M.Kain_Gorden, 0, 0.66, 0); return g; }
  function mesinCuci() { const g = new THREE.Group(); bxp(g, 0.6, 0.85, 0.6, M.Plastik_Putih, 0, 0, 0); const d = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24).rotateX(Math.PI / 2), M.Alu_Hitam); d.position.set(0, 0.45, 0.3); g.add(d); return g; }
  function bakCuci() { const g = new THREE.Group(); bxp(g, 0.6, 0.8, 0.5, M.Beton_Halus, 0, 0, 0); bxp(g, 0.5, 0.02, 0.4, M.Krom, 0, 0.8, 0); cylp(g, 0.012, 0.012, 0.3, M.Krom, 0, 0.8, -0.2); return g; }
  function jemuran() {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) bxp(g, 0.03, 1.5, 0.5, M.Krom, sx * 0.55, 0, 0);
    for (const z of [-0.2, -0.07, 0.07, 0.2]) bxp(g, 1.1, 0.015, 0.015, M.Krom, 0, 1.45, z);
    const kain = ['#b04a3f', '#3a5f8a', '#e6dfcf', '#6f8f5a'];
    kain.forEach((c, i) => bxp(g, 0.35, 0.55, 0.01, new THREE.MeshStandardMaterial({ name: 'MAT_Jemuran' + i, color: c, roughness: 1, side: THREE.DoubleSide }), -0.35 + i * 0.25, 0.9, -0.2 + (i % 4) * 0.13));
    return g;
  }
  function gorden(o) {
    // dua panel kain berlipat (terbuka) + rel, di sisi dalam jendela
    const L = LV[o.lt], top = L.y + o.y[1] + 0.12, bot = L.y + 0.02, inner = o.at < 10 ? o.at + h + 0.06 : o.at - h - 0.06;
    const gs = [];
    const sisi = [[o.a[0] - 0.15, o.a[0] + 0.25], [o.a[1] - 0.25, o.a[1] + 0.15]];
    for (const [p0, p1] of o.k === 'geser' ? sisi.slice(0, 1) : sisi) {   // pintu geser: gorden hanya di sisi daun tetap
      const w = p1 - p0, n = 10;
      const geo = new THREE.PlaneGeometry(w, top - bot, n * 2, 1);
      const pa = geo.attributes.position;
      for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.sin((pa.getX(i) / w + 0.5) * n * Math.PI) * 0.035);
      geo.computeVertexNormals();
      geo.translate((p0 + p1) / 2, (top + bot) / 2, 0);
      if (o.ax === 'x') geo.translate(0, 0, -inner);
      gs.push(geo);
    }
    add('FURN_Gorden_' + o.id, G.Furnitur, M.Kain_Gorden, merge(gs));
    add('DETAIL_RelGorden', G.Fixture, M.Alu_Hitam, kotak(o.a[0] - 0.2, o.a[1] + 0.2, top, top + 0.025, inner - 0.015, inner + 0.015));
  }


  // ================================================================ penanda kamera (dari denah.json)
  const cam = (n, p, t) => {
    const a = new THREE.Object3D(); a.name = 'CAM_' + n; a.position.set(...p);
    const b = new THREE.Object3D(); b.name = 'CAM_' + n + '_Target'; b.position.set(...t);
    G.Penanda.add(a, b);
  };
  for (const [n, [p, t]] of Object.entries(DENAH.kamera)) cam(n, p, t);

  // ================================================================ gabung per nama + material
  for (const b of batches.values()) {
    const mesh = new THREE.Mesh(merge(b.geos), b.mat);
    mesh.name = b.name; b.grp.add(mesh);
  }
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  root.userData = { judul: DENAH.meta.judul, kredit_tekstur: 'Poly Haven (CC0): asphalt_02, gravel_embedded_concrete, beige_wall_001, grey_roof_01, oak_veneer_01, dark_wood, interior_tiles, patterned_paving_02, leafy_grass. Travertin, marmer Carrara, onyx, kristal: prosedural (tekstur.js).' };
  return root;

  // furnitur: gabungkan mesh per material jadi sedikit draw call, posisi dibakar ke geometri
  function furn(name, obj, grp) {
    obj.updateMatrixWorld(true);
    const per = new Map();
    obj.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (!per.has(o.material)) per.set(o.material, []);
      per.get(o.material).push(g);
    });
    for (const [m, gs] of per) { const mesh = new THREE.Mesh(merge(gs), m); mesh.name = name; grp.add(mesh); }
  }
}

// kotak berpusat di alas (seperti paket.js): bxp(grup, lebar, tinggi, dalam, material, x, y, z)
function bxp(g, w, hh, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); mesh.position.set(x, y + hh / 2, z); g.add(mesh); return mesh;
}
function cylp(g, r1, r2, hh, m, x = 0, y = 0, z = 0, seg = 18) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, hh, seg), m); mesh.position.set(x, y + hh / 2, z); g.add(mesh); return mesh;
}
// persegi dikurangi persegi lain -> sampai 4 potongan
function cutRect([x0, x1, d0, d1], [hx0, hx1, hd0, hd1]) {
  if (hx1 <= x0 || hx0 >= x1 || hd1 <= d0 || hd0 >= d1) return [[x0, x1, d0, d1]];
  const out = [];
  const cx0 = Math.max(x0, hx0), cx1 = Math.min(x1, hx1), cd0 = Math.max(d0, hd0), cd1 = Math.min(d1, hd1);
  if (cd0 > d0) out.push([x0, x1, d0, cd0]);
  if (cd1 < d1) out.push([x0, x1, cd1, d1]);
  if (cx0 > x0) out.push([x0, cx0, cd0, cd1]);
  if (cx1 < x1) out.push([cx1, x1, cd0, cd1]);
  return out;
}

