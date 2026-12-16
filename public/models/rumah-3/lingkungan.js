// =====================================================================
// Lingkungan perumahan Rumah 3 (low-poly, dibangun di browser) — DATA DUMMY
// "Cluster Griya Lapangan Tembak": satu jalan, gerbang cluster tepat di sebelah kiri Rumah 3,
// 6 rumah tetangga (tidak bisa dimasuki), taman bermain di seberang, PJU, tiang listrik, pohon.
//
// Tata letak sengaja sama dengan grid jalan Rumah A (jalan z 0,45..7, taman x 5,6..15,4 z 11..20,4)
// supaya warga & kendaraan dari ../rumah-1/kehidupan.js bisa dipakai tanpa diubah.
// Nama objek mengikuti WALK_RE / NOCOL_RE di ../rumah-1/lingkungan.js:
//   diinjak : LINGKUNGAN_Tanah / LINGKUNGAN_Jalan / LINGKUNGAN_Trotoar_Saluran, *_Paving_Tetangga, *_Pasir, *_Beton_Lingkungan
//   tembus  : *_Kartu_* (daun), LINGKUNGAN_PJU_Lampu*, *_Kabel
// =====================================================================
import * as THREE from "three";
import { merge } from "./rumah.js";
import { textTex } from "./tekstur.js";

function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
// kotak dunia dari rentang (x, y, z)
const K = (x0, x1, y0, y1, z0, z1) =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate(
    (x0 + x1) / 2,
    (y0 + y1) / 2,
    (z0 + z1) / 2,
  );
function uvMeter(g) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i), p.getZ(i));
    else if (ax >= az) uv.setXY(i, p.getZ(i), p.getY(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return g;
}

// ------------------------------------------------------------ kartu daun (pohon & semak)
// puluhan bidang bertekstur RGBA di permukaan elipsoid tajuk; normal diarahkan keluar dari pusat tajuk
function kartu(cx, cy, cz, rx, ry, rz, n, size, seed) {
  const r = rng(seed),
    gs = [],
    c = new THREE.Vector3(cx, cy, cz),
    v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const th = r() * Math.PI * 2,
      ph = Math.acos(1 - 2 * Math.pow(r(), 0.8)) * 0.92;
    const dir = new THREE.Vector3(
      Math.sin(ph) * Math.cos(th),
      Math.cos(ph),
      Math.sin(ph) * Math.sin(th),
    );
    const s = size * (0.75 + r() * 0.5);
    const g = new THREE.PlaneGeometry(s, s);
    g.rotateZ((r() - 0.5) * 1.2);
    g.rotateY(th + (r() - 0.5) * 1.5);
    g.rotateX((r() - 0.5) * 0.6);
    g.translate(
      cx + dir.x * rx * 0.7,
      cy + dir.y * ry * 0.7,
      cz + dir.z * rz * 0.7,
    );
    const p = g.attributes.position,
      nn = g.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).sub(c).normalize();
      nn.setXYZ(k, v.x, v.y * 0.8 + 0.2, v.z);
    }
    gs.push(g);
  }
  return merge(gs);
}
export function semak(M, kind, w, h, seed = 1) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    kartu(
      0,
      h * 0.5,
      0,
      w / 2,
      h / 2,
      w / 2,
      Math.round(10 + w * 8),
      Math.min(w, h) * 0.75,
      seed,
    ),
    M["Kartu_" + kind],
  );
  m.name = "LUAR_Tanaman_Kartu_Semak";
  m.castShadow = true;
  g.add(m);
  return g;
}

export function buildLingkungan(M) {
  const root = new THREE.Group();
  root.name = "LINGKUNGAN";
  const C = new Map();
  const add = (name, mat, geo) => {
    const k = name + "|" + mat.uuid;
    if (!C.has(k)) C.set(k, { name, mat, geos: [] });
    C.get(k).geos.push(geo);
  };
  const bx = (name, mat, ...r) => add(name, mat, uvMeter(K(...r)));
  const single = (name, mat, geo) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    root.add(m);
    return m;
  };

  // ================================================================ tanah, jalan, saluran
  bx("LINGKUNGAN_Tanah", M.Rumput, -70, 60, -0.02, 0, -40, 45);
  bx("LINGKUNGAN_Jalan", M.Aspal, -70, 43, 0, 0.02, 0.45, 7.0); // jalan cluster + jalan masuk
  bx("LINGKUNGAN_Jalan", M.Aspal, -40, -31, 0, 0.021, -40, 45); // Jl. Lapangan Tembak (jalan utama)
  for (const [z0, z1] of [
    [0, 0.45],
    [7.0, 7.45],
  ]) {
    bx(
      "LINGKUNGAN_Trotoar_Saluran",
      M.Beton_Lingkungan,
      -31,
      43,
      0,
      0.06,
      z0,
      z1,
    );
    for (let x = -30; x < 42; x += 3)
      bx(
        "LINGKUNGAN_Kisi_Kabel",
        M.Besi_Pagar,
        x,
        x + 0.5,
        0.061,
        0.065,
        z0 + 0.1,
        z1 - 0.1,
      );
  }
  for (let x = -28; x < 42; x += 4)
    bx("LINGKUNGAN_Marka_Kuning", M.Putih, x, x + 2, 0.021, 0.025, 3.68, 3.78);
  bx(
    "LINGKUNGAN_PolisiTidur_Beton_Lingkungan",
    M.Charcoal,
    13,
    13.4,
    0.02,
    0.09,
    0.45,
    7.0,
  );
  for (let z = 0.6; z < 7; z += 0.9)
    bx(
      "LINGKUNGAN_Marka_Hitam",
      M.Lampu_Jalan_Emisi,
      13.05,
      13.35,
      0.09,
      0.092,
      z,
      z + 0.45,
    );
  add(
    "LINGKUNGAN_Manhole_Beton_Lingkungan",
    M.Besi_Pagar,
    new THREE.CylinderGeometry(0.35, 0.35, 0.03, 20).translate(20, 0.02, 4.4),
  );

  // ================================================================ gerbang cluster (dekat Rumah 3)
  const GX = -12.5;
  for (const [z0, z1] of [
    [-0.9, 0.3],
    [7.15, 8.35],
  ]) {
    bx("LINGKUNGAN_Gapura", M.Charcoal, GX - 0.6, GX + 0.6, 0, 5.2, z0, z1);
    bx(
      "LINGKUNGAN_Gapura",
      M.Marmer,
      GX - 0.62,
      GX + 0.62,
      0.3,
      1.2,
      z0 - 0.02,
      z1 + 0.02,
    );
    bx(
      "LINGKUNGAN_Gapura",
      M.Lampu_Teras_Emisi,
      GX - 0.62,
      GX + 0.62,
      4.6,
      4.7,
      z0 - 0.02,
      z1 + 0.02,
    );
  }
  bx(
    "LINGKUNGAN_Gapura",
    M.Charcoal,
    GX - 0.45,
    GX + 0.45,
    5.2,
    6.1,
    -0.9,
    8.35,
  );
  bx(
    "LINGKUNGAN_Gapura",
    M.Kayu_Fasad,
    GX - 0.5,
    GX + 0.5,
    6.1,
    6.22,
    -1.1,
    8.55,
  );
  const signTex = textTex(["GRIYA LAPANGAN TEMBAK"], {
    w: 2048,
    h: 256,
    bg: "#2b2c2e",
    fg: "#efe7d6",
    font: '700 120px "Plus Jakarta Sans", sans-serif',
  });
  const signMat = new THREE.MeshStandardMaterial({
    name: "MAT_PapanCluster",
    map: signTex,
    roughness: 0.6,
    emissive: "#ffffff",
    emissiveMap: signTex,
    emissiveIntensity: 0.05,
  });
  for (const s of [-1, 1]) {
    const pl = single(
      "LINGKUNGAN_PapanCluster",
      signMat,
      new THREE.PlaneGeometry(7.2, 0.8),
    );
    pl.rotation.y = (s * Math.PI) / 2;
    pl.position.set(GX + s * 0.46, 5.65, 3.72);
  }
  // palang pintu masuk (terangkat) di lajur masuk
  bx("LINGKUNGAN_Palang", M.Charcoal, GX + 0.9, GX + 1.2, 0, 1.05, 0.55, 0.85);
  {
    const arm = new THREE.Group();
    arm.name = "LINGKUNGAN_PalangLengan";
    const red = new THREE.MeshStandardMaterial({
      name: "MAT_PalangMerah",
      color: "#c8312b",
      roughness: 0.5,
    });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.4, 0.08),
        i % 2 ? M.Putih : red,
      );
      m.position.set(0, 0.2 + i * 0.4, 0);
      m.name = "LINGKUNGAN_PalangLengan_" + i;
      arm.add(m);
    }
    arm.position.set(GX + 1.05, 1.0, 0.7);
    arm.rotation.x = -0.25;
    root.add(arm);
  }
  // pos satpam
  {
    const [x0, x1, z0, z1] = [-10.6, -8.0, -1.0, -3.6];
    bx("LINGKUNGAN_PosSatpam", M.Putih, x0, x1, 0, 0.9, z1, z0);
    bx("LINGKUNGAN_PosSatpam", M.Putih, x0, x0 + 0.15, 0.9, 2.6, z1, z0);
    bx("LINGKUNGAN_PosSatpam", M.Putih, x0, x1, 0.9, 2.6, z1, z1 + 0.15);
    bx("LINGKUNGAN_PosSatpam", M.Putih, x1 - 0.15, x1, 0.9, 2.6, z1, z1 + 1.2);
    bx(
      "LINGKUNGAN_PosSatpam",
      M.Kaca_Tetangga_Lampu,
      x0 + 0.15,
      x1 - 0.1,
      0.9,
      2.4,
      z0 - 0.06,
      z0 - 0.02,
    );
    bx(
      "LINGKUNGAN_PosSatpam",
      M.Kaca_Tetangga_Lampu,
      x1 - 0.06,
      x1 - 0.02,
      0.9,
      2.4,
      z1 + 1.2,
      z0,
    );
    bx("LINGKUNGAN_PosSatpam", M.Putih, x0, x1, 2.4, 2.6, z0 - 0.05, z0);
    bx(
      "LINGKUNGAN_PosSatpam",
      M.Charcoal,
      x0 - 0.4,
      x1 + 0.4,
      2.6,
      2.85,
      z1 - 0.4,
      z0 + 0.5,
    );
    bx(
      "LINGKUNGAN_PosSatpam_Beton_Lingkungan",
      M.Lantai_Granit,
      x0 - 0.4,
      x1 + 0.4,
      0,
      0.12,
      z1 - 0.4,
      z0 + 0.45,
    );
    bx(
      "LINGKUNGAN_Lampu_Teras_Emisi",
      M.Lampu_Teras_Emisi,
      (x0 + x1) / 2 - 0.2,
      (x0 + x1) / 2 + 0.2,
      2.58,
      2.6,
      z0 + 0.2,
      z0 + 0.35,
    );
    const st = new THREE.MeshStandardMaterial({
      name: "MAT_PapanPos",
      map: textTex("POS SATPAM", {
        w: 1024,
        h: 192,
        bg: "#1f2326",
        font: '700 110px "Plus Jakarta Sans", sans-serif',
      }),
      roughness: 0.6,
    });
    const ps = single(
      "LINGKUNGAN_PapanPos",
      st,
      new THREE.PlaneGeometry(1.6, 0.3),
    );
    ps.position.set((x0 + x1) / 2, 2.72, z0 + 0.51);
  }
  // taman gerbang di kiri Rumah 3: jalur paving, palem, semak
  bx(
    "LINGKUNGAN_TamanGerbang_Paving_Tetangga",
    M.Paving,
    -11.9,
    -0.1,
    0,
    0.04,
    -0.9,
    0,
  );
  bx(
    "LINGKUNGAN_TamanGerbang_Beton_Lingkungan",
    M.Charcoal,
    -7.6,
    -0.4,
    0,
    0.35,
    -2.2,
    -1.0,
  );
  const tanam = []; // [jenis, x, z, tinggi, seed]
  tanam.push(
    ["palem", -5.8, -4.5, 6.5, 3],
    ["palem", -2.6, -8.0, 7.2, 4],
    ["palem", -6.5, -12.5, 6.0, 5],
  );
  for (let x = -7.2; x < -0.6; x += 1.1)
    tanam.push(["semak:pucukmerah", x, -1.6, 0.75, Math.round(-x * 7)]);
  tanam.push(
    ["semak:bugenvil", -10.8, -4.5, 1.2, 8],
    ["semak:pucukmerah", -3.5, -3.6, 1.0, 9],
  );
  // tembok keliling cluster
  for (const [x0, x1, z0, z1] of [
    [GX - 0.1, GX + 0.1, -21, -0.9],
    [GX - 0.1, GX + 0.1, 8.35, 28.5],
    [GX, 42.5, -21.1, -20.9],
    [GX, 42.5, 28.4, 28.6],
    [42.4, 42.6, -21, 28.5],
  ]) {
    bx("LINGKUNGAN_Tembok", M.Dinding_Luar, x0, x1, 0, 2.6, z0, z1);
    bx(
      "LINGKUNGAN_Tembok",
      M.Charcoal,
      x0 - 0.03,
      x1 + 0.03,
      2.6,
      2.72,
      z0 - 0.03,
      z1 + 0.03,
    );
  }

  // ================================================================ rumah tetangga (low-poly)
  const CAT = [
    "#e9e4da",
    "#cfd6d3",
    "#d9cbb5",
    "#bfc5c9",
    "#efe9df",
    "#c9b8a3",
    "#d7d2c8",
  ];
  const mats = {};
  const cat = (c) =>
    (mats[c] ||= new THREE.MeshStandardMaterial({
      name: "MAT_CatTetangga_" + c.slice(1),
      color: c,
      roughness: 0.95,
      normalMap: M.Dinding_Luar.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }));
  const MOBIL = ["#d9dadc", "#2b2d31", "#8d1f22", "#f1f1ef", "#3f5d7a"];
  function tetangga(idx, x0, seberang, seed) {
    const r = rng(seed),
      samping = idx === 1;
    const name = samping
      ? "LINGKUNGAN_TetanggaSamping"
      : `LINGKUNGAN_Tetangga_${idx}`;
    const local = new Map();
    const lb = (nm, m, ...rr) => {
      const k = nm + "|" + m.uuid;
      if (!local.has(k)) local.set(k, { nm, m, geos: [] });
      local.get(k).geos.push(uvMeter(K(...rr)));
    };
    const wall = cat(CAT[Math.floor(r() * CAT.length)]);
    const lantai2 = r() > 0.22,
      gable = r() > 0.5,
      aksen = [M.Kayu_Fasad, M.Charcoal, M.Marmer][Math.floor(r() * 3)];
    const kusen = r() > 0.5 ? M.Alu_Hitam : M.Putih;
    const kaca = () => (r() < 0.4 ? M.Kaca_Tetangga_Lampu : M.Kaca_Tetangga);
    const set = 4.5 + r() * 0.6,
      back = 19.3,
      H1 = 3.4,
      H2 = lantai2 ? 6.8 : H1;
    // massa bangunan (lokal: fasad +Z, kavling x 0..6, z 0..-20)
    lb(name, wall, 0, 6, 0, H1, -back, -set);
    if (lantai2)
      lb(name, wall, 0, 6, H1, H2, -back, -set - (r() > 0.5 ? 0 : 0.8));
    // kanopi carport / luifel, aksen fasad, jendela, pintu
    lb(name, M.Putih, 0, 6, H1 - 0.2, H1, -set, -set + 1.2);
    const ax0 = r() > 0.5 ? 0.3 : 3.6;
    lb(
      name,
      aksen,
      ax0,
      ax0 + 2.1,
      lantai2 ? H1 + 0.3 : 0.3,
      H2 - 0.3,
      -set + 0.03,
      -set + 0.06,
    );
    lb(name, kusen, 0.9, 1.9, 0, 2.4, -set + 0.01, -set + 0.05);
    lb(name, M.Kayu_Pintu, 1.0, 1.8, 0, 2.3, -set + 0.02, -set + 0.07);
    lb(name, kusen, 2.6, 5.4, 0.8, 2.6, -set + 0.01, -set + 0.05);
    lb(name, kaca(), 2.7, 5.3, 0.9, 2.5, -set + 0.03, -set + 0.07);
    if (lantai2)
      for (const [p, q] of [
        [0.6, 2.2],
        [3.4, 5.4],
      ]) {
        lb(name, kusen, p, q, H1 + 0.9, H1 + 2.7, -set + 0.01, -set + 0.05);
        lb(
          name,
          kaca(),
          p + 0.08,
          q - 0.08,
          H1 + 0.98,
          H1 + 2.62,
          -set + 0.03,
          -set + 0.07,
        );
      }
    // atap: pelana genteng atau dak datar dengan parapet
    if (gable) {
      const ridge = H2 + 1.7,
        half = 3.3,
        len = back - set + 0.8;
      for (const s of [-1, 1]) {
        const ang = Math.atan2(1.7, half),
          slab = Math.hypot(half, 1.7);
        const g = uvMeter(new THREE.BoxGeometry(slab, 0.08, len))
          .rotateZ(-s * ang)
          .translate(
            3 + ((s * slab) / 2) * Math.cos(ang),
            H2 + 0.85,
            -(set + back) / 2 + 0.4,
          );
        (
          local.get("atap") ||
          local.set("atap", { nm: name, m: M.Genteng, geos: [] }).get("atap")
        ).geos.push(g);
      }
      const tri = new THREE.BufferGeometry();
      const zf = -set + 0.01;
      tri.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(
          [0, H2, zf, 6, H2, zf, 3, ridge - 0.05, zf],
          3,
        ),
      );
      tri.computeVertexNormals();
      tri.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute([0, 0, 6, 0, 3, 1.7], 2),
      );
      (
        local.get("gevel") ||
        local.set("gevel", { nm: name, m: wall, geos: [] }).get("gevel")
      ).geos.push(tri);
    } else {
      lb(name, M.Beton_Halus, 0, 6, H2, H2 + 0.25, -back, -set);
      lb(
        name,
        M.Charcoal,
        -0.02,
        6.02,
        H2 + 0.25,
        H2 + 0.75,
        -set - 0.12,
        -set + 0.02,
      );
      lb(name, wall, 0, 6, H2 + 0.25, H2 + 0.7, -back, -back + 0.15);
      lb(
        name,
        M.Plastik_Putih,
        4.3,
        5.3,
        H2 + 0.25,
        H2 + 1.35,
        -back + 1.0,
        -back + 2.0,
      ); // toren
    }
    // carport, teras, pagar (pintu geser terbuka), mobil / motor
    lb(
      name + "_Paving_Tetangga",
      r() > 0.5 ? M.Paving : M.Beton,
      0,
      6,
      0,
      0.05,
      -set,
      -0.1,
    );
    lb(name, M.Besi_Pagar, 0, 0.1, 0, 1.8, -0.1, 0);
    lb(name, M.Besi_Pagar, 5.9, 6, 0, 1.8, -0.1, 0);
    const pagarTembok = r() > 0.5;
    if (pagarTembok) lb(name, wall, 0.1, 1.5, 0, 0.8, -0.1, 0);
    lb(
      name,
      M.Besi_Pagar,
      0.1,
      1.5,
      pagarTembok ? 0.8 : 0.05,
      1.75,
      -0.06,
      -0.04,
    );
    for (let x = 0.15; x < 1.45; x += 0.12)
      lb(
        name,
        M.Besi_Pagar,
        x,
        x + 0.025,
        pagarTembok ? 0.8 : 0.05,
        1.75,
        -0.07,
        -0.03,
      );
    // pagar geser terbuka: tertumpuk di depan bagian pagar tetap
    lb(name, M.Besi_Pagar, 0.12, 1.48, 0.05, 1.75, -0.2, -0.16);
    if (r() > 0.25) {
      const c = MOBIL[Math.floor(r() * MOBIL.length)],
        body = (mats["mobil" + c] ||= new THREE.MeshStandardMaterial({
          name: "MAT_Mobil_" + c.slice(1),
          color: c,
          roughness: 0.3,
          metalness: 0.5,
        }));
      const mx = 3.9,
        mz = -set + 2.3;
      lb(name, body, mx - 0.85, mx + 0.85, 0.3, 0.95, mz - 2.0, mz + 2.0);
      lb(name, body, mx - 0.75, mx + 0.75, 0.95, 1.5, mz - 1.2, mz + 0.8);
      lb(
        name,
        M.Kaca_Tetangga,
        mx - 0.76,
        mx + 0.76,
        1.0,
        1.45,
        mz - 1.0,
        mz + 0.82,
      );
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const w = uvMeter(
            new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14)
              .rotateZ(Math.PI / 2)
              .translate(mx + sx * 0.78, 0.32, mz + sz * 1.3),
          );
          (
            local.get("roda") ||
            local
              .set("roda", { nm: name, m: M.Alu_Hitam, geos: [] })
              .get("roda")
          ).geos.push(w);
        }
    }
    lb(name, M.Plastik_Putih, 0.3, 0.85, 0, 0.9, -0.6, -0.15); // tong sampah
    // lampu teras
    lb(
      name + "_Lampu_Teras_Emisi",
      M.Lampu_Teras_Emisi,
      2.9,
      3.1,
      H1 - 0.22,
      H1 - 0.2,
      -set + 0.4,
      -set + 0.6,
    );
    // ke posisi dunia
    const mtx = new THREE.Matrix4();
    if (seberang) mtx.makeRotationY(Math.PI).setPosition(x0 + 6, 0, 7.45);
    else mtx.makeTranslation(x0, 0, 0);
    for (const b of local.values()) {
      add(b.nm, b.m, merge(b.geos).applyMatrix4(mtx));
    }
    // tanaman depan
    tanam.push([
      "semak:pucukmerah",
      seberang ? x0 + 6 - 0.8 : x0 + 0.8,
      seberang ? 7.45 + set - 0.6 : -set + 0.6,
      0.8,
      seed + 1,
    ]);
    if (r() > 0.4)
      tanam.push([
        ["ketapang", "mangga", "tabebuya"][Math.floor(r() * 3)],
        seberang ? x0 + 0.9 : x0 + 5.2,
        seberang ? 8.2 : -0.9,
        4 + r() * 1.5,
        seed + 2,
      ]);
  }
  // x 6..12 = unit kanan rumah kopel (cerminan Rumah 3), dibuat oleh buildKembar() di rumah.js
  tetangga(2, 12, false, 202);
  tetangga(3, 18, false, 303);
  tetangga(4, 17, true, 404);
  tetangga(5, 23, true, 505);
  tetangga(6, 29, true, 606);

  // ================================================================ taman bermain (seberang rumah)
  {
    const [x0, x1, z0, z1] = [4.5, 16.5, 7.45, 22.5];
    bx(
      "LINGKUNGAN_Taman_Beton_Lingkungan",
      M.Beton_Lingkungan,
      x0,
      x1,
      0,
      0.12,
      z0,
      z0 + 0.15,
    );
    bx(
      "LINGKUNGAN_Taman_Beton_Lingkungan",
      M.Beton_Lingkungan,
      x0,
      x0 + 0.15,
      0,
      0.12,
      z0,
      z1,
    );
    bx(
      "LINGKUNGAN_Taman_Beton_Lingkungan",
      M.Beton_Lingkungan,
      x1 - 0.15,
      x1,
      0,
      0.12,
      z0,
      z1,
    );
    // jalur paving melingkar (jalur lari anak-anak di kehidupan.js)
    for (const [a, b, c, d] of [
      [5.0, 16.0, 10.45, 11.65],
      [5.0, 16.0, 19.75, 20.95],
      [5.0, 6.2, 10.45, 20.95],
      [14.8, 16.0, 10.45, 20.95],
      [9.9, 11.1, 7.45, 10.45],
    ])
      bx(
        "LINGKUNGAN_TamanJalur_Paving_Tetangga",
        M.Paving,
        a,
        b,
        0,
        0.04,
        c,
        d,
      );
    // bak pasir + ayunan, perosotan, jungkat-jungkit
    bx(
      "LINGKUNGAN_BakPasir_Beton_Lingkungan",
      M.Beton_Lingkungan,
      7.2,
      13.8,
      0,
      0.18,
      12.6,
      18.6,
    );
    bx(
      "LINGKUNGAN_BakPasir_Pasir",
      new THREE.MeshStandardMaterial({
        name: "MAT_Pasir",
        color: "#d9c39a",
        roughness: 1,
      }),
      7.4,
      13.6,
      0.1,
      0.19,
      12.8,
      18.4,
    );
    const besi = new THREE.MeshStandardMaterial({
      name: "MAT_BesiTaman",
      color: "#2f6f8f",
      roughness: 0.5,
      metalness: 0.3,
    });
    const kuning = new THREE.MeshStandardMaterial({
      name: "MAT_PlastikKuning",
      color: "#e8b430",
      roughness: 0.5,
    });
    const merah = new THREE.MeshStandardMaterial({
      name: "MAT_PlastikMerah",
      color: "#c9423a",
      roughness: 0.5,
    });
    for (const sx of [8.0, 10.6])
      for (const sz of [-0.6, 0.6]) {
        const leg = new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8)
          .rotateX(sz * 0.25)
          .translate(sx, 1.25, 14.0 + sz * 0.3);
        add("LINGKUNGAN_Ayunan", besi, leg);
      }
    for (const sx of [8.0, 10.6])
      add(
        "LINGKUNGAN_Ayunan",
        besi,
        uvMeter(K(sx - 0.06, sx + 0.06, 2.4, 2.5, 13.4, 14.6)),
      );
    add(
      "LINGKUNGAN_Ayunan",
      besi,
      new THREE.CylinderGeometry(0.05, 0.05, 2.7, 8)
        .rotateZ(Math.PI / 2)
        .translate(9.3, 2.45, 14.0),
    );
    for (const x of [8.8, 9.8]) {
      for (const dx of [-0.2, 0.2])
        add(
          "LINGKUNGAN_Ayunan_Kabel",
          M.Krom,
          uvMeter(K(x + dx - 0.008, x + dx + 0.008, 0.55, 2.42, 13.99, 14.01)),
        );
      add(
        "LINGKUNGAN_Ayunan",
        kuning,
        uvMeter(K(x - 0.24, x + 0.24, 0.5, 0.55, 13.85, 14.15)),
      );
    }
    // perosotan
    add(
      "LINGKUNGAN_Perosotan",
      besi,
      uvMeter(K(11.8, 12.6, 1.5, 1.6, 16.0, 16.8)),
    );
    for (const [a, b] of [
      [11.8, 16.0],
      [12.55, 16.0],
      [11.8, 16.75],
      [12.55, 16.75],
    ])
      add(
        "LINGKUNGAN_Perosotan",
        besi,
        uvMeter(K(a, a + 0.05, 0, 1.6, b, b + 0.05)),
      );
    for (let y = 0.3; y < 1.5; y += 0.3)
      add(
        "LINGKUNGAN_Perosotan",
        besi,
        uvMeter(K(11.8, 12.6, y, y + 0.04, 16.78, 16.82)),
      );
    const chute = uvMeter(new THREE.BoxGeometry(0.6, 0.05, 2.6))
      .rotateX(-0.6)
      .translate(12.2, 0.85, 14.95);
    add("LINGKUNGAN_Perosotan", merah, chute);
    // jungkat-jungkit
    add("LINGKUNGAN_Jungkat", besi, uvMeter(K(8.6, 8.8, 0, 0.45, 17.0, 17.2)));
    add(
      "LINGKUNGAN_Jungkat",
      kuning,
      uvMeter(new THREE.BoxGeometry(2.6, 0.06, 0.25))
        .rotateZ(0.16)
        .translate(8.7, 0.5, 17.1),
    );
    // bangku, tong sampah, papan nama
    for (const [x, z, ry] of [
      [6.6, 9.2, 0],
      [14.2, 9.2, 0],
      [7.5, 21.8, Math.PI],
      [13.5, 21.8, Math.PI],
    ]) {
      const g = [
        K(-0.8, 0.8, 0.42, 0.47, -0.22, 0.22),
        K(-0.8, 0.8, 0.5, 0.85, 0.2, 0.25),
        K(-0.75, -0.65, 0, 0.42, -0.2, 0.2),
        K(0.65, 0.75, 0, 0.42, -0.2, 0.2),
      ].map((q) => uvMeter(q).rotateY(ry).translate(x, 0, z));
      add("LINGKUNGAN_Bangku", M.Kayu_Fasad, merge(g));
    }
    const tm = new THREE.MeshStandardMaterial({
      name: "MAT_PapanTaman",
      map: textTex(["TAMAN BERMAIN"], {
        w: 1024,
        h: 256,
        bg: "#2f5d3f",
        font: '700 120px "Plus Jakarta Sans", sans-serif',
      }),
      roughness: 0.6,
    });
    bx("LINGKUNGAN_PapanTaman", M.Kayu_Pintu, 8.9, 9.0, 0, 1.6, 7.75, 7.85);
    bx("LINGKUNGAN_PapanTaman", M.Kayu_Pintu, 11.0, 11.1, 0, 1.6, 7.75, 7.85);
    const pt = single(
      "LINGKUNGAN_PapanTaman",
      tm,
      new THREE.PlaneGeometry(2.4, 0.6),
    );
    pt.position.set(10.0, 1.35, 7.88);
    tanam.push(
      ["ketapang", 5.4, 8.6, 5.5, 21],
      ["ketapang", 15.6, 8.6, 5.2, 22],
      ["tabebuya", 5.6, 21.6, 5.0, 23],
      ["mangga", 15.4, 21.6, 5.4, 24],
      ["tabebuya", 10.4, 21.9, 4.6, 25],
    );
    for (let x = 5.2; x < 16; x += 1.0)
      if (x < 9.6 || x > 11.4)
        tanam.push(["semak:pucukmerah", x, 7.95, 0.7, Math.round(x * 13)]);
  }
  // ruang hijau & gazebo di seberang gerbang, taman ujung jalan
  {
    const gx = -6,
      gz = 14;
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      bx(
        "LINGKUNGAN_Gazebo",
        M.Kayu_Pintu,
        gx + sx * 1.4 - 0.08,
        gx + sx * 1.4 + 0.08,
        0,
        2.6,
        gz + sz * 1.4 - 0.08,
        gz + sz * 1.4 + 0.08,
      );
    bx(
      "LINGKUNGAN_Gazebo_Beton_Lingkungan",
      M.Lantai_Granit,
      gx - 1.7,
      gx + 1.7,
      0,
      0.4,
      gz - 1.7,
      gz + 1.7,
    );
    add(
      "LINGKUNGAN_Gazebo",
      M.Genteng,
      uvMeter(
        new THREE.ConeGeometry(2.6, 1.6, 4)
          .rotateY(Math.PI / 4)
          .translate(gx, 3.4, gz),
      ),
    );
    bx(
      "LINGKUNGAN_Gazebo_Paving_Tetangga",
      M.Paving,
      gx - 0.5,
      gx + 0.5,
      0,
      0.04,
      7.45,
      gz - 1.7,
    );
    tanam.push(
      ["mangga", -10, 11, 5.6, 31],
      ["ketapang", -2, 10.5, 5.2, 32],
      ["tabebuya", -9.5, 20, 4.8, 33],
      ["ketapang", -2.5, 21, 5.6, 34],
      ["palem", 2.4, 9.2, 6.8, 35],
    );
    tanam.push(
      ["mangga", 27, -3, 5.4, 41],
      ["tabebuya", 31.5, -2.6, 4.6, 42],
      ["ketapang", 36, -4, 5.8, 43],
      ["palem", 40, -2, 6.5, 44],
      ["ketapang", 38, 10, 5.6, 45],
      ["mangga", 39.5, 18, 5.2, 46],
    );
    for (const [x, z, ry] of [
      [29, -1.2, 0],
      [34, -1.2, 0],
    ]) {
      const g = [
        K(-0.8, 0.8, 0.42, 0.47, -0.22, 0.22),
        K(-0.8, 0.8, 0.5, 0.85, -0.25, -0.2),
        K(-0.75, -0.65, 0, 0.42, -0.2, 0.2),
        K(0.65, 0.75, 0, 0.42, -0.2, 0.2),
      ].map((q) => uvMeter(q).rotateY(ry).translate(x, 0, z));
      add("LINGKUNGAN_Bangku", M.Kayu_Fasad, merge(g));
    }
    bx(
      "LINGKUNGAN_TamanUjung_Paving_Tetangga",
      M.Paving,
      24.2,
      42.3,
      0,
      0.04,
      -1.6,
      0,
    );
    // pohon di luar cluster (sepanjang jalan masuk & jalan utama)
    for (let i = 0; i < 6; i++)
      tanam.push([
        i % 2 ? "ketapang" : "mangga",
        -16 - i * 4.3,
        i % 2 ? -1.8 : 9.2,
        5 + (i % 3) * 0.6,
        50 + i,
      ]);
  }

  // ================================================================ gerobak sayur (penjual dari kehidupan.js berdiri di x 19, z 7,3)
  {
    const kayu = M.Kayu_Pintu,
      gx = 19.9,
      gz = 6.4;
    bx(
      "LINGKUNGAN_Gerobak",
      kayu,
      gx - 0.8,
      gx + 0.8,
      0.55,
      1.0,
      gz - 0.45,
      gz + 0.45,
    );
    bx(
      "LINGKUNGAN_Gerobak",
      M.Kaca_Tetangga,
      gx - 0.75,
      gx + 0.75,
      1.0,
      1.4,
      gz - 0.4,
      gz + 0.4,
    );
    const sayur = ["#4f8a3a", "#d06a2b", "#c6392f", "#e0c341"];
    sayur.forEach((c, i) =>
      bx(
        "LINGKUNGAN_Gerobak",
        (mats["sayur" + c] ||= new THREE.MeshStandardMaterial({
          name: "MAT_Sayur" + i,
          color: c,
          roughness: 0.8,
        })),
        gx - 0.7 + i * 0.36,
        gx - 0.4 + i * 0.36,
        1.0,
        1.12,
        gz - 0.3,
        gz + 0.3,
      ),
    );
    add(
      "LINGKUNGAN_Gerobak",
      M.Alu_Hitam,
      new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14)
        .rotateX(Math.PI / 2)
        .translate(gx - 0.4, 0.3, gz + 0.48),
    );
    add(
      "LINGKUNGAN_Gerobak",
      M.Alu_Hitam,
      new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14)
        .rotateX(Math.PI / 2)
        .translate(gx - 0.4, 0.3, gz - 0.48),
    );
    add(
      "LINGKUNGAN_Gerobak",
      M.Krom,
      new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6).translate(gx, 1.9, gz),
    );
    add(
      "LINGKUNGAN_Gerobak",
      (mats.payung ||= new THREE.MeshStandardMaterial({
        name: "MAT_Payung",
        color: "#2c6db5",
        roughness: 0.7,
        side: THREE.DoubleSide,
      })),
      new THREE.ConeGeometry(1.2, 0.5, 8, 1, true).translate(gx, 2.6, gz),
    );
  }

  // ================================================================ PJU, tiang listrik + kabel
  {
    let n = 0;
    const pju = (x, z, s, taman = false) => {
      const h = taman ? 3.0 : 6.5;
      add(
        "LINGKUNGAN_PJU",
        M.Besi_Pagar,
        new THREE.CylinderGeometry(0.05, 0.08, h, 10).translate(x, h / 2, z),
      );
      if (!taman)
        add(
          "LINGKUNGAN_PJU",
          M.Besi_Pagar,
          uvMeter(
            K(
              x - 0.03,
              x + 0.03,
              h - 0.05,
              h,
              Math.min(z, z + s * 1.4),
              Math.max(z, z + s * 1.4),
            ),
          ),
        );
      const hz = taman ? z : z + s * 1.4;
      const head = single(
        taman
          ? `LINGKUNGAN_PJU_Lampu_Taman_${++n}`
          : `LINGKUNGAN_PJU_Lampu_${++n}`,
        M.Lampu_Jalan_Emisi,
        taman
          ? new THREE.SphereGeometry(0.18, 14, 10)
          : uvMeter(K(-0.14, 0.14, -0.06, 0.02, -0.3, 0.3)),
      );
      head.position.set(x, taman ? h + 0.12 : h - 0.06, hz);
    };
    for (const x of [-8, 9, 23, 37]) pju(x, 0.25, 1);
    for (const x of [-2.5, 16.5, 30.5]) pju(x, 7.2, -1);
    for (const [x, z] of [
      [6.3, 10.0],
      [14.7, 10.0],
      [6.3, 21.0],
      [14.7, 21.0],
    ])
      pju(x, z, 0, true);
    const poles = [
      [-20, 8.0],
      [-3, 8.0],
      [14, 8.0],
      [35.3, 8.0],
    ];
    for (const [x, z] of poles) {
      add(
        "LINGKUNGAN_TiangListrik",
        M.Beton_Halus,
        new THREE.CylinderGeometry(0.11, 0.16, 8.5, 10).translate(x, 4.25, z),
      );
      add(
        "LINGKUNGAN_TiangListrik",
        M.Besi_Pagar,
        uvMeter(K(x - 0.6, x + 0.6, 7.9, 7.98, z - 0.05, z + 0.05)),
      );
    }
    for (let i = 0; i < poles.length - 1; i++)
      for (const dx of [-0.5, 0, 0.5]) {
        const [a, b] = [poles[i], poles[i + 1]];
        const pts = [];
        for (let k = 0; k <= 16; k++) {
          const t = k / 16;
          pts.push(
            new THREE.Vector3(
              a[0] + (b[0] - a[0]) * t,
              7.95 - 4 * 0.45 * t * (1 - t),
              a[1] + dx * 0.1,
            ),
          );
        }
        add(
          "LINGKUNGAN_Kabel",
          M.Alu_Hitam,
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 4),
        );
      }
    // kabel ke rumah 3 (seperti di foto): dari tiang x -3 ke tiang baja kanan rumah
    const pts = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      pts.push(
        new THREE.Vector3(
          -3 + 8.95 * t,
          7.6 + (8.4 - 7.6) * t - 1.2 * t * (1 - t),
          8.0 + (-3.24 - 8.0) * t,
        ),
      );
    }
    add(
      "LINGKUNGAN_Kabel",
      M.Alu_Hitam,
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.01, 4),
    );
  }

  // ================================================================ pohon & semak (kartu daun) + batang
  for (const [jenis, x, z, h, seed] of tanam) {
    if (jenis.startsWith("semak:")) {
      const k = jenis.slice(6);
      add(
        "LINGKUNGAN_Semak_Kartu_" + k,
        M["Kartu_" + k],
        kartu(x, h * 0.5, z, h * 0.6, h * 0.5, h * 0.6, 12, h * 0.8, seed),
      );
    } else if (jenis === "palem") {
      const r = rng(seed),
        lean = (r() - 0.5) * 0.12;
      add(
        "LINGKUNGAN_Batang",
        M.Batang,
        new THREE.CylinderGeometry(0.14, 0.2, h, 9, 4)
          .rotateZ(lean)
          .translate(x - (lean * h) / 2, h / 2, z),
      );
      const tx = x - lean * h,
        gs = [];
      for (let i = 0; i < 11; i++) {
        const len = 2.4 + r() * 0.6,
          g = new THREE.PlaneGeometry(len * 0.42, len).translate(0, len / 2, 0);
        g.rotateX(0.9 + r() * 0.7);
        g.rotateY((i / 11) * Math.PI * 2 + r() * 0.3);
        g.translate(tx, h, z);
        const nn = g.attributes.normal;
        for (let k = 0; k < nn.count; k++) nn.setXYZ(k, 0, 1, 0);
        gs.push(g);
      }
      add("LINGKUNGAN_Palem_Kartu_palem", M.Kartu_palem, merge(gs));
    } else {
      const r = rng(seed);
      const tr = h * 0.42,
        cr = h * 0.34;
      add(
        "LINGKUNGAN_Batang",
        M.Batang,
        new THREE.CylinderGeometry(
          0.1 + h * 0.012,
          0.16 + h * 0.02,
          tr + cr * 0.5,
          8,
        ).translate(x, (tr + cr * 0.5) / 2, z),
      );
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + r(),
          l = cr * 0.9;
        add(
          "LINGKUNGAN_Batang",
          M.Batang,
          new THREE.CylinderGeometry(0.04, 0.07, l, 6)
            .translate(0, l / 2, 0)
            .rotateZ(0.7)
            .rotateY(a)
            .translate(x, tr, z),
        );
      }
      add(
        "LINGKUNGAN_Pohon_Kartu_" + jenis,
        M["Kartu_" + jenis],
        kartu(
          x,
          tr + cr,
          z,
          cr * 1.2,
          cr * 0.85,
          cr * 1.2,
          26 + Math.round(h * 2),
          cr * 1.05,
          seed,
        ),
      );
    }
  }

  // ================================================================ gabung per nama + material
  for (const b of C.values()) {
    const m = new THREE.Mesh(merge(b.geos), b.mat);
    m.name = b.name;
    root.add(m);
  }
  return root;
}
