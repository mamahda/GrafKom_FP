// =====================================================================
// Rumah 3 — rumah baru 2 lantai 6 x 20 m (unit kiri rumah kopel), dibangun prosedural di Three.js
// Tampak depan mengikuti foto (public/images/rumah-3/01.jpeg). Denah, ukuran ruang,
// dan isi rumah adalah DATA DUMMY (foto hanya ada tampak depan).
//
// Konvensi sama dengan Rumah A (RumahA/README_RumahA.md):
//   1 unit = 1 m, origin = pojok depan-kiri kavling, fasad menghadap +Z, rumah memanjang ke -Z.
//   Data denah memakai koordinat (x, d): d = jarak dari batas depan kavling, z = -d.
//   GRP_*, SWAP_Lantai_/SWAP_Dinding_<Ruang>, PLAFON_<Ruang>, PINTU_* (origin di engsel),
//   LAMPU_<Ruang>_*, KACA*/KUSEN*, HOTSPOT_<Ruang>, CAM_<Nama>(_Target), LUAR_*.
// Tambahan Rumah 3: TANGGA_* dan AMBANG_* (permukaan injak), userData.lantai di HOTSPOT_.
// =====================================================================
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { textTex } from "./tekstur.js";
import { semak } from "./lingkungan.js";

const T = 0.15,
  h = T / 2; // tebal dinding
const R = 3.6 / 22; // tinggi anak tangga (22 tanjakan, 0,20 -> 3,80)
// lantai: y = muka lantai, top = puncak dinding, ceil = plafon
export const LV = {
  1: { y: 0.2, top: 3.8, ceil: 3.4 },
  2: { y: 3.8, top: 6.8, ceil: 6.8 },
};

// ------------------------------------------------------------ DATA DENAH (dummy)
// rects: [x0, x1, d0, d1] bersih (sisi dalam dinding). open: sisi tanpa dinding (antar ruang terbuka).
export const ROOMS = [
  // ---- Lantai 1
  {
    kode: "RuangTamu",
    judul: "Ruang Tamu",
    lt: 1,
    rects: [[0.15, 3.4, 4.65, 8.4]],
    desk: "Pintu utama kayu diapit kaca tinggi, terhubung lebar ke ruang keluarga.",
  },
  {
    kode: "Kamar1",
    judul: "Kamar Tidur 4 (Tamu)",
    lt: 1,
    kt: 1,
    rects: [[3.55, 5.85, 4.65, 8.4]],
    desk: "Kamar di lantai bawah untuk tamu atau orang tua, jendela kaca besar ke depan.",
  },
  {
    kode: "RuangKeluarga",
    judul: "Ruang Keluarga & Tangga",
    lt: 1,
    rects: [
      [2.15, 5.85, 8.55, 12.45],
      [0.15, 2.15, 8.55, 12.45],
    ],
    open: [
      { r: 0, e: "d1" },
      { r: 0, e: "x0" },
      { r: 1, e: "x1" },
      { r: 1, e: "d1", a: [1.95, 2.15] },
    ],
    plafon: [0],
    desk: "Ruang keluarga terbuka dengan tangga U dan void dua lantai berskylight.",
  },
  {
    kode: "RuangMakan",
    judul: "Ruang Makan",
    lt: 1,
    rects: [[1.95, 5.85, 12.45, 14.5]],
    open: [{ r: 0, e: "d0" }],
    desk: "Meja makan 6 kursi dengan dua lampu gantung, menyatu dengan ruang keluarga.",
  },
  {
    kode: "KamarMandi1",
    judul: "Kamar Mandi 1",
    lt: 1,
    km: 1,
    rects: [[0.15, 1.8, 12.6, 14.5]],
    keramik: true,
    desk: "Shower berpartisi kaca, kloset duduk, wastafel bercermin.",
  },
  {
    kode: "Dapur",
    judul: "Dapur",
    lt: 1,
    rects: [[0.15, 5.85, 14.65, 17.3]],
    desk: "Kitchen set sepanjang 2,4 m, meja pulau dengan kursi bar, kulkas dua pintu.",
  },
  {
    kode: "KamarART",
    judul: "Kamar ART",
    lt: 1,
    art: 1,
    rects: [[0.15, 2.4, 17.45, 19.25]],
    desk: "Kamar asisten rumah tangga dengan jendela ke belakang.",
  },
  {
    kode: "KamarMandiART",
    judul: "KM ART",
    lt: 1,
    kmart: 1,
    rects: [[2.55, 3.75, 17.45, 19.25]],
    keramik: true,
    desk: "Kamar mandi asisten rumah tangga.",
  },
  {
    kode: "AreaCuci",
    judul: "Area Cuci & Jemur",
    lt: 1,
    rects: [[3.9, 5.85, 17.45, 19.25]],
    keramik: true,
    desk: "Mesin cuci, bak cuci, jemuran; dinding roster untuk sirkulasi udara.",
  },
  // ---- Lantai 2
  {
    kode: "KamarUtama",
    judul: "Kamar Tidur Utama",
    lt: 2,
    kt: 1,
    rects: [[0.15, 5.85, 4.65, 7.6]],
    desk: "Kamar utama dengan balkon kaca, jendela tinggi, dan kamar mandi dalam.",
  },
  {
    kode: "KamarMandiUtama",
    judul: "KM Dalam",
    lt: 2,
    km: 1,
    rects: [[3.6, 5.85, 7.75, 10.0]],
    keramik: true,
    desk: "Kamar mandi dalam kamar utama: shower kaca, wastafel, kloset.",
  },
  {
    kode: "RuangKeluargaAtas",
    judul: "Ruang Keluarga Atas",
    lt: 2,
    rects: [
      [0.15, 3.45, 7.75, 12.45],
      [1.95, 3.45, 12.45, 14.5],
      [3.45, 5.85, 10.15, 14.5],
    ],
    open: [
      { r: 0, e: "d1", a: [1.95, 3.45] },
      { r: 0, e: "x1", a: [10.15, 12.45] },
      { r: 1, e: "d0" },
      { r: 1, e: "x1" },
      { r: 2, e: "x0" },
    ],
    holes: [[0.15, 2.15, 8.75, 12.45]],
    pusat: [2.8, 9.6],
    desk: "Hall lantai atas di tepi void tangga, sudut santai keluarga.",
  },
  {
    kode: "KamarMandi2",
    judul: "Kamar Mandi 2",
    lt: 2,
    km: 1,
    rects: [[0.15, 1.8, 12.6, 14.5]],
    keramik: true,
    desk: "Kamar mandi bersama lantai atas.",
  },
  {
    kode: "Kamar2",
    judul: "Kamar Tidur 2",
    lt: 2,
    kt: 1,
    rects: [[0.15, 2.85, 14.65, 19.25]],
    desk: "Kamar dengan jendela ke belakang.",
  },
  {
    kode: "Kamar3",
    judul: "Kamar Tidur 3",
    lt: 2,
    kt: 1,
    rects: [[3.0, 5.85, 14.65, 19.25]],
    desk: "Kamar dengan jendela ke belakang.",
  },
];

// bukaan: ax 'x' = dinding sejajar sumbu x di d = at; ax 'd' = dinding sejajar d di x = at.
// a = rentang di sepanjang dinding, y = tinggi relatif muka lantai, sw = arah bukaan daun (+1 ke koordinat lebih besar)
export const OPENINGS = [
  // ---- Lantai 1 (tampak depan dari foto: kaca tinggi - pintu - dinding marmer menonjol - kaca besar)
  {
    id: "Tamu_Kaca",
    lt: 1,
    ax: "x",
    at: 4.575,
    a: [1.15, 2.2],
    y: [0.1, 2.6],
    k: "jendela",
  },
  {
    id: "Depan",
    lt: 1,
    ax: "x",
    at: 4.575,
    a: [2.25, 3.05],
    y: [0, 2.6],
    k: "pintuDepan",
    sw: 1,
  },
  {
    id: "Kamar1",
    lt: 1,
    ax: "x",
    at: 4.575,
    a: [3.95, 5.3],
    y: [0.3, 2.8],
    k: "jendela",
    cols: 2,
    rows: [0.72],
  },
  {
    id: "TamuKeluarga",
    lt: 1,
    ax: "x",
    at: 8.475,
    a: [0.2, 3.2],
    y: [0, 2.9],
    k: "bukaan",
  },
  {
    id: "Kamar1_Pintu",
    lt: 1,
    ax: "x",
    at: 8.475,
    a: [4.7, 5.5],
    y: [0, 2.2],
    k: "pintu",
    sw: -1,
  },
  {
    id: "KM1",
    lt: 1,
    ax: "d",
    at: 1.875,
    a: [12.8, 13.5],
    y: [0, 2.1],
    k: "pintu",
    sw: -1,
    putih: true,
  },
  {
    id: "MakanDapur",
    lt: 1,
    ax: "x",
    at: 14.575,
    a: [2.4, 4.6],
    y: [0, 2.9],
    k: "bukaan",
  },
  {
    id: "ART",
    lt: 1,
    ax: "x",
    at: 17.375,
    a: [1.45, 2.25],
    y: [0, 2.1],
    k: "pintu",
    sw: 1,
  },
  {
    id: "KMART",
    lt: 1,
    ax: "x",
    at: 17.375,
    a: [2.8, 3.5],
    y: [0, 2.1],
    k: "pintu",
    sw: 1,
    putih: true,
  },
  {
    id: "Cuci",
    lt: 1,
    ax: "x",
    at: 17.375,
    a: [4.4, 5.3],
    y: [0, 2.2],
    k: "pintu",
    sw: 1,
    kaca: true,
  },
  {
    id: "ART_Jendela",
    lt: 1,
    ax: "x",
    at: 19.325,
    a: [0.6, 1.6],
    y: [1.0, 2.2],
    k: "jendela",
    cols: 2,
  },
  {
    id: "KMART_Jendela",
    lt: 1,
    ax: "x",
    at: 19.325,
    a: [2.85, 3.45],
    y: [1.6, 2.2],
    k: "jendela",
    buram: true,
  },
  {
    id: "Roster",
    lt: 1,
    ax: "x",
    at: 19.325,
    a: [4.1, 5.7],
    y: [0.9, 2.7],
    k: "roster",
  },
  // ---- Lantai 2
  {
    id: "KU_Jendela",
    lt: 2,
    ax: "x",
    at: 4.575,
    a: [0.55, 1.8],
    y: [0.25, 2.75],
    k: "jendela",
    cols: 2,
    rows: [0.8],
  },
  {
    id: "Balkon",
    lt: 2,
    ax: "x",
    at: 4.575,
    a: [4.15, 5.85],
    y: [0, 2.75],
    k: "geser",
  },
  {
    id: "KU_Pintu",
    lt: 2,
    ax: "x",
    at: 7.675,
    a: [2.4, 3.2],
    y: [0, 2.2],
    k: "pintu",
    sw: -1,
  },
  {
    id: "KMU",
    lt: 2,
    ax: "x",
    at: 7.675,
    a: [4.6, 5.3],
    y: [0, 2.1],
    k: "pintu",
    sw: 1,
    putih: true,
  },
  {
    id: "KM2",
    lt: 2,
    ax: "d",
    at: 1.875,
    a: [12.9, 13.6],
    y: [0, 2.1],
    k: "pintu",
    sw: -1,
    putih: true,
  },
  {
    id: "K2_Pintu",
    lt: 2,
    ax: "x",
    at: 14.575,
    a: [2.0, 2.8],
    y: [0, 2.2],
    k: "pintu",
    sw: 1,
  },
  {
    id: "K3_Pintu",
    lt: 2,
    ax: "x",
    at: 14.575,
    a: [3.05, 3.85],
    y: [0, 2.2],
    k: "pintu",
    sw: 1,
  },
  {
    id: "K2_Jendela",
    lt: 2,
    ax: "x",
    at: 19.325,
    a: [0.7, 2.2],
    y: [0.9, 2.5],
    k: "jendela",
    cols: 2,
  },
  {
    id: "K3_Jendela",
    lt: 2,
    ax: "x",
    at: 19.325,
    a: [3.7, 5.2],
    y: [0.9, 2.5],
    k: "jendela",
    cols: 2,
  },
];

const areaOf = (r) =>
  r.rects.reduce((s, [x0, x1, d0, d1]) => s + (x1 - x0) * (d1 - d0), 0) -
  (r.holes || []).reduce((s, [x0, x1, d0, d1]) => s + (x1 - x0) * (d1 - d0), 0);

// cek mandiri denah: ruang tidak bertumpuk, jumlah kamar & luas cocok dengan data listing
export function cekDenah() {
  const ok = [];
  for (const lt of [1, 2]) {
    const rs = ROOMS.filter((r) => r.lt === lt).flatMap((r) =>
      r.rects.map((q) => ({ k: r.kode, q })),
    );
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const [a, b] = [rs[i].q, rs[j].q];
        const ov =
          Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 1e-6 &&
          Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 1e-6;
        console.assert(!ov, `ruang bertumpuk: ${rs[i].k} & ${rs[j].k}`);
        ok.push(!ov);
      }
  }
  const kt = ROOMS.filter((r) => r.kt).length,
    km = ROOMS.filter((r) => r.km).length;
  const art = ROOMS.filter((r) => r.art).length,
    kmart = ROOMS.filter((r) => r.kmart).length;
  console.assert(kt === 4 && art === 1, `kamar tidur ${kt}+${art}, harus 4+1`);
  console.assert(
    km === 3 && kmart === 1,
    `kamar mandi ${km}+${kmart}, harus 3+1`,
  );
  // luas bangunan kotor: 2 lantai 6 x 14,9 m, dikurangi void tangga, ditambah balkon
  const lb = 2 * 6 * 14.9 - 2.0 * 3.7 + 3.6 * 1.0;
  console.assert(
    lb > 170 && lb < 190,
    `luas bangunan ${lb.toFixed(1)} m², data 180 m²`,
  );
  const bersih = ROOMS.reduce((s, r) => s + areaOf(r), 0);
  console.assert(
    bersih > 140 && bersih < lb,
    `luas bersih ${bersih.toFixed(1)} m²`,
  );
  return { kt, art, km, kmart, lb, bersih, overlap: ok.includes(false) };
}

// ------------------------------------------------------------ geometri
function worldUV(g) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i), -p.getZ(i));
    else if (ax >= az)
      uv.setXY(i, -p.getZ(i) * Math.sign(n.getX(i)), p.getY(i));
    else uv.setXY(i, p.getX(i) * Math.sign(n.getZ(i)), p.getY(i));
  }
  return g;
}
function clean(g) {
  for (const k of Object.keys(g.attributes))
    if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv)
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(
        new Float32Array(g.attributes.position.count * 2),
        2,
      ),
    );
  g.clearGroups();
  return g;
}
export function merge(geos) {
  let gs = geos.map(clean);
  if (gs.some((g) => !g.index))
    gs = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  return gs.length === 1 ? gs[0] : mergeGeometries(gs, false);
}
// kotak dari rentang denah -> geometri dunia (UV dalam meter)
function kotak(x0, x1, y0, y1, d0, d1) {
  return worldUV(
    new THREE.BoxGeometry(x1 - x0, y1 - y0, d1 - d0).translate(
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      -(d0 + d1) / 2,
    ),
  );
}
function subtract(iv, a, b) {
  const out = [];
  for (const [p, q] of iv) {
    if (b <= p || a >= q) {
      out.push([p, q]);
      continue;
    }
    if (a > p) out.push([p, a]);
    if (b < q) out.push([b, q]);
  }
  return out;
}

// ------------------------------------------------------------ pembangun
export function buildRumah(M) {
  const root = new THREE.Group();
  root.name = "Rumah3";
  const G = {};
  for (const n of [
    "Struktur",
    "Lantai",
    "Plafon",
    "Atap",
    "Bukaan",
    "Fixture",
    "Furnitur",
    "Luar",
    "Penanda",
  ]) {
    G[n] = new THREE.Group();
    G[n].name = "GRP_" + n;
    root.add(G[n]);
  }
  const batches = new Map();
  const add = (name, grp, mat, geo) => {
    const key = name + "|" + mat.uuid;
    let b = batches.get(key);
    if (!b) batches.set(key, (b = { name, grp, mat, geos: [] }));
    b.geos.push(geo);
  };
  const box = (name, grp, mat, x0, x1, y0, y1, d0, d1) =>
    add(name, grp, mat, kotak(x0, x1, y0, y1, d0, d1));
  // dinding/strip dengan lubang: ax 'x' -> sepanjang x, tebal di d (s0..s1)
  function strip(name, grp, mat, ax, a0, a1, s0, s1, y0, y1, holes) {
    const cuts = [a0, a1];
    for (const o of holes)
      if (o.a1 > a0 && o.a0 < a1)
        cuts.push(Math.max(a0, o.a0), Math.min(a1, o.a1));
    const xs = [...new Set(cuts)].sort((p, q) => p - q);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i],
        b = xs[i + 1];
      if (b - a < 1e-4) continue;
      const m = (a + b) / 2;
      let iv = [[y0, y1]];
      for (const o of holes)
        if (o.a0 < m && o.a1 > m) iv = subtract(iv, o.y0, o.y1);
      for (const [p, q] of iv)
        if (q - p > 1e-4) {
          if (ax === "x") box(name, grp, mat, a, b, p, q, s0, s1);
          else box(name, grp, mat, s0, s1, p, q, a, b);
        }
    }
  }
  const holesFor = (lt, ax, s0, s1) =>
    OPENINGS.filter(
      (o) =>
        (lt === 0 || o.lt === lt) &&
        o.ax === ax &&
        o.at >= s0 - 0.01 &&
        o.at <= s1 + 0.01,
    ).map((o) => ({
      a0: o.a[0],
      a1: o.a[1],
      y0: LV[o.lt].y + o.y[0] - (o.y[0] === 0 ? 0.05 : 0),
      y1: LV[o.lt].y + o.y[1],
    }));

  const roomMat = {};
  // ================================================================ ruang: lantai, dinding dalam, plafon, plint
  for (const r of ROOMS) {
    const L = LV[r.lt];
    const wallMat = (r.keramik ? M.Keramik_Dinding : M.Dinding_Dalam).clone();
    wallMat.name = "MAT_Dinding_" + r.kode;
    const floorMat = (r.keramik ? M.Keramik_Abu : M.Lantai_Granit).clone();
    floorMat.name = "MAT_Lantai_" + r.kode;
    floorMat.userData.periode = (
      r.keramik ? M.Keramik_Abu : M.Lantai_Granit
    ).userData.periode;
    roomMat[r.kode] = { wallMat, floorMat };
    // lantai (dikurangi lubang void)
    for (const q of r.rects) {
      let parts = [q];
      for (const hq of r.holes || [])
        parts = parts.flatMap((p) => cutRect(p, hq));
      for (const [x0, x1, d0, d1] of parts)
        box(
          "SWAP_Lantai_" + r.kode,
          G.Lantai,
          floorMat,
          x0,
          x1,
          L.y - 0.04,
          L.y,
          d0,
          d1,
        );
    }
    // plafon satu sisi menghadap bawah (tak terlihat dari atas)
    r.rects.forEach((q, i) => {
      if (r.plafon && !r.plafon.includes(i)) return;
      let parts = [q];
      for (const hq of r.holes || [])
        parts = parts.flatMap((p) => cutRect(p, hq));
      for (const [x0, x1, d0, d1] of parts) {
        const g = new THREE.PlaneGeometry(x1 - x0, d1 - d0)
          .rotateX(Math.PI / 2)
          .translate((x0 + x1) / 2, L.ceil - 0.003, -(d0 + d1) / 2);
        add("PLAFON_" + r.kode, G.Plafon, M.Plafon, worldUV(g));
      }
    });
    // dinding: kulit setengah tebal di luar tiap sisi persegi
    r.rects.forEach((q, ri) => {
      const [x0, x1, d0, d1] = q;
      const openOf = (e) =>
        (r.open || [])
          .filter((o) => o.r === ri && o.e === e)
          .map((o) => o.a || (e[0] === "d" ? [x0, x1] : [d0, d1]));
      const openAt = (e, c) =>
        openOf(e).some(([p, s]) => c >= p - 1e-3 && c <= s + 1e-3);
      const E = {
        d0: {
          ax: "x",
          s: [d0 - h, d0],
          a: [x0, x1],
          c0: ["x0", d0],
          c1: ["x1", d0],
        },
        d1: {
          ax: "x",
          s: [d1, d1 + h],
          a: [x0, x1],
          c0: ["x0", d1],
          c1: ["x1", d1],
        },
        x0: {
          ax: "d",
          s: [x0 - h, x0],
          a: [d0, d1],
          c0: ["d0", x0],
          c1: ["d1", x0],
        },
        x1: {
          ax: "d",
          s: [x1, x1 + h],
          a: [d0, d1],
          c0: ["d0", x1],
          c1: ["d1", x1],
        },
      };
      for (const [e, w] of Object.entries(E)) {
        // perpanjang setengah tebal di ujung (mengisi sudut), kecuali sisi tegak lurusnya terbuka di sudut itu
        const a0 = w.a[0] - (openAt(...w.c0) ? 0 : h),
          a1 = w.a[1] + (openAt(...w.c1) ? 0 : h);
        const holes = holesFor(r.lt, w.ax, w.s[0], w.s[1]);
        for (const [p, s] of openOf(e))
          holes.push({
            a0: p <= w.a[0] + 1e-3 ? a0 - 1 : p,
            a1: s >= w.a[1] - 1e-3 ? a1 + 1 : s,
            y0: -1,
            y1: 99,
          });
        strip(
          "SWAP_Dinding_" + r.kode,
          G.Struktur,
          wallMat,
          w.ax,
          a0,
          a1,
          w.s[0],
          w.s[1],
          L.y - 0.04,
          L.top,
          holes,
        );
        // plint keramik 8 cm (terpotong di pintu)
        if (!r.keramik) {
          const inward = e === "d0" || e === "x0" ? 1 : -1,
            face = e === "d0" || e === "x0" ? w.s[1] : w.s[0];
          const ps = [face, face + inward * 0.012].sort((p, q) => p - q);
          strip(
            "DETAIL_Plint",
            G.Fixture,
            M.Lantai_Granit,
            w.ax,
            w.a[0],
            w.a[1],
            ps[0],
            ps[1],
            L.y,
            L.y + 0.08,
            holes.filter((o) => o.y0 <= L.y + 0.01),
          );
          // list plafon gypsum
          if (!r.plafon || r.plafon.includes(ri)) {
            const ps2 = [face, face + inward * 0.04].sort((p, q) => p - q);
            strip(
              "DETAIL_ListPlafon",
              G.Plafon,
              M.Plafon,
              w.ax,
              w.a[0],
              w.a[1],
              ps2[0],
              ps2[1],
              L.ceil - 0.07,
              L.ceil,
              holes.filter((o) => o.y0 < 0),
            );
          }
        }
      }
    });
    // lampu plafon (downlight): 1 per ±5 m² di persegi utama
    const [x0, x1, d0, d1] = r.rects[0];
    const nx = Math.max(1, Math.round((x1 - x0) / 2.2)),
      nd = Math.max(1, Math.round((d1 - d0) / 2.2));
    let li = 0;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nd; j++) {
        if (r.kode === "RuangMakan") continue; // ruang makan: lampu gantung
        const lx = x0 + ((i + 0.5) * (x1 - x0)) / nx,
          ld = d0 + ((j + 0.5) * (d1 - d0)) / nd;
        if (
          (r.holes || []).some(
            ([a, b, c, e]) => lx > a && lx < b && ld > c && ld < e,
          )
        )
          continue;
        lampu(`LAMPU_${r.kode}_${++li}`, r.kode, lx, L.ceil, ld);
      }
    // penanda ruang
    const [cx, cd] = r.pusat || [(x0 + x1) / 2, (d0 + d1) / 2];
    const hs = new THREE.Object3D();
    hs.name = "HOTSPOT_" + r.kode;
    hs.position.set(cx, L.y + 1.4, -cd);
    hs.userData = {
      judul: r.judul,
      luas_m2: +areaOf(r).toFixed(1),
      deskripsi: r.desk,
      lantai: r.lt,
      ruang: r.judul,
    };
    G.Penanda.add(hs);
  }
  function lampu(name, ruang, x, y, d, gantung = false) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(
        gantung ? 0.14 : 0.06,
        gantung ? 0.2 : 0.06,
        gantung ? 0.18 : 0.02,
        20,
      ),
      M.Lampu,
    );
    m.position.set(x, y - (gantung ? 0.8 : 0.012), -d);
    m.name = name;
    m.userData.ruang = ruang;
    G.Fixture.add(m);
    if (gantung) {
      const c = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.71, 4),
        M.Alu_Hitam,
      );
      c.position.set(x, y - 0.355, -d);
      c.name = "DETAIL_KabelLampu";
      G.Fixture.add(c);
    }
  }

  // ================================================================ cangkang luar (setengah tebal sisi luar)
  const Y_TOP = 7.1,
    LB = 6; // LB = lebar kavling
  {
    const front = holesFor(0, "x", 4.5, 4.575);
    strip(
      "STRUKTUR_Fasad_Putih",
      G.Struktur,
      M.Putih,
      "x",
      0,
      LB,
      4.5,
      4.575,
      0,
      3.3,
      front,
    );
    strip(
      "SWAP_Dinding_Luar",
      G.Struktur,
      M.Dinding_Luar,
      "x",
      0,
      LB,
      4.5,
      4.575,
      3.3,
      Y_TOP,
      front,
    );
    strip(
      "SWAP_Dinding_Luar",
      G.Struktur,
      M.Dinding_Luar,
      "x",
      0,
      LB,
      19.325,
      19.4,
      0,
      Y_TOP + 0.35,
      holesFor(0, "x", 19.325, 19.4),
    );
    strip(
      "SWAP_Dinding_Luar",
      G.Struktur,
      M.Dinding_Luar,
      "d",
      4.5,
      19.4,
      0,
      0.075,
      0,
      Y_TOP + 0.35,
      [],
    );
    strip(
      "SWAP_Dinding_Luar",
      G.Struktur,
      M.Dinding_Luar,
      "d",
      4.5,
      19.4,
      LB - 0.075,
      LB,
      0,
      Y_TOP + 0.35,
      [],
    );
    // pelat lantai
    box(
      "STRUKTUR_Pelat",
      G.Struktur,
      M.Beton_Halus,
      0.075,
      LB - 0.075,
      0,
      0.16,
      4.575,
      19.325,
    );
    for (const [x0, x1, d0, d1] of cutRect(
      [0.075, LB - 0.075, 4.575, 19.325],
      [0.15, 2.15, 8.75, 12.45],
    ))
      box(
        "AMBANG_PelatLt2",
        G.Struktur,
        M.Beton_Halus,
        x0,
        x1,
        3.55,
        3.76,
        d0,
        d1,
      ); // tepi void tidak menghalangi anak tangga teratas
  }

  // ================================================================ tangga U (beton, granit, railing kaca)
  {
    const tr = 0.27;
    const step = (id, x0, x1, dA, dB, top, prev) => {
      // anak tangga (injakan + tanjakan) = permukaan injak TANGGA_
      box(
        "TANGGA_Anak",
        G.Fixture,
        M.Lantai_Granit,
        x0,
        x1,
        top - 0.04,
        top,
        Math.min(dA, dB),
        Math.max(dA, dB),
      );
      const rd = dA < dB ? Math.min(dA, dB) : Math.max(dA, dB);
      box(
        "TANGGA_Anak",
        G.Fixture,
        M.Lantai_Granit,
        x0,
        x1,
        prev,
        top - 0.04,
        rd - 0.015,
        rd + 0.015,
      );
    };
    // naik 1: sepanjang dinding kiri, ke belakang
    for (let i = 0; i < 10; i++)
      step(
        "A" + i,
        0.15,
        1.1,
        8.75 + i * tr,
        8.75 + (i + 1) * tr,
        0.2 + (i + 1) * R,
        0.2 + i * R,
      );
    // bordes
    box(
      "TANGGA_Bordes",
      G.Fixture,
      M.Lantai_Granit,
      0.15,
      2.15,
      1.96,
      2.0,
      11.45,
      12.45,
    );
    box(
      "TANGGA_Badan",
      G.Fixture,
      M.Dinding_Dalam,
      0.15,
      2.15,
      0.16,
      1.96,
      11.45,
      12.45,
    ); // diinjak, bukan penghalang (tanjakan terakhir)
    // naik 2: kembali ke depan, tiba di lantai 2 (d 8,75)
    for (let j = 0; j < 10; j++)
      step(
        "B" + j,
        1.2,
        2.15,
        11.45 - j * tr,
        11.45 - (j + 1) * tr,
        2.0 + (j + 1) * R,
        2.0 + j * R,
      );
    // dinding tengah antar naik, menerus jadi pembatas void di lantai 2
    box(
      "STRUKTUR_TanggaDinding",
      G.Struktur,
      M.Dinding_Dalam,
      1.1,
      1.2,
      0.16,
      4.7,
      8.75,
      11.45,
    );
    // dinding bawah tangga naik 2 (sisi ruang keluarga) mengikuti kemiringan, + gudang bawah tangga
    const lineB = (d) => 2.0 + ((11.45 - d) / tr) * R; // muka anak tangga naik 2
    add(
      "STRUKTUR_TanggaDinding",
      G.Struktur,
      M.Dinding_Dalam,
      slopedX(
        2.15,
        2.25,
        8.75,
        12.45,
        () => 0.16,
        (d) => (d > 11.45 ? 2.0 : lineB(d)),
      ),
    );
    box(
      "STRUKTUR_TanggaDinding",
      G.Struktur,
      M.Dinding_Dalam,
      1.2,
      2.25,
      0.16,
      3.55,
      8.75,
      8.85,
    );
    const pg = new THREE.Group();
    pg.name = "FIX_PintuGudang";
    bxp(pg, 0.7, 2.0, 0.03, M.Pintu_Dalam, 1.67, 0.2, -8.735);
    bxp(pg, 0.02, 0.18, 0.03, M.Krom, 1.4, 1.0, -8.71);
    furn("FIX_PintuGudang", pg, G.Fixture);
    // railing kaca miring di atas dinding bawah tangga + railing void lantai 2
    add(
      "KACA_RailingTangga",
      G.Bukaan,
      M.Kaca,
      slopedX(
        2.18,
        2.2,
        8.75,
        12.45,
        (d) => (d > 11.45 ? 2.0 : lineB(d)),
        (d) => (d > 11.45 ? 2.0 : lineB(d)) + 0.95,
      ),
    );
    add(
      "DETAIL_Pegangan",
      G.Fixture,
      M.Alu_Hitam,
      slopedX(
        2.17,
        2.21,
        8.75,
        12.45,
        (d) => (d > 11.45 ? 2.0 : lineB(d)) + 0.95,
        (d) => (d > 11.45 ? 2.0 : lineB(d)) + 0.99,
      ),
    );
    box(
      "KACA_RailingVoid",
      G.Bukaan,
      M.Kaca,
      2.17,
      2.19,
      3.8,
      4.8,
      8.85,
      12.45,
    );
    box("KACA_RailingVoid", G.Bukaan, M.Kaca, 0.15, 1.1, 3.8, 4.8, 8.74, 8.76);
    box(
      "DETAIL_Pegangan",
      G.Fixture,
      M.Alu_Hitam,
      2.16,
      2.2,
      4.8,
      4.84,
      8.85,
      12.45,
    );
    box(
      "DETAIL_Pegangan",
      G.Fixture,
      M.Alu_Hitam,
      0.15,
      1.1,
      4.8,
      4.84,
      8.73,
      8.77,
    );
  }
  function slopedX(x0, x1, d0, d1, yb, yt) {
    // prisma sepanjang d dengan tinggi bawah/atas berubah (dibagi per 0,27 m supaya tangga rapi)
    const gs = [],
      n = Math.ceil((d1 - d0) / 0.135);
    for (let i = 0; i < n; i++) {
      const a = d0 + ((d1 - d0) * i) / n,
        b = d0 + ((d1 - d0) * (i + 1)) / n,
        m = (a + b) / 2;
      const y0 = yb(m),
        y1 = yt(m);
      if (y1 - y0 > 0.005) gs.push(kotak(x0, x1, y0, y1, a, b));
    }
    return merge(gs);
  }

  // ================================================================ bukaan: kusen, kaca, daun pintu
  for (const o of OPENINGS) {
    const L = LV[o.lt],
      y0 = L.y + o.y[0],
      y1 = L.y + o.y[1],
      [a0, a1] = o.a,
      c = o.at;
    const along = (p0, p1, q0, q1, yy0, yy1) =>
      o.ax === "x"
        ? kotak(p0, p1, yy0, yy1, q0, q1)
        : kotak(q0, q1, yy0, yy1, p0, p1);
    const ext = o.at < 5 || o.at > 19;
    const kmat =
      o.merah || o.k === "pintuDepan"
        ? M.Kusen_Merah
        : o.k === "pintu"
          ? M.Kabinet_Putih
          : M.Alu_Hitam;
    const id = `${o.id}`;
    // ambang lantai di pintu/bukaan (permukaan injak)
    if (o.y[0] === 0)
      add(
        "AMBANG_" + id,
        G.Lantai,
        o.lt === 1 && ext ? M.Marmer : M.Lantai_Granit,
        along(a0, a1, c - h, c + h, L.y - 0.04, L.y),
      );
    if (o.k === "bukaan") continue;
    if (o.k === "roster") {
      // roster beton (kotak berlubang) sebagai dinding ventilasi
      const gs = [];
      for (let x = a0; x < a1 - 0.01; x += 0.2)
        for (let y = y0; y < y1 - 0.01; y += 0.2) {
          gs.push(
            along(x, x + 0.2, c - h, c + h, y, y + 0.025),
            along(x, x + 0.025, c - h, c + h, y, y + 0.2),
          );
        }
      gs.push(
        along(a0, a1, c - h, c + h, y1 - 0.025, y1),
        along(a1 - 0.025, a1, c - h, c + h, y0, y1),
      );
      add("KUSEN_Roster", G.Bukaan, M.Roster, merge(gs));
      continue;
    }
    const fw = 0.05,
      fd = 0.08;
    const frame = [];
    frame.push(
      along(a0, a0 + fw, c - fd / 2, c + fd / 2, y0, y1),
      along(a1 - fw, a1, c - fd / 2, c + fd / 2, y0, y1),
      along(a0, a1, c - fd / 2, c + fd / 2, y1 - fw, y1),
    );
    if (o.k === "jendela" || o.k === "geser") {
      frame.push(along(a0, a1, c - fd / 2, c + fd / 2, y0, y0 + fw));
      const cols = o.cols || 1;
      for (let i = 1; i < cols; i++) {
        const x = a0 + ((a1 - a0) * i) / cols;
        frame.push(along(x - 0.025, x + 0.025, c - fd / 2, c + fd / 2, y0, y1));
      }
      for (const f of o.rows || []) {
        const y = y0 + (y1 - y0) * (1 - f);
        frame.push(along(a0, a1, c - fd / 2, c + fd / 2, y - 0.025, y + 0.025));
      }
      if (o.k === "geser") {
        // pintu geser kaca 2 daun: daun kanan digeser ke belakang daun kiri (setengah terbuka ke balkon)
        const mid = (a0 + a1) / 2,
          cw = 0.045;
        const leaf = (p0, p1, off) => {
          const gs = [
            along(p0, p0 + cw, c + off - 0.02, c + off + 0.02, y0, y1),
            along(p1 - cw, p1, c + off - 0.02, c + off + 0.02, y0, y1),
            along(p0, p1, c + off - 0.02, c + off + 0.02, y0, y0 + 0.08),
            along(p0, p1, c + off - 0.02, c + off + 0.02, y1 - cw, y1),
            along(p0, p1, c + off - 0.02, c + off + 0.02, y0 + 0.95, y0 + 0.99),
          ];
          frame.push(...gs);
          add(
            "KACA_" + id,
            G.Bukaan,
            M.Kaca,
            along(
              p0 + cw,
              p1 - cw,
              c + off - 0.005,
              c + off + 0.005,
              y0 + 0.08,
              y1 - cw,
            ),
          );
        };
        frame.length = 3; // tanpa ambang/mullion jendela
        frame.push(
          along(a0, a1, c - fd / 2, c + fd / 2, y0 - 0.01, y0 + 0.012),
        );
        leaf(a0 + fw, mid + 0.03, -0.022);
        leaf(a0 + fw + 0.04, mid + 0.07, 0.022);
      } else {
        add(
          "KACA_" + id,
          G.Bukaan,
          o.buram ? M.Kaca_Buram : M.Kaca,
          along(a0 + fw, a1 - fw, c - 0.005, c + 0.005, y0 + fw, y1 - fw),
        );
        // ambang jendela marmer di sisi dalam
        if (!o.merah)
          add(
            "DETAIL_AmbangJendela",
            G.Fixture,
            M.Marmer,
            along(
              a0 - 0.03,
              a1 + 0.03,
              c + (o.at < 10 ? h : -h - 0.04),
              c + (o.at < 10 ? h + 0.04 : -h),
              y0 - 0.025,
              y0,
            ),
          );
      }
    }
    add("KUSEN_" + id, G.Bukaan, kmat, merge(frame));
    if (o.k === "pintu" || o.k === "pintuDepan") pintu(o, y0, y1);
  }
  function pintu(o, y0, y1) {
    const [a0, a1] = o.a,
      w = a1 - a0 - 0.1,
      H = y1 - y0 - 0.06;
    // engsel & arah daun dari sisi bukaan (lihat README: rotasi +90° = terbuka)
    let hx, hz, v;
    if (o.ax === "x") {
      v = [o.sw, 0];
      hx = o.sw > 0 ? a0 + 0.05 : a1 - 0.05;
      hz = -o.at;
    } else {
      v = [0, o.sw];
      hx = o.at;
      hz = o.sw > 0 ? -(a1 - 0.05) : -(a0 + 0.05);
    }
    const closed = Math.atan2(-v[1], v[0]);
    const g = new THREE.Group();
    g.name = "PINTU_" + o.id;
    g.position.set(hx, y0 + 0.005, hz);
    g.rotation.y = closed + Math.PI / 2;
    g.userData.sudut_buka_deg = 90;
    const depan = o.k === "pintuDepan";
    const mat = depan
      ? M.Kayu_Pintu_Depan
      : o.putih
        ? M.Pintu_Dalam
        : o.kaca
          ? M.Alu_Hitam
          : M.Kayu_Pintu;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, H, 0.04), mat);
    leaf.position.set(w / 2, H / 2, 0);
    leaf.name = `PINTU_${o.id}_Daun`;
    g.add(leaf);
    if (o.kaca) {
      const k = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.12, H - 0.2, 0.045),
        M.Kaca,
      );
      k.position.set(w / 2, H / 2 + 0.03, 0);
      k.name = `KACA_${o.id}_Daun`;
      g.add(k);
    }
    if (depan) {
      // alur vertikal pintu kayu
      for (let i = 1; i < 6; i++) {
        const s = new THREE.Mesh(
          new THREE.BoxGeometry(0.008, H - 0.3, 0.044),
          M.Alu_Hitam,
        );
        s.position.set((i * w) / 6, H / 2, 0);
        s.name = `PINTU_${o.id}_Alur`;
        g.add(s);
      }
    }
    // gagang
    for (const sz of [-1, 1]) {
      const hd = new THREE.Mesh(
        new THREE.BoxGeometry(depan ? 0.025 : 0.12, depan ? 0.9 : 0.02, 0.025),
        M.Krom,
      );
      hd.position.set(w - 0.09, depan ? 1.1 : 1.0, sz * 0.04);
      hd.name = `PINTU_${o.id}_Gagang`;
      g.add(hd);
    }
    g.traverse((m) => {
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
    });
    G.Bukaan.add(g);
  }

  // ================================================================ FASAD (sesuai foto: unit kiri rumah kopel, proporsi dari foto lebar)
  {
    // sirip beton charcoal di kiri, tepi depan miring ke depan di atas, sisi kiri putih
    const sirip = (x0, x1) => {
      const fg = new THREE.BoxGeometry(1, 1, 1);
      const p = fg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const top = p.getY(i) > 0,
          front = p.getZ(i) > 0;
        p.setXYZ(
          i,
          p.getX(i) > 0 ? x1 : x0,
          top ? 7.9 : 0,
          front ? -(top ? 2.9 : 3.6) : -4.5,
        );
      }
      fg.computeVertexNormals();
      return worldUV(fg);
    };
    add("LUAR_Sirip", G.Struktur, M.Putih, sirip(0, 0.02));
    add("LUAR_Sirip", G.Struktur, M.Charcoal, sirip(0.02, 0.3));
    // kanopi beton putih lantai 1 (menerus ke unit kembar) + downlight teras
    box("LUAR_Kanopi", G.Luar, M.Putih, 0.3, LB, 3.1, 3.3, 3.0, 4.5);
    [1.3, 3.0, 4.7].forEach((x, i) =>
      lampu("LAMPU_Teras_" + (i + 1), "Teras", x, 3.1, 3.7),
    );
    // dinding marmer abu yang sedikit menonjol (15 cm) di antara pintu dan kaca kamar, + pelapis marmer tepi kanan
    box("LUAR_Marmer", G.Luar, M.Marmer, 3.08, 3.92, 0.2, 3.1, 4.35, 4.5);
    box("LUAR_Marmer", G.Luar, M.Marmer, 5.35, 5.88, 0.2, 3.1, 4.47, 4.5);
    // nomor rumah: di dinding marmer yang menonjol, di sisi kaca
    const no = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.26),
      new THREE.MeshStandardMaterial({
        name: "MAT_NoRumah",
        map: textTex("7", {
          w: 256,
          h: 256,
          font: '700 170px "Plus Jakarta Sans", sans-serif',
          bg: "#1e1f21",
        }),
        roughness: 0.5,
      }),
    );
    no.position.set(3.72, 2.25, -4.345);
    no.name = "LUAR_NoRumah";
    G.Luar.add(no);
    // bingkai balkon putih menonjol 1 m (menerus dengan bingkai unit kembar)
    for (const [x0, x1, y0, y1] of [
      [2.0, 2.2, 3.45, 6.8],
      [LB - 0.2, LB, 3.45, 6.8],
      [2.0, LB, 6.55, 6.8],
      [2.0, LB, 3.45, 3.72],
    ])
      box("LUAR_BingkaiBalkon", G.Struktur, M.Putih, x0, x1, y0, y1, 3.5, 4.5);
    box(
      "LUAR_Balkon",
      G.Luar,
      M.Lantai_Granit,
      2.2,
      LB - 0.2,
      3.72,
      3.75,
      3.5,
      4.5,
    );
    box("KACA_Balkon", G.Bukaan, M.Kaca, 2.2, LB - 0.2, 3.75, 4.8, 3.53, 3.55);
    box(
      "LUAR_Railing",
      G.Luar,
      M.Alu_Hitam,
      2.2,
      LB - 0.2,
      4.8,
      4.835,
      3.51,
      3.57,
    );
    box(
      "LUAR_Railing",
      G.Luar,
      M.Alu_Hitam,
      2.2,
      LB - 0.2,
      3.75,
      3.78,
      3.52,
      3.56,
    );
    // pelapis kayu vertikal (merah kecoklatan) di dinding kamar utama
    box("LUAR_KayuLatar", G.Luar, M.Charcoal, 2.2, 4.15, 3.8, 6.55, 4.485, 4.5);
    for (let x = 2.2; x < 4.14; x += 0.1)
      box(
        "LUAR_Kayu",
        G.Luar,
        M.Kayu_Fasad,
        x + 0.006,
        Math.min(x + 0.094, 4.15),
        3.8,
        6.55,
        4.465,
        4.487,
      );
    // tiang baja ramping di batas kavling (bersama unit kembar), menjulang di atas atap
    box("LUAR_Tiang", G.Luar, M.Charcoal, LB - 0.12, LB, 0, 8.5, 3.18, 3.3);
    // atap datar: pelat, overstek depan (plafon putih, lis charcoal), parapet, skylight di atas void
    for (const [x0, x1, d0, d1] of cutRect(
      [0, LB, 4.5, 19.4],
      [0.25, 2.05, 8.85, 12.35],
    ))
      box("ATAP_Pelat", G.Atap, M.Beton_Halus, x0, x1, 6.8, Y_TOP, d0, d1);
    box(
      "ATAP_Membran",
      G.Atap,
      M.Atap_Membran,
      0.15,
      LB - 0.15,
      Y_TOP,
      Y_TOP + 0.01,
      4.5,
      8.85,
    );
    box(
      "ATAP_Membran",
      G.Atap,
      M.Atap_Membran,
      0.15,
      LB - 0.15,
      Y_TOP,
      Y_TOP + 0.01,
      12.35,
      19.25,
    );
    box(
      "ATAP_Membran",
      G.Atap,
      M.Atap_Membran,
      2.05,
      LB - 0.15,
      Y_TOP,
      Y_TOP + 0.01,
      8.85,
      12.35,
    );
    box("ATAP_Overstek", G.Atap, M.Putih, 0, LB, 7.0, 7.2, 3.3, 4.5);
    box("ATAP_Lis", G.Atap, M.Charcoal, 0, LB, 7.0, 7.34, 3.26, 3.32);
    box("ATAP_Lis", G.Atap, M.Charcoal, 0, LB, 7.2, 7.26, 3.3, 4.5);
    box("ATAP_Parapet", G.Atap, M.Charcoal, 0, LB, Y_TOP, 7.42, 4.5, 4.62);
    box("KACA_Skylight", G.Atap, M.Kaca, 0.25, 2.05, 7.18, 7.2, 8.85, 12.35);
    for (const [x0, x1, d0, d1] of [
      [0.2, 2.1, 8.8, 8.9],
      [0.2, 2.1, 12.3, 12.4],
      [0.2, 0.3, 8.8, 12.4],
      [2.0, 2.1, 8.8, 12.4],
    ])
      box("ATAP_Skylight", G.Atap, M.Alu_Hitam, x0, x1, Y_TOP, 7.24, d0, d1);
    // toren air & unit AC luar di atap
    const tor = new THREE.Group();
    cylp(tor, 0.55, 0.55, 1.2, M.Plastik_Putih, 0, 0.35, 0);
    cylp(tor, 0.2, 0.25, 0.12, M.Plastik_Putih, 0, 1.55, 0);
    bxp(tor, 1.3, 0.35, 1.3, M.Beton_Halus, 0, 0, 0);
    tor.position.set(4.6, Y_TOP, -17.8);
    furn("ATAP_Toren", tor, G.Atap);
    for (const [x, d] of [
      [1.0, 16.5],
      [1.0, 17.6],
      [4.6, 15.4],
    ]) {
      const ac = new THREE.Group();
      bxp(ac, 0.8, 0.55, 0.3, M.Plastik_Putih, 0, 0.1, 0);
      const fan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20).rotateX(Math.PI / 2),
        M.Alu_Hitam,
      );
      fan.position.set(-0.12, 0.38, 0.155);
      ac.add(fan);
      bxp(ac, 0.7, 0.1, 0.25, M.Alu_Hitam, 0, 0, 0);
      ac.position.set(x, Y_TOP, -d);
      furn("ATAP_AC", ac, G.Atap);
    }
  }

  // ================================================================ HALAMAN DEPAN: carport, teras, pagar
  {
    box("LUAR_Carport", G.Luar, M.Beton, 0, LB, 0, 0.05, 0.08, 4.5);
    box("LUAR_Teras", G.Luar, M.Lantai_Granit, 0.3, 4.0, 0.05, 0.15, 3.6, 4.5);
    box("LUAR_TamanDepan", G.Luar, M.Charcoal, 0.3, 1.2, 0.05, 0.32, 2.4, 3.45);
    box("LUAR_TamanDepan", G.Luar, M.Tanah, 0.34, 1.16, 0.32, 0.33, 2.44, 3.41);
    const bush = semak(M, "pucukmerah", 0.8, 0.9, 11);
    bush.position.set(0.75, 0.33, -2.92);
    bush.name = "LUAR_Tanaman_Kartu_Depan";
    G.Luar.add(bush);
    // pagar besi charcoal 2,2 m: bawah kisi horizontal rapat, atas jeruji vertikal ramping
    const panel = (w) => {
      const gs = [],
        b = (x0, x1, y0, y1, z0 = -0.02, z1 = 0.02) =>
          gs.push(
            worldUV(
              new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate(
                (x0 + x1) / 2,
                (y0 + y1) / 2,
                (z0 + z1) / 2,
              ),
            ),
          );
      b(0, w, 0.06, 0.11);
      b(0, w, 2.15, 2.2);
      b(0, 0.04, 0.06, 2.2);
      b(w - 0.04, w, 0.06, 2.2);
      b(0, w, 0.95, 1.0);
      for (let y = 0.11; y < 0.94; y += 0.168)
        b(0.04, w - 0.04, y + 0.008, y + 0.16, -0.015, 0.015);
      for (let x = 0.07; x < w - 0.05; x += 0.065)
        b(x, x + 0.02, 1.0, 2.15, -0.01, 0.01);
      return merge(gs);
    };
    for (const x of [0, 1.5, LB - 0.1])
      box("LUAR_Pagar", G.Luar, M.Besi_Pagar, x, x + 0.1, 0, 2.28, 0, 0.1);
    // pagar geser (tertutup) dengan roda & rel
    add(
      "LUAR_Pagar",
      G.Luar,
      M.Besi_Pagar,
      panel(LB - 0.1 - 1.6).translate(1.6, 0, -0.05),
    );
    box("LUAR_Pagar", G.Luar, M.Alu_Hitam, 1.0, LB, 0, 0.02, 0.02, 0.08);
    for (const x of [1.8, 3.7, 5.6])
      add(
        "LUAR_Pagar",
        G.Luar,
        M.Alu_Hitam,
        new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16)
          .rotateX(Math.PI / 2)
          .translate(x, 0.06, -0.05),
      );
    // pintu pagar pejalan kaki (bisa dibuka, ikut tombol "Pintu terbuka")
    const pp = new THREE.Group();
    pp.name = "PINTU_Pagar";
    pp.userData.sudut_buka_deg = 80;
    const pm = new THREE.Mesh(panel(1.38), M.Besi_Pagar);
    pm.name = "PINTU_Pagar_Daun";
    pm.castShadow = true;
    pp.add(pm);
    pp.position.set(0.11, 0.0, -0.05);
    pp.rotation.y = THREE.MathUtils.degToRad(80);
    G.Bukaan.add(pp);
  }

  // ================================================================ PERABOT TETAP
  // Seperti Rumah A: ruangan dimulai kosong. Yang terpasang hanya perabot bawaan rumah (kitchen set, sanitair,
  // area cuci, AC, lampu, gorden, set meja makan). Furnitur lepas dipilih pembeli lewat "Paket furnitur".
  const W = (x, d, lt, ry, obj, name, grp = G.Furnitur) => {
    obj.position.set(x, LV[lt].y, -d);
    obj.rotation.y = ry;
    furn(name, obj, grp);
  };
  const RX = Math.PI / 2; // hadap +x; -RX hadap -x; 0 hadap depan (+Z / jalan); Math.PI hadap belakang
  // ---- lantai 1
  ac("FIX_AC_Tamu", 0.15, 6.6, 1, RX);
  ac("FIX_AC_K1", LB - 0.15, 6.6, 1, -RX, 2.65);
  ac("FIX_AC_Keluarga", LB - 0.15, 9.3, 1, -RX, 2.75);
  W(3.9, 13.45, 1, 0, mejaMakan(), "FURN_MejaMakan");
  lampu(
    "LAMPU_RuangMakan_Gantung1",
    "RuangMakan",
    3.45,
    LV[1].ceil,
    13.45,
    true,
  );
  lampu(
    "LAMPU_RuangMakan_Gantung2",
    "RuangMakan",
    4.35,
    LV[1].ceil,
    13.45,
    true,
  );
  W(1.4, 14.5 - 0.3, 1, 0, kloset(), "FIX_Kloset_KM1");
  W(0.15 + 0.25, 13.0, 1, RX, wastafel(0.6), "FIX_Wastafel_KM1");
  shower("FIX_Shower_KM1", 1, 0.15, 1.05, 13.6, 14.5, "x1");
  W(LB - 0.15 - 0.3, 16.0, 1, -RX, kitchenSet(2.4), "FIX_KitchenSet");
  W(0.15 + 0.38, 15.1, 1, RX, kulkas(), "FIX_Kulkas");
  W(3.4, 15.95, 1, 0, mejaPulau(1.6), "FIX_MejaPulau");
  for (const x of [2.9, 3.4, 3.9])
    W(x, 15.35, 1, Math.PI, kursiBar(), "FIX_KursiBar");
  W(3.4, 19.25 - 0.3, 1, 0, kloset(), "FIX_Kloset_KMART");
  shower("FIX_Shower_KMART", 1, 2.55, 3.1, 18.25, 19.25, null);
  W(LB - 0.15 - 0.33, 18.9, 1, -RX, mesinCuci(), "FIX_MesinCuci");
  W(LB - 0.15 - 0.3, 18.2, 1, -RX, bakCuci(), "FIX_BakCuci");
  W(4.5, 18.85, 1, 0, jemuran(), "FIX_Jemuran");
  ac("FIX_AC_ART", 0.15, 18.3, 1, RX, 2.6);
  // ---- lantai 2
  ac("FIX_AC_KU", 0.15, 6.1, 2, RX, 2.75);
  W(4.05, 10.0 - 0.3, 2, 0, kloset(), "FIX_Kloset_KMU");
  W(LB - 0.15 - 0.25, 8.45, 2, -RX, wastafel(0.9), "FIX_Wastafel_KMU");
  shower("FIX_Shower_KMU", 2, 4.65, 5.85, 9.0, 10.0, "x0d0");
  W(1.4, 14.5 - 0.3, 2, 0, kloset(), "FIX_Kloset_KM2");
  W(0.15 + 0.25, 13.1, 2, RX, wastafel(0.6), "FIX_Wastafel_KM2");
  shower("FIX_Shower_KM2", 2, 0.15, 1.05, 13.7, 14.5, "x1");
  ac("FIX_AC_Atas", LB - 0.15, 11.5, 2, -RX, 2.75);
  ac("FIX_AC_K2", 0.15, 17.0, 2, RX, 2.75);
  ac("FIX_AC_K3", LB - 0.15, 17.2, 2, -RX, 2.75);
  // ---- gorden linen di jendela
  for (const id of [
    "Kamar1",
    "KU_Jendela",
    "ART_Jendela",
    "K2_Jendela",
    "K3_Jendela",
    "Balkon",
  ])
    gorden(OPENINGS.find((o) => o.id === id));

  // ---- helper furnitur rumah 3
  function ac(name, x, d, lt, ry, y = 2.7) {
    const g = new THREE.Group();
    bxp(g, 0.85, 0.28, 0.2, M.Plastik_Putih, 0, 0, 0);
    bxp(g, 0.75, 0.02, 0.03, M.Alu_Hitam, 0, 0.03, 0.09);
    g.position.set(x + (ry > 0 ? 0.11 : -0.11), LV[lt].y + y, -d);
    g.rotation.y = ry;
    furn(name, g, G.Fixture);
  }
  function mejaMakan() {
    const g = new THREE.Group();
    bxp(g, 1.8, 0.04, 0.9, M.Kayu_Louver, 0, 0.72, 0);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        bxp(g, 0.06, 0.72, 0.06, M.Alu_Hitam, sx * 0.8, 0, sz * 0.37);
    const kursi = (x, z, ry) => {
      const c = new THREE.Group();
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          bxp(c, 0.03, 0.45, 0.03, M.Kayu_Pintu, sx * 0.19, 0, sz * 0.19);
      bxp(c, 0.44, 0.06, 0.44, M.Kain_Gorden, 0, 0.45, 0);
      bxp(c, 0.42, 0.45, 0.04, M.Kain_Gorden, 0, 0.51, -0.2);
      c.position.set(x, 0, z);
      c.rotation.y = ry;
      g.add(c);
    };
    for (const x of [-0.55, 0, 0.55]) {
      kursi(x, 0.62, Math.PI);
      kursi(x, -0.62, 0);
    }
    for (const x of [-0.3, 0.35])
      cylp(g, 0.06, 0.05, 0.16, M.Porselen, x, 0.76, 0);
    return g;
  }
  function kloset() {
    const g = new THREE.Group();
    cylp(g, 0.17, 0.14, 0.38, M.Porselen, 0, 0, 0.05);
    bxp(g, 0.38, 0.06, 0.46, M.Porselen, 0, 0.38, 0.03);
    bxp(g, 0.4, 0.4, 0.18, M.Porselen, 0, 0.4, -0.17);
    bxp(g, 0.06, 0.015, 0.03, M.Krom, 0.1, 0.8, -0.12);
    return g;
  }
  function wastafel(w) {
    const g = new THREE.Group();
    bxp(g, w, 0.45, 0.48, M.Kabinet_Kayu, 0, 0.35, 0);
    bxp(g, w + 0.02, 0.03, 0.5, M.Granit_Hitam, 0, 0.8, 0);
    cylp(g, 0.2, 0.16, 0.12, M.Porselen, 0, 0.83, 0.03);
    cylp(g, 0.015, 0.015, 0.22, M.Krom, 0, 0.83, -0.18);
    bxp(g, 0.025, 0.025, 0.12, M.Krom, 0, 1.03, -0.12);
    bxp(g, w, 0.8, 0.02, M.Cermin, 0, 1.15, -0.24);
    return g;
  }
  function shower(name, lt, x0, x1, d0, d1, sisi) {
    const y = LV[lt].y,
      gs = [];
    // tray & kepala shower
    add(name, G.Fixture, M.Granit_Hitam, kotak(x0, x1, y, y + 0.03, d0, d1));
    const cx = (x0 + x1) / 2,
      cd = (d0 + d1) / 2;
    add(
      name,
      G.Fixture,
      M.Krom,
      new THREE.CylinderGeometry(0.11, 0.11, 0.015, 20).translate(
        cx,
        y + 2.15,
        -cd,
      ),
    );
    add(
      name,
      G.Fixture,
      M.Krom,
      kotak(cx - 0.01, cx + 0.01, y + 2.15, y + 2.4, cd - 0.01, cd + 0.01),
    );
    if (sisi === "x1") gs.push(kotak(x1 - 0.01, x1, y + 0.03, y + 2.0, d0, d1));
    if (sisi === "x0d0")
      gs.push(
        kotak(x0, x0 + 0.01, y + 0.03, y + 2.0, d0, d1),
        kotak(x0, x1 - 0.6, y + 0.03, y + 2.0, d0, d0 + 0.01),
      );
    if (gs.length) add("KACA_" + name, G.Bukaan, M.Kaca, merge(gs));
  }
  function kitchenSet(len) {
    const g = new THREE.Group();
    bxp(g, len, 0.1, 0.55, M.Alu_Hitam, 0, 0, -0.02);
    bxp(g, len, 0.75, 0.6, M.Kabinet_Putih, 0, 0.1, 0);
    const n = Math.round(len / 0.6);
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + ((i + 0.5) * len) / n;
      bxp(g, len / n - 0.006, 0.72, 0.02, M.Kabinet_Kayu, x, 0.115, 0.3);
      bxp(g, 0.18, 0.015, 0.025, M.Alu_Hitam, x, 0.78, 0.32);
    }
    bxp(g, len, 0.03, 0.62, M.Granit_Hitam, 0, 0.85, 0.01);
    bxp(g, len, 0.6, 0.015, M.Keramik_Dinding, 0, 0.88, -0.3);
    // bak cuci + kran, kompor tanam, cooker hood, kabinet atas
    bxp(g, 0.6, 0.01, 0.42, M.Krom, -len / 2 + 0.55, 0.875, 0.02);
    cylp(g, 0.012, 0.012, 0.28, M.Krom, -len / 2 + 0.55, 0.88, -0.22);
    bxp(g, 0.02, 0.02, 0.18, M.Krom, -len / 2 + 0.55, 1.15, -0.15);
    bxp(g, 0.6, 0.012, 0.5, M.Granit_Hitam, len / 2 - 0.7, 0.88, 0.02);
    for (const [x, z] of [
      [-0.14, -0.1],
      [0.14, -0.1],
      [-0.14, 0.13],
      [0.14, 0.13],
    ])
      cylp(g, 0.07, 0.07, 0.01, M.Alu_Hitam, len / 2 - 0.7 + x, 0.892, z);
    bxp(g, 0.7, 0.12, 0.48, M.Krom, len / 2 - 0.7, 1.55, -0.05);
    bxp(g, 0.28, 0.55, 0.25, M.Krom, len / 2 - 0.7, 1.67, -0.17);
    for (const [x0, x1] of [
      [-len / 2, len / 2 - 1.1],
      [len / 2 - 0.3, len / 2],
    ]) {
      const w = x1 - x0;
      bxp(g, w, 0.7, 0.35, M.Kabinet_Putih, (x0 + x1) / 2, 1.5, -0.125);
      const k = Math.max(1, Math.round(w / 0.45));
      for (let i = 0; i < k; i++)
        bxp(
          g,
          w / k - 0.006,
          0.68,
          0.02,
          M.Kabinet_Kayu,
          x0 + ((i + 0.5) * w) / k,
          1.51,
          0.055,
        );
    }
    return g;
  }
  function kulkas() {
    const g = new THREE.Group();
    bxp(g, 0.75, 1.8, 0.7, M.Krom, 0, 0, 0);
    bxp(g, 0.004, 1.7, 0.01, M.Alu_Hitam, 0, 0.05, 0.351);
    for (const sx of [-1, 1])
      bxp(g, 0.02, 0.5, 0.03, M.Alu_Hitam, sx * 0.04, 0.9, 0.36);
    return g;
  }
  function mejaPulau(len) {
    const g = new THREE.Group();
    bxp(g, len, 0.85, 0.6, M.Kabinet_Kayu, 0, 0, 0);
    bxp(g, len + 0.1, 0.04, 0.9, M.Granit_Hitam, 0, 0.85, 0.12);
    return g;
  }
  function kursiBar() {
    const g = new THREE.Group();
    cylp(g, 0.2, 0.22, 0.02, M.Alu_Hitam, 0, 0, 0);
    cylp(g, 0.025, 0.025, 0.64, M.Alu_Hitam, 0, 0.02, 0);
    cylp(g, 0.19, 0.17, 0.06, M.Kain_Gorden, 0, 0.66, 0);
    return g;
  }
  function mesinCuci() {
    const g = new THREE.Group();
    bxp(g, 0.6, 0.85, 0.6, M.Plastik_Putih, 0, 0, 0);
    const d = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24).rotateX(Math.PI / 2),
      M.Alu_Hitam,
    );
    d.position.set(0, 0.45, 0.3);
    g.add(d);
    return g;
  }
  function bakCuci() {
    const g = new THREE.Group();
    bxp(g, 0.6, 0.8, 0.5, M.Beton_Halus, 0, 0, 0);
    bxp(g, 0.5, 0.02, 0.4, M.Krom, 0, 0.8, 0);
    cylp(g, 0.012, 0.012, 0.3, M.Krom, 0, 0.8, -0.2);
    return g;
  }
  function jemuran() {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) bxp(g, 0.03, 1.5, 0.5, M.Krom, sx * 0.55, 0, 0);
    for (const z of [-0.2, -0.07, 0.07, 0.2])
      bxp(g, 1.1, 0.015, 0.015, M.Krom, 0, 1.45, z);
    const kain = ["#b04a3f", "#3a5f8a", "#e6dfcf", "#6f8f5a"];
    kain.forEach((c, i) =>
      bxp(
        g,
        0.35,
        0.55,
        0.01,
        new THREE.MeshStandardMaterial({
          name: "MAT_Jemuran" + i,
          color: c,
          roughness: 1,
          side: THREE.DoubleSide,
        }),
        -0.35 + i * 0.25,
        0.9,
        -0.2 + (i % 4) * 0.13,
      ),
    );
    return g;
  }
  function gorden(o) {
    // dua panel kain berlipat (terbuka) + rel, di sisi dalam jendela
    const L = LV[o.lt],
      top = L.y + o.y[1] + 0.12,
      bot = L.y + 0.02,
      inner = o.at < 10 ? o.at + h + 0.06 : o.at - h - 0.06;
    const gs = [];
    const sisi = [
      [o.a[0] - 0.15, o.a[0] + 0.25],
      [o.a[1] - 0.25, o.a[1] + 0.15],
    ];
    for (const [p0, p1] of o.k === "geser" ? sisi.slice(0, 1) : sisi) {
      // pintu geser: gorden hanya di sisi daun tetap
      const w = p1 - p0,
        n = 10;
      const geo = new THREE.PlaneGeometry(w, top - bot, n * 2, 1);
      const pa = geo.attributes.position;
      for (let i = 0; i < pa.count; i++)
        pa.setZ(i, Math.sin((pa.getX(i) / w + 0.5) * n * Math.PI) * 0.035);
      geo.computeVertexNormals();
      geo.translate((p0 + p1) / 2, (top + bot) / 2, 0);
      if (o.ax === "x") geo.translate(0, 0, -inner);
      gs.push(geo);
    }
    add("FURN_Gorden_" + o.id, G.Furnitur, M.Kain_Gorden, merge(gs));
    add(
      "DETAIL_RelGorden",
      G.Fixture,
      M.Alu_Hitam,
      kotak(
        o.a[0] - 0.2,
        o.a[1] + 0.2,
        top,
        top + 0.025,
        inner - 0.015,
        inner + 0.015,
      ),
    );
  }

  // ================================================================ penanda kamera
  const cam = (n, p, t) => {
    const a = new THREE.Object3D();
    a.name = "CAM_" + n;
    a.position.set(...p);
    const b = new THREE.Object3D();
    b.name = "CAM_" + n + "_Target";
    b.position.set(...t);
    G.Penanda.add(a, b);
  };
  cam("Udara", [-11, 21, 15], [3, 2, -9]);
  cam("Eksterior", [3.1, 1.6, 6.2], [3, 3.9, -4.5]);
  cam("RuangTamu", [3.1, 1.8, -5.0], [0.7, 1.1, -7.6]);
  cam("RuangKeluarga", [2.7, 1.8, -8.9], [5.4, 1.1, -11.6]);
  cam("RuangMakan", [2.4, 1.8, -12.6], [4.6, 1.0, -14.2]);
  cam("Dapur", [1.0, 1.8, -14.9], [5.4, 1.0, -16.6]);
  cam("KamarUtama", [5.0, 5.4, -5.1], [0.9, 4.3, -6.6]);
  cam("Balkon", [2.6, 5.4, -3.75], [8, 3.2, 14]);
  cam("RuangKeluargaAtas", [1.6, 5.4, -8.1], [4.6, 4.2, -13.2]);
  cam("Kamar2", [2.5, 5.4, -15.1], [0.7, 4.2, -18.2]);
  cam("Kamar3", [3.3, 5.4, -15.1], [5.4, 4.2, -17.8]);
  cam("Gerbang", [-21, 1.8, 4.6], [-2, 3.2, -2.5]);

  // ================================================================ gabung per nama + material
  for (const b of batches.values()) {
    const mesh = new THREE.Mesh(merge(b.geos), b.mat);
    mesh.name = b.name;
    b.grp.add(mesh);
  }
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.receiveShadow = true;
    }
  });
  root.userData = {
    judul: "Rumah 3 — 2 lantai 6×20",
    kredit_tekstur:
      "Poly Haven (CC0): asphalt_02, gravel_embedded_concrete, beige_wall_001, grey_roof_01, oak_veneer_01, dark_wood, interior_tiles, patterned_paving_02, leafy_grass",
  };
  return root;

  // furnitur: gabungkan mesh per material jadi sedikit draw call, posisi dibakar ke geometri
  function furn(name, obj, grp) {
    obj.updateMatrixWorld(true);
    const per = new Map();
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (!per.has(o.material)) per.set(o.material, []);
      per.get(o.material).push(g);
    });
    for (const [m, gs] of per) {
      const mesh = new THREE.Mesh(merge(gs), m);
      mesh.name = name;
      grp.add(mesh);
    }
  }
}

// ------------------------------------------------------------ rumah kembar (kopel) di kanan
// Foto lebar: Rumah 3 adalah unit kiri dari rumah kopel; unit kanan = cerminan fasadnya di x = 6.
// Hanya kulit luar yang disalin (tanpa isi rumah); di balik kaca dipasang bidang tirai tertutup.
// Nama LINGKUNGAN_TetanggaSamping_* -> diperlakukan sebagai tetangga sebelah oleh lingkungan.js Rumah A
// (ikut tombol "Rumah tetangga", ikut terpotong di mode denah 3D).
const LUAR_RE =
  /^(STRUKTUR_Fasad_Putih|SWAP_Dinding_Luar|LUAR_(?!NoRumah)|ATAP_|PINTU_(Depan|Pagar)|LAMPU_Teras|(KUSEN|KACA)_(Depan|Tamu_Kaca|Kamar1|KU_Jendela|Balkon|ART_Jendela|KMART_Jendela|K2_Jendela|K3_Jendela|Roster|Skylight)$)/;
export function buildKembar(model, M) {
  const root = new THREE.Group();
  root.name = "LINGKUNGAN_TetanggaSamping";
  const mirror = new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(12, 0, 0);
  // pintu depan & pintu pagar disalin dalam keadaan tertutup
  const pintu = ["PINTU_Depan", "PINTU_Pagar"]
    .map((n) => model.getObjectByName(n))
    .filter(Boolean);
  pintu.forEach((g) => {
    g.userData._r = g.rotation.y;
    g.rotation.y -= THREE.MathUtils.degToRad(g.userData.sudut_buka_deg);
  });
  model.updateMatrixWorld(true);
  const per = new Map();
  model.traverse((o) => {
    if (!o.isMesh || !LUAR_RE.test(o.name)) return;
    const walk = o.name === "LUAR_Carport";
    const mat = o.name.startsWith("LAMPU_") ? M.Lampu_Teras_Emisi : o.material;
    const key = (walk ? "walk|" : "") + mat.uuid;
    if (!per.has(key)) per.set(key, { mat, walk, geos: [] });
    const g = o.geometry
      .clone()
      .applyMatrix4(o.matrixWorld)
      .applyMatrix4(mirror);
    per.get(key).geos.push(balikSegitiga(g));
  });
  pintu.forEach((g) => {
    g.rotation.y = g.userData._r;
    delete g.userData._r;
  });
  model.updateMatrixWorld(true);
  let i = 0;
  for (const b of per.values()) {
    const m = new THREE.Mesh(merge(b.geos), b.mat);
    m.name = b.walk
      ? "LINGKUNGAN_TetanggaSamping_Carport_Beton_Lingkungan"
      : `LINGKUNGAN_TetanggaSamping_${++i}`;
    root.add(m);
  }
  // isi rumah diganti massa bertirai (terlihat dari jendela sebagai tirai tertutup)
  const tirai = new THREE.MeshStandardMaterial({
    name: "MAT_TiraiKembar",
    color: "#e6dfd1",
    roughness: 1,
  });
  const isi = new THREE.Mesh(kotak(6.15, 11.85, 0.16, 6.8, 4.72, 19.25), tirai);
  isi.name = "LINGKUNGAN_TetanggaSamping_Isi";
  root.add(isi);
  // pelat lantai gelap: di mode denah 3D unit kembar tampil sebagai massa terpotong, bukan rumput
  const pelat = new THREE.MeshStandardMaterial({
    name: "MAT_PelatKembar",
    color: "#4a4b4d",
    roughness: 1,
  });
  const pl = new THREE.Mesh(
    merge([
      kotak(6.075, 11.925, 0, 0.17, 4.575, 19.325),
      kotak(6.075, 11.925, 3.55, 3.77, 4.575, 19.325),
    ]),
    pelat,
  );
  pl.name = "LINGKUNGAN_TetanggaSamping_Pelat";
  root.add(pl);
  const no = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.26),
    new THREE.MeshStandardMaterial({
      name: "MAT_NoRumahKembar",
      map: textTex("9", {
        w: 256,
        h: 256,
        font: '700 170px "Plus Jakarta Sans", sans-serif',
        bg: "#1e1f21",
      }),
      roughness: 0.5,
    }),
  );
  no.position.set(12 - 3.72, 2.25, -4.345);
  no.name = "LINGKUNGAN_TetanggaSamping_NoRumah";
  root.add(no);
  return root;
}
// cerminan membalik urutan sudut segitiga -> dibalik lagi supaya sisi depan tetap menghadap keluar
function balikSegitiga(g) {
  if (g.index) {
    const a = g.index.array;
    for (let k = 0; k < a.length; k += 3) {
      const t = a[k + 1];
      a[k + 1] = a[k + 2];
      a[k + 2] = t;
    }
    g.index.needsUpdate = true;
  } else {
    for (const at of Object.values(g.attributes)) {
      const s = at.itemSize,
        arr = at.array;
      for (let k = 0; k < at.count; k += 3)
        for (let c = 0; c < s; c++) {
          const t = arr[(k + 1) * s + c];
          arr[(k + 1) * s + c] = arr[(k + 2) * s + c];
          arr[(k + 2) * s + c] = t;
        }
      at.needsUpdate = true;
    }
  }
  return g;
}

// kotak berpusat di alas (seperti paket.js): bxp(grup, lebar, tinggi, dalam, material, x, y, z)
function bxp(g, w, hh, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m);
  mesh.position.set(x, y + hh / 2, z);
  g.add(mesh);
  return mesh;
}
function cylp(g, r1, r2, hh, m, x = 0, y = 0, z = 0, seg = 18) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, hh, seg), m);
  mesh.position.set(x, y + hh / 2, z);
  g.add(mesh);
  return mesh;
}
// persegi dikurangi persegi lain -> sampai 4 potongan
function cutRect([x0, x1, d0, d1], [hx0, hx1, hd0, hd1]) {
  if (hx1 <= x0 || hx0 >= x1 || hd1 <= d0 || hd0 >= d1)
    return [[x0, x1, d0, d1]];
  const out = [];
  const cx0 = Math.max(x0, hx0),
    cx1 = Math.min(x1, hx1),
    cd0 = Math.max(d0, hd0),
    cd1 = Math.min(d1, hd1);
  if (cd0 > d0) out.push([x0, x1, d0, cd0]);
  if (cd1 < d1) out.push([x0, x1, cd1, d1]);
  if (cx0 > x0) out.push([x0, cx0, cd0, cd1]);
  if (cx1 < x1) out.push([cx1, x1, cd0, cd1]);
  return out;
}
