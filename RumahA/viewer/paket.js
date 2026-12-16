// =====================================================================
// Paket ruangan — Victoria Dream Home
// Menaruh furnitur otomatis di ruangan kosong berdasarkan ATURAN, bukan
// koordinat tetap, sehingga paket yang sama bisa dipakai di rumah mana pun
// yang mengikuti konvensi nama (SWAP_Lantai_<Ruang>, GRP_Struktur, KACA, KUSEN, PINTU_).
//
// Koordinat: glTF / Three.js (Y ke atas). Satuan meter.
// Setiap furnitur dibuat dengan origin di tengah alas, bagian depan ke +Z.
// =====================================================================
import * as THREE from 'three';

const CELL = 0.05;
const STEP = 0.05;

// ------------------------------------------------------------ material
const M = {};
function mat(key, color, o = {}) {
  if (!M[key]) M[key] = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.7, metalness: o.m ?? 0, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1, name: 'PAKET_' + key });
  return M[key];
}
const MAT = () => ({
  oak: mat('oak', '#c89f6d', { r: 0.55 }), walnut: mat('walnut', '#5b3b26', { r: 0.5 }), white: mat('white', '#f1efea', { r: 0.5 }),
  metal: mat('metal', '#232325', { r: 0.4, m: 0.6 }), chrome: mat('chrome', '#b8babc', { r: 0.25, m: 1 }),
  fabric: mat('fabric', '#55616a', { r: 0.95 }), fabric2: mat('fabric2', '#3e5d5a', { r: 0.95 }), cushion: mat('cushion', '#d9cbb3', { r: 0.95 }),
  black: mat('black', '#151517', { r: 0.45 }), red: mat('red', '#b3262b', { r: 0.6 }), screen: mat('screen', '#0b0d12', { r: 0.15, e: '#1b2b4a', ei: 0.6 }),
  pot: mat('pot', '#b5653f', { r: 0.8 }), leaf: mat('leaf', '#3f7a3a', { r: 0.8 }), shade: mat('shade', '#f4ead8', { r: 0.9, e: '#ffcf8a', ei: 0.35 }),
  rugA: mat('rugA', '#8a8f7c', { r: 1 }), rugB: mat('rugB', '#c9c2b0', { r: 1 }),
  sheet: mat('sheet', '#f3f1ec', { r: 0.95 }), duvet: mat('duvet', '#e6e0d4', { r: 0.95 }), throw: mat('throw', '#a8613f', { r: 0.95 }),
  head: mat('head', '#7d8a86', { r: 0.95 }), ceramic: mat('ceramic', '#e8e2d6', { r: 0.35 }),
  mirror: mat('mirror', '#dfe4e8', { r: 0.04, m: 1 }), rugK: mat('rugK', '#b9ab95', { r: 1 }), rugK2: mat('rugK2', '#d8cfbf', { r: 1 }),
  ledM: mat('ledM', '#ff3fd2', { e: '#ff3fd2', ei: 2.5 }), ledC: mat('ledC', '#2fe3ff', { e: '#2fe3ff', ei: 2.5 }),
  books: ['#7b2d26', '#2f4b6e', '#c8a24a', '#3d6b4f', '#8c8c86', '#d2c3a5', '#593f62'].map((c, i) => mat('book' + i, c, { r: 0.8 })),
});

function bx(g, w, h, d, m, x = 0, y = 0, z = 0, ry = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z); mesh.rotation.y = ry;
  mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh;
}
function cyl(g, r1, r2, h, m, x = 0, y = 0, z = 0, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  mesh.position.set(x, y + h / 2, z); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh;
}
function rbx(g, w, h, d, m, x = 0, y = 0, z = 0, r = 0.015, ry = 0) {
  const rad = Math.min(r, w * 0.42, h * 0.42, d * 0.42);
  const geo = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const p = geo.attributes.position, hw = w / 2 - rad, hh = h / 2 - rad, hd = d / 2 - rad;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(THREE.MathUtils.clamp(v.x, -hw, hw), THREE.MathUtils.clamp(v.y, -hh, hh), THREE.MathUtils.clamp(v.z, -hd, hd));
    const df = v.clone().sub(c);
    if (df.lengthSq() > 1e-8) { df.normalize().multiplyScalar(rad); v.copy(c).add(df); p.setXYZ(i, v.x, v.y, v.z); }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y + h / 2, z); mesh.rotation.y = ry;
  mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh;
}
// bantal: kotak bersegmen yang 'digembungkan' dengan sedikit lekukan kain natural
function puff(w, h, d, k = 0.48) {
  const geo = new THREE.BoxGeometry(1, 1, 1, 8, 5, 8), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const sph = v.clone().normalize().multiplyScalar(0.5 * Math.SQRT2 * 0.84);
    v.lerp(sph, k);
    const crease = 1 - 0.08 * Math.exp(-(v.x * v.x * 10 + v.z * v.z * 6));
    p.setXYZ(i, v.x * w, v.y * h * crease, v.z * d);
  }
  geo.computeVertexNormals(); return geo;
}
// selimut bed cover dengan tepi membulat & gelombang lipatan kain lembut
function duvetGeo(w, h, d, folds = 0.012) {
  const geo = new THREE.BoxGeometry(w, h, d, 10, 2, 10);
  const p = geo.attributes.position, r = Math.min(0.032, h * 0.45);
  const hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(THREE.MathUtils.clamp(v.x, -hw, hw), THREE.MathUtils.clamp(v.y, -hh, hh), THREE.MathUtils.clamp(v.z, -hd, hd));
    const df = v.clone().sub(c);
    if (df.lengthSq() > 1e-8) { df.normalize().multiplyScalar(r); v.copy(c).add(df); }
    if (v.y > 0) {
      const wave = Math.sin(v.x * 9.5 + v.z * 3.2) * 0.6 + Math.cos(v.z * 7.8 - v.x * 4.1) * 0.4;
      v.y += wave * folds;
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals(); return geo;
}
// tekstur anyaman karpet & layar TV/monitor prosedural (di-cache)
const _texCache = {};
function rugTex(c1, c2) {
  const k = c1 + '_' + c2;
  if (_texCache[k]) return _texCache[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = c2; g.fillRect(0, 0, 512, 512);
  // bingkai border lembut
  g.strokeStyle = c1; g.lineWidth = 38; g.strokeRect(19, 19, 474, 474);
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 4; g.strokeRect(46, 46, 420, 420);
  // serat anyaman tenun halus
  for (let y = 0; y < 512; y += 3) {
    g.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.04)';
    g.fillRect(0, y, 512, 1.5);
  }
  for (let x = 0; x < 512; x += 4) {
    g.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.03)';
    g.fillRect(x, 0, 1.5, 512);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_texCache[k] = t);
}
function screenTex(kind = 'tv') {
  const k = 'scr_' + kind;
  if (_texCache[k]) return _texCache[k];
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 288;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 512, 288);
  if (kind === 'tv') {
    gr.addColorStop(0, '#0f1c2e'); gr.addColorStop(0.55, '#253d56'); gr.addColorStop(1, '#c7895c');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    // siluet pegunungan senja sinematik
    g.fillStyle = '#182636'; g.beginPath(); g.moveTo(0, 288); g.lineTo(0, 190); g.lineTo(130, 125); g.lineTo(260, 178); g.lineTo(395, 110); g.lineTo(512, 175); g.lineTo(512, 288); g.fill();
    g.fillStyle = '#0d1520'; g.beginPath(); g.moveTo(0, 288); g.lineTo(0, 225); g.lineTo(180, 175); g.lineTo(350, 215); g.lineTo(512, 185); g.lineTo(512, 288); g.fill();
  } else {
    gr.addColorStop(0, '#131824'); gr.addColorStop(1, '#1d2b42');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 288);
    // jendela kode/UI minimalis
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(28, 24, 210, 220); g.fillRect(254, 24, 230, 130); g.fillRect(254, 166, 230, 78);
    g.fillStyle = 'rgba(90,180,255,0.35)'; g.fillRect(42, 44, 110, 8); g.fillRect(42, 66, 150, 6); g.fillRect(42, 84, 90, 6);
    g.fillStyle = 'rgba(255,175,100,0.35)'; g.fillRect(270, 44, 130, 8); g.fillRect(270, 66, 170, 6);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return (_texCache[k] = t);
}
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// ------------------------------------------------------------ furnitur detail (beveled + organik + PBR)
const F = {
  meja(w, d, h = 0.75, top = 'oak', leg = 'metal') {
    const m = MAT(), g = new THREE.Group();
    rbx(g, w, 0.032, d, m[top], 0, h - 0.032, 0, 0.008);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const legM = cyl(g, 0.015, 0.022, h - 0.032, m[leg], sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 12);
        legM.rotation.z = sx * -0.04;
      }
    }
    bx(g, w - 0.14, 0.035, 0.02, m[leg], 0, h - 0.085, -d / 2 + 0.065);
    // alas meja (desk mat) kulit gelap tipis
    const pad = rbx(g, Math.min(w * 0.65, 0.72), 0.004, Math.min(d * 0.56, 0.34), m.black, 0, h, 0.05, 0.002);
    pad.castShadow = false;
    return g;
  },
  kursiKerja(gaming = false) {
    const m = MAT(), g = new THREE.Group();
    const seatM = gaming ? m.black : m.fabric;
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      const s = rbx(g, 0.04, 0.026, 0.28, m.metal, Math.sin(a) * 0.14, 0.045, Math.cos(a) * 0.14, 0.008, a);
      s.castShadow = false;
      cyl(g, 0.022, 0.022, 0.038, m.black, Math.sin(a) * 0.26, 0.005, Math.cos(a) * 0.26, 10);
    }
    cyl(g, 0.024, 0.028, 0.35, m.chrome, 0, 0.07, 0, 14);
    rbx(g, 0.50, 0.085, 0.48, seatM, 0, 0.42, 0, 0.028);
    const bh = gaming ? 0.84 : 0.50;
    const back = rbx(g, gaming ? 0.50 : 0.46, bh, 0.075, seatM, 0, 0.51, -0.21, 0.028);
    back.rotation.x = -0.08;
    // sandaran tangan melengkung
    for (const sx of [-1, 1]) {
      cyl(g, 0.014, 0.014, 0.20, m.metal, sx * 0.265, 0.46, -0.02, 10);
      rbx(g, 0.055, 0.026, 0.28, m.black, sx * 0.265, 0.65, -0.01, 0.01);
    }
    if (gaming) {
      rbx(g, 0.055, bh - 0.14, 0.08, m.red, -0.21, 0.56, -0.20, 0.018);
      rbx(g, 0.055, bh - 0.14, 0.08, m.red, 0.21, 0.56, -0.20, 0.018);
      const neck = new THREE.Mesh(puff(0.24, 0.11, 0.08, 0.5), m.red);
      neck.position.set(0, 1.18, -0.18); neck.castShadow = true; g.add(neck);
    }
    return g;
  },
  monitor(inch = 24, curved = false) {
    const m = MAT(), g = new THREE.Group();
    const w = inch * 0.0221, h = w * 0.5625;
    rbx(g, 0.23, 0.012, 0.16, m.metal, 0, 0, 0, 0.005);
    rbx(g, 0.036, 0.23, 0.022, m.metal, 0, 0.012, -0.035, 0.006);
    rbx(g, w + 0.014, h + 0.014, 0.024, m.black, 0, 0.125, -0.025, 0.006);
    const scrMat = new THREE.MeshStandardMaterial({ map: screenTex('desk'), emissiveMap: screenTex('desk'), emissive: '#a8c8ff', emissiveIntensity: 0.45, roughness: 0.12, metalness: 0.05 });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), scrMat);
    scr.position.set(0, 0.132 + h / 2, -0.012); g.add(scr);
    return g;
  },
  keyboard() {
    const m = MAT(), g = new THREE.Group();
    rbx(g, 0.42, 0.018, 0.135, m.black, 0, 0, 0, 0.005);
    bx(g, 0.38, 0.006, 0.105, m.metal, 0, 0.017, 0);
    // mouse ergonomis membulat
    const mouse = new THREE.Mesh(puff(0.062, 0.032, 0.105, 0.55), m.black);
    mouse.position.set(0.30, 0.014, 0.01); mouse.castShadow = true; g.add(mouse);
    return g;
  },
  lampuMeja() {
    const m = MAT(), g = new THREE.Group();
    cyl(g, 0.072, 0.08, 0.02, m.metal, 0, 0, 0, 20);
    const arm = cyl(g, 0.008, 0.009, 0.36, m.metal, 0, 0.02, -0.01, 10); arm.rotation.x = 0.22;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.082, 0.11, 20, 1, true), m.shade);
    head.material.side = THREE.DoubleSide;
    head.position.set(0, 0.38, 0.08); head.rotation.x = 0.45; head.castShadow = true; g.add(head);
    g.userData.light = { color: '#ffd29a', intensity: 1.9, y: 0.39, z: 0.1, dist: 3.2 };
    return g;
  },
  rakBuku(w, h, d, tone = 'white', seed = 3) {
    const m = MAT(), g = new THREE.Group(), r = rnd(seed), t = 0.022;
    rbx(g, t, h, d, m[tone], -w / 2 + t / 2, 0, 0, 0.005); rbx(g, t, h, d, m[tone], w / 2 - t / 2, 0, 0, 0.005);
    rbx(g, w, t, d, m[tone], 0, h - t, 0, 0.005); rbx(g, w, 0.065, d, m[tone], 0, 0, 0, 0.005);
    bx(g, w, h, 0.012, m[tone], 0, 0, -d / 2 + 0.006);
    const n = Math.max(3, Math.round(h / 0.38));
    for (let i = 1; i < n; i++) {
      const y = 0.065 + i * (h - 0.09) / n;
      rbx(g, w - 2 * t, t, d - 0.01, m[tone], 0, y - t, 0.005, 0.004);
    }
    for (let i = 0; i < n; i++) {
      const y0 = 0.065 + i * (h - 0.09) / n;
      let x = -w / 2 + t + 0.025;
      while (x < w / 2 - t - 0.14) {
        if (r() < 0.24) {
          // hiasan vas keramik kecil di sela buku
          if (r() < 0.45) cyl(g, 0.024, 0.036, 0.13, m.ceramic, x + 0.045, y0, 0.02, 14);
          x += 0.11 + r() * 0.1; continue;
        }
        const bw = 0.024 + r() * 0.028, bh = 0.17 + r() * 0.1;
        rbx(g, bw, Math.min(bh, (h - 0.09) / n - 0.045), d * 0.72, m.books[Math.floor(r() * m.books.length)], x + bw / 2, y0, 0.01, 0.003);
        x += bw + 0.004;
      }
    }
    return g;
  },
  // Tanaman hias realistis (Fiddle-Leaf Fig / Monstera daun melengkung + pot keramik + kaki kayu)
  tanaman(h = 1.0) {
    const m = MAT(), g = new THREE.Group();
    const r = rnd(Math.round(h * 100) + 17);
    // dudukan kaki kayu minimalis + pot keramik melengkung (Lathe)
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      cyl(g, 0.012, 0.014, 0.18, m.oak, Math.cos(a) * 0.145, 0, Math.sin(a) * 0.145, 8);
    }
    const potPts = [
      new THREE.Vector2(0.0, 0.06), new THREE.Vector2(0.115, 0.06),
      new THREE.Vector2(0.155, 0.17), new THREE.Vector2(0.165, 0.31),
      new THREE.Vector2(0.152, 0.34), new THREE.Vector2(0.138, 0.335),
      new THREE.Vector2(0.138, 0.28),
    ];
    const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 24), m.ceramic);
    pot.castShadow = pot.receiveShadow = true; g.add(pot);
    // tanah gelap di dalam pot
    cyl(g, 0.138, 0.135, 0.02, m.black, 0, 0.285, 0, 18);

    // bentuk helai daun melengkung organik
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.bezierCurveTo(0.065, 0.04, 0.085, 0.14, 0.045, 0.22);
    leafShape.bezierCurveTo(0.02, 0.26, 0.005, 0.28, 0, 0.29);
    leafShape.bezierCurveTo(-0.005, 0.28, -0.02, 0.26, -0.045, 0.22);
    leafShape.bezierCurveTo(-0.085, 0.14, -0.065, 0.04, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(leafShape, 3);
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const lx = lp.getX(i), ly = lp.getY(i);
      const bend = -ly * ly * 0.95 + Math.abs(lx) * 0.18;
      lp.setZ(i, bend);
    }
    leafGeo.computeVertexNormals();
    const leafMatA = _texCache.leafA || (_texCache.leafA = new THREE.MeshStandardMaterial({ color: '#396834', roughness: 0.55, metalness: 0.02, side: THREE.DoubleSide }));
    const leafMatB = _texCache.leafB || (_texCache.leafB = new THREE.MeshStandardMaterial({ color: '#4c7d41', roughness: 0.5, metalness: 0.02, side: THREE.DoubleSide }));

    const stemH = Math.max(0.45, h - 0.34);
    const stems = 3;
    for (let s = 0; s < stems; s++) {
      const ang = s * (Math.PI * 2 / stems) + 0.4;
      const sh = stemH * (0.72 + s * 0.14);
      const tx = Math.cos(ang) * 0.07, tz = Math.sin(ang) * 0.07;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tx * 0.2, 0.29, tz * 0.2),
        new THREE.Vector3(tx * 0.65, 0.29 + sh * 0.5, tz * 0.65),
        new THREE.Vector3(tx * 1.15, 0.29 + sh, tz * 1.15),
      ]);
      const st = new THREE.Mesh(new THREE.TubeGeometry(curve, 5, 0.011 - s * 0.001, 5, false), m.walnut);
      st.castShadow = true; g.add(st);

      const nLeaves = 5;
      for (let k = 0; k < nLeaves; k++) {
        const t = 0.3 + (k / (nLeaves - 1)) * 0.7;
        const pt = curve.getPoint(t);
        const lm = new THREE.Mesh(leafGeo, (k + s) % 2 === 0 ? leafMatA : leafMatB);
        lm.position.copy(pt);
        const la = ang + k * 2.399 + (r() - 0.5) * 0.3;
        lm.rotation.set(0.35 + (1 - t) * 0.55, la, (r() - 0.5) * 0.22);
        const sc = (0.72 + 0.42 * Math.sin(t * Math.PI * 0.85)) * Math.min(1.15, h);
        lm.scale.setScalar(sc);
        lm.castShadow = false; lm.receiveShadow = true;
        g.add(lm);
      }
    }
    return g;
  },
  bufetTV(w, d, h) {
    const m = MAT(), g = new THREE.Group();
    rbx(g, w, h - 0.11, d, m.walnut, 0, 0.11, 0, 0.014);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lg = cyl(g, 0.013, 0.02, 0.115, m.metal, sx * (w / 2 - 0.10), 0, sz * (d / 2 - 0.08), 10);
      lg.rotation.z = sx * -0.1;
    }
    // pintu bergaris vertikal (fluted wood slats)
    const n = Math.max(2, Math.round(w / 0.52)), dw = (w - 0.06) / n;
    for (let i = 0; i < n; i++) {
      const px = -w / 2 + 0.03 + (i + 0.5) * dw;
      rbx(g, dw - 0.014, h - 0.16, 0.016, m.oak, px, 0.135, d / 2 - 0.002, 0.005);
      // gagang kuningan tipis
      bx(g, 0.01, 0.09, 0.018, m.chrome, px + (i % 2 ? -dw * 0.36 : dw * 0.36), 0.135 + (h - 0.16) * 0.5, d / 2 + 0.012);
    }
    return g;
  },
  tv(inch) {
    const m = MAT(), g = new THREE.Group();
    const w = inch * 0.0221, h = w * 0.5625;
    // dua kaki V ramping
    for (const sx of [-1, 1]) {
      rbx(g, 0.018, 0.012, 0.22, m.metal, sx * w * 0.34, 0, 0, 0.004);
      rbx(g, 0.016, 0.07, 0.02, m.metal, sx * w * 0.34, 0.01, -0.015, 0.004);
    }
    rbx(g, w + 0.014, h + 0.014, 0.026, m.black, 0, 0.075, -0.02, 0.006);
    const tvMat = new THREE.MeshStandardMaterial({ map: screenTex('tv'), emissiveMap: screenTex('tv'), emissive: '#b4d0ff', emissiveIntensity: 0.55, roughness: 0.08, metalness: 0.08 });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tvMat);
    scr.position.set(0, 0.082 + h / 2, -0.006); g.add(scr);
    g.userData.light = { color: '#9ec3ff', intensity: 1.3, y: 0.09 + h / 2, z: 0.6, dist: 3.5 };
    g.userData.inch = inch;
    return g;
  },
  sofa(w, d = 0.88, kain = 'fabric2') {
    const m = MAT(), g = new THREE.Group(), arm = 0.15;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lg = cyl(g, 0.018, 0.026, 0.10, m.walnut, sx * (w / 2 - 0.09), 0, sz * (d / 2 - 0.09), 12);
      lg.rotation.z = sx * -0.08;
    }
    rbx(g, w, 0.22, d, m[kain], 0, 0.10, 0, 0.04);
    const seats = Math.max(1, Math.round((w - 2 * arm) / 0.62)), sw = (w - 2 * arm) / seats;
    for (let i = 0; i < seats; i++) {
      const sx = -w / 2 + arm + (i + 0.5) * sw;
      rbx(g, sw - 0.02, 0.14, d - 0.20, m[kain], sx, 0.31, 0.08, 0.05);
      const bk = rbx(g, sw - 0.03, 0.42, 0.17, m[kain], sx, 0.39, -d / 2 + 0.14, 0.055);
      bk.rotation.x = -0.14;
    }
    for (const sx of [-1, 1]) rbx(g, arm, 0.52, d - 0.02, m[kain], sx * (w / 2 - arm / 2), 0.10, 0, 0.045);
    const pil = new THREE.Mesh(puff(0.38, 0.36, 0.14, 0.5), m.cushion);
    pil.position.set(-w / 2 + arm + 0.24, 0.58, -d / 2 + 0.30); pil.rotation.set(-0.22, 0.28, 0.06);
    pil.castShadow = pil.receiveShadow = true; g.add(pil);
    return g;
  },
  mejaKopi(w, d) {
    const m = MAT(), g = new THREE.Group();
    rbx(g, w, 0.032, d, m.oak, 0, 0.38, 0, 0.01);
    rbx(g, w - 0.14, 0.02, d - 0.14, m.walnut, 0, 0.13, 0, 0.006);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lg = cyl(g, 0.014, 0.02, 0.38, m.walnut, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 12);
      lg.rotation.z = sx * -0.06;
    }
    // tumpukan buku & vas dekorasi di atas meja kopi
    rbx(g, 0.24, 0.025, 0.18, m.white, -0.15, 0.412, 0.02, 0.004, 0.12);
    rbx(g, 0.20, 0.022, 0.15, m.books[1], -0.14, 0.437, 0.02, 0.004, -0.05);
    cyl(g, 0.036, 0.048, 0.12, m.ceramic, 0.18, 0.412, -0.04, 18);
    return g;
  },
  karpet(w, d, a1 = 'rugA', a2 = 'rugB') {
    const m = MAT(), g = new THREE.Group();
    const c1 = '#' + m[a1].color.getHexString(), c2 = '#' + m[a2].color.getHexString();
    const rm = new THREE.MeshStandardMaterial({ map: rugTex(c1, c2), roughness: 0.98, metalness: 0 });
    const a = rbx(g, w, 0.012, d, rm, 0, 0.001, 0, 0.005); a.castShadow = false;
    g.userData.noCollide = true;
    return g;
  },
  lampuBerdiri() {
    const m = MAT(), g = new THREE.Group();
    cyl(g, 0.15, 0.165, 0.024, m.metal, 0, 0, 0, 24);
    cyl(g, 0.011, 0.013, 1.38, m.metal, 0, 0.024, 0, 14);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.21, 0.28, 28, 1, true), m.shade);
    sh.material.side = THREE.DoubleSide;
    sh.position.y = 1.46; sh.castShadow = true; g.add(sh);
    g.userData.light = { color: '#ffc98a', intensity: 2.3, y: 1.42, z: 0, dist: 4.2 };
    return g;
  },
  pc() {
    const m = MAT(), g = new THREE.Group();
    rbx(g, 0.21, 0.44, 0.42, m.black, 0, 0, 0, 0.012);
    bx(g, 0.005, 0.36, 0.34, m.ledC, 0.104, 0.04, 0);
    return g;
  },
  beanbag() {
    const m = MAT(), g = new THREE.Group();
    const b = new THREE.Mesh(puff(0.76, 0.48, 0.76, 0.65), m.red);
    b.position.y = 0.23; b.castShadow = b.receiveShadow = true; g.add(b);
    return g;
  },
  // ---- kamar tidur. Kasur: kepala (headboard) di -Z menempel dinding, kaki ke +Z
  kasur(w) {
    const m = MAT(), g = new THREE.Group(), D = 2.08, W = w + 0.06, zb = 0.04;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cyl(g, 0.022, 0.032, 0.085, m.walnut, sx * (W / 2 - 0.08), 0, zb + sz * (0.98 - 0.08), 12);
    }
    rbx(g, W, 0.22, 2.0, m.walnut, 0, 0.08, zb, 0.02);                        // rangka divan membulat
    rbx(g, w, 0.22, 1.96, m.sheet, 0, 0.30, zb, 0.042);                       // kasur empuk membulat
    // bed cover bergelombang lembut (bukan kotak 90 derajat)
    const dz0 = -D / 2 + 0.08 + 0.60, dz1 = D / 2 + 0.015, dl = dz1 - dz0, dc = (dz0 + dz1) / 2;
    const topDuvet = new THREE.Mesh(duvetGeo(w + 0.07, 0.075, dl, 0.012), m.duvet);
    topDuvet.position.set(0, 0.545, dc); topDuvet.castShadow = topDuvet.receiveShadow = true; g.add(topDuvet);
    // jatuhan samping & depan membulat halus
    for (const sx of [-1, 1]) rbx(g, 0.045, 0.26, dl - 0.02, m.duvet, sx * (w / 2 + 0.025), 0.30, dc, 0.02);
    rbx(g, w + 0.07, 0.26, 0.045, m.duvet, 0, 0.30, dz1 - 0.01, 0.02);
    // lipatan atas selimut (collar empuk)
    const fold = new THREE.Mesh(duvetGeo(w + 0.08, 0.085, 0.22, 0.008), m.duvet);
    fold.position.set(0, 0.575, dz0 + 0.11); fold.castShadow = fold.receiveShadow = true; g.add(fold);
    // selimut aksen (throw) melengkung lembut di kaki kasur
    const thr = new THREE.Mesh(duvetGeo(w + 0.10, 0.065, 0.44, 0.010), m.throw);
    thr.position.set(0, 0.595, D / 2 - 0.32); thr.castShadow = thr.receiveShadow = true; g.add(thr);
    for (const sx of [-1, 1]) rbx(g, 0.04, 0.22, 0.42, m.throw, sx * (w / 2 + 0.048), 0.38, D / 2 - 0.32, 0.018);

    // bantal tidur empuk + bantal aksen tersandar natural
    const n = w >= 1.4 ? 2 : 1, pw = (w - 0.14) / n - 0.04;
    for (let i = 0; i < n; i++) {
      const px = -((n - 1) / 2) * (pw + 0.05) + i * (pw + 0.05);
      const pil = new THREE.Mesh(puff(pw, 0.15, 0.44, 0.55), m.sheet);
      pil.position.set(px, 0.60, -D / 2 + 0.08 + 0.28); pil.rotation.x = -0.32;
      pil.castShadow = pil.receiveShadow = true; g.add(pil);
    }
    if (n === 2) {
      const c1 = new THREE.Mesh(puff(0.40, 0.36, 0.14, 0.52), m.throw);
      c1.position.set(-0.14, 0.67, -D / 2 + 0.50); c1.rotation.set(-0.38, -0.14, -0.04);
      c1.castShadow = c1.receiveShadow = true; g.add(c1);
      const c2 = new THREE.Mesh(puff(0.34, 0.32, 0.13, 0.52), m.cushion);
      c2.position.set(0.18, 0.65, -D / 2 + 0.52); c2.rotation.set(-0.34, 0.18, 0.05);
      c2.castShadow = c2.receiveShadow = true; g.add(c2);
    } else {
      const c1 = new THREE.Mesh(puff(0.36, 0.32, 0.13, 0.52), m.throw);
      c1.position.set(0.06, 0.66, -D / 2 + 0.49); c1.rotation.set(-0.36, 0.12, 0.04);
      c1.castShadow = c1.receiveShadow = true; g.add(c1);
    }
    // headboard tufted bergaris vertikal (channel-tufted modern)
    rbx(g, W + 0.02, 1.08, 0.06, m.walnut, 0, 0, -D / 2 + 0.03, 0.015);
    const cols = Math.max(4, Math.round(W / 0.24)), cw = (W - 0.06) / cols;
    for (let i = 0; i < cols; i++) {
      const cx = -W / 2 + 0.03 + (i + 0.5) * cw;
      rbx(g, cw - 0.008, 0.72, 0.065, m.head, cx, 0.33, -D / 2 + 0.065, 0.025);
    }
    return g;
  },
  nakas() {
    const m = MAT(), g = new THREE.Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lg = cyl(g, 0.011, 0.016, 0.12, m.walnut, sx * 0.18, 0, sz * 0.15, 10);
      lg.rotation.z = sx * -0.08;
    }
    rbx(g, 0.45, 0.40, 0.40, m.oak, 0, 0.115, 0, 0.012);
    for (const [y, h] of [[0.135, 0.165], [0.315, 0.165]]) {
      rbx(g, 0.415, h, 0.016, m.white, 0, y, 0.198, 0.005);
      rbx(g, 0.11, 0.012, 0.02, m.chrome, 0, y + h / 2, 0.214, 0.004);
    }
    // buku kecil di atas nakas
    rbx(g, 0.15, 0.02, 0.21, m.books[2], -0.10, 0.515, 0.03, 0.003, 0.15);
    return g;
  },
  lampuTidur() {
    const m = MAT(), g = new THREE.Group();
    const pts = [
      new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.065, 0.0),
      new THREE.Vector2(0.088, 0.08), new THREE.Vector2(0.072, 0.17),
      new THREE.Vector2(0.032, 0.21), new THREE.Vector2(0.0, 0.21),
    ];
    const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), m.ceramic);
    b.castShadow = b.receiveShadow = true; g.add(b);
    cyl(g, 0.008, 0.008, 0.09, m.chrome, 0, 0.20, 0, 12);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.14, 0.17, 24, 1, true), m.shade);
    sh.material.side = THREE.DoubleSide;
    sh.position.y = 0.345; sh.castShadow = true; g.add(sh);
    g.userData.light = { color: '#ffc98e', intensity: 1.1, y: 0.33, z: 0, dist: 2.8 };
    return g;
  },
  lemari(w, d = 0.6, h = 2.1) {
    const m = MAT(), g = new THREE.Group();
    bx(g, w - 0.04, 0.075, d - 0.08, m.black, 0, 0, -0.02);
    rbx(g, w, h - 0.075, d - 0.03, m.oak, 0, 0.075, -0.015, 0.01);
    const n = Math.min(4, Math.max(2, Math.round(w / 0.5))), dw = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * dw;
      rbx(g, dw - 0.008, h - 0.105, 0.022, m.white, x, 0.09, d / 2 - 0.02, 0.005);
      const hx = x + (i % 2 ? -1 : 1) * (dw / 2 - 0.055);
      rbx(g, 0.014, 0.36, 0.026, m.chrome, hx, 0.94, d / 2 + 0.003, 0.005);
      if (i === n - 1) bx(g, dw - 0.15, h - 0.48, 0.005, m.mirror, x, 0.30, d / 2 - 0.006);
    }
    return g;
  },
  mejaRias(w) {
    const m = MAT(), g = new THREE.Group(), d = 0.42;
    rbx(g, w, 0.03, d, m.oak, 0, 0.72, 0, 0.009);
    rbx(g, w - 0.04, 0.12, d - 0.04, m.white, 0, 0.60, -0.01, 0.008);
    rbx(g, 0.18, 0.012, 0.02, m.chrome, 0, 0.66, d / 2 - 0.02, 0.004);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lg = cyl(g, 0.012, 0.018, 0.60, m.walnut, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 10);
      lg.rotation.z = sx * -0.04;
    }
    const fr = cyl(g, 0.33, 0.33, 0.026, m.walnut, 0, 0, 0, 40); fr.rotation.x = Math.PI / 2; fr.position.set(0, 1.42, -d / 2 + 0.015);
    const mi = cyl(g, 0.305, 0.305, 0.006, m.mirror, 0, 0, 0, 40); mi.rotation.x = Math.PI / 2; mi.position.set(0, 1.42, -d / 2 + 0.03);
    rbx(g, 0.12, 0.08, 0.08, m.ceramic, -w / 2 + 0.15, 0.75, -0.05, 0.01);
    cyl(g, 0.022, 0.026, 0.11, m.ceramic, w / 2 - 0.15, 0.75, -0.06, 14);
    return g;
  },
  bangku() {
    const m = MAT(), g = new THREE.Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lg = cyl(g, 0.012, 0.016, 0.40, m.walnut, sx * 0.13, 0, sz * 0.13, 10);
      lg.rotation.z = sx * -0.08;
    }
    const s = new THREE.Mesh(puff(0.40, 0.095, 0.40, 0.45), m.throw);
    s.position.y = 0.43; s.castShadow = s.receiveShadow = true; g.add(s);
    return g;
  },
  led(w, color = 'ledM') { const m = MAT(), g = new THREE.Group(); bx(g, w, 0.025, 0.012, m[color], 0, 0, 0); g.userData.noCollide = true; return g; },
};

// ------------------------------------------------------------ analisis ruangan
const SIDES = {
  xmin: { normal: [1, 0], rot: Math.PI / 2, opp: 'xmax', label: 'kiri' },
  xmax: { normal: [-1, 0], rot: -Math.PI / 2, opp: 'xmin', label: 'kanan' },
  zmin: { normal: [0, 1], rot: 0, opp: 'zmax', label: 'belakang' },
  zmax: { normal: [0, -1], rot: Math.PI, opp: 'zmin', label: 'depan' },
};
const nameOf = (o) => (o && o.name) || '';

// tekstur scan dari model rumah dipakai ulang untuk furnitur paket (kayu oak, kayu gelap, kain linen)
function applyScanTextures(tx) {
  if (!tx) return;
  const m = MAT();
  const use = (mt, src, keepColor) => {
    if (!src || !src.map) return;
    Object.assign(mt, { map: src.map, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null, roughness: src.roughnessMap ? 1 : mt.roughness });
    if (!keepColor) mt.color.set('#ffffff');
    mt.needsUpdate = true;
  };
  use(m.oak, tx.oak); use(m.walnut, tx.dark);
  for (const k of ['fabric', 'fabric2', 'cushion', 'red', 'sheet', 'duvet', 'throw', 'head']) use(m[k], tx.linen, true);
}

export function createPaket({ scene, model, colliders, onMaterial, textures }) {
  applyScanTextures(textures);
  const assets = {};
  const ray = new THREE.Raycaster();
  const struktur = [], bukaan = [], obstacles = [];
  model.getObjectByName('GRP_Struktur')?.traverse(o => o.isMesh && struktur.push(o));
  model.getObjectByName('GRP_Bukaan')?.traverse(o => o.isMesh && bukaan.push(o));
  // perabot yang sudah ada jadi penghalang; detail kecil (sakelar, rel) dan gorden di dinding diabaikan
  ['GRP_Fixture', 'GRP_Furnitur'].forEach(n => model.getObjectByName(n)?.traverse(o => o.isMesh && !/^(DETAIL_|FURN_Gorden)/.test(o.name) && obstacles.push(o)));
  const wallTargets = struktur.concat(bukaan);
  const placedByRoom = {};
  const tweens = [];

  function cast(origin, dir, far, targets) {
    ray.set(origin, dir); ray.far = far;
    return ray.intersectObjects(targets, false)[0] || null;
  }

  function analyze(kode) {
    const floor = model.getObjectByName('SWAP_Lantai_' + kode);
    if (!floor) return null;
    const fb = new THREE.Box3().setFromObject(floor);
    const y0 = fb.max.y, c = fb.getCenter(new THREE.Vector3());
    // batas bersih ruangan: raycast di atas kusen pintu (2,8 m) ke empat arah, dibatasi kotak lantai
    const hi = y0 + 2.8, o = new THREE.Vector3(c.x, hi, c.z);
    const reach = (dx, dz, lim) => { const h = cast(o, new THREE.Vector3(dx, 0, dz), 12, struktur); return h ? Math.min(h.distance, lim) : lim; };
    const X0 = c.x - reach(-1, 0, c.x - fb.min.x), X1 = c.x + reach(1, 0, fb.max.x - c.x);
    const Z0 = c.z - reach(0, -1, c.z - fb.min.z), Z1 = c.z + reach(0, 1, fb.max.z - c.z);
    const R = { kode, X0, X1, Z0, Z1, y0, W: X1 - X0, D: Z1 - Z0, sides: {}, windows: [], doors: [] };
    R.nx = Math.ceil(R.W / CELL); R.nz = Math.ceil(R.D / CELL);
    R.grid = new Uint8Array(R.nx * R.nz);

    for (const [s, S] of Object.entries(SIDES)) {
      const len = s[0] === 'x' ? R.D : R.W, depthMax = s[0] === 'x' ? R.W : R.D;
      const n = Math.floor(len / STEP), types = new Array(n);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) * STEP;
        const p = toWorld(R, s, t, 0.25), dir = new THREE.Vector3(-S.normal[0], 0, -S.normal[1]);
        const at = (h, tg) => cast(new THREE.Vector3(p.x, y0 + h, p.z), dir, 0.45, tg);
        const top = at(2.65, struktur), low = at(0.5, wallTargets), high = at(1.5, wallTargets);
        const ln = nameOf(low?.object), hn = nameOf(high?.object);
        let ty;
        if (!top && !low) ty = 'open';
        else if (!low || ln.startsWith('PINTU_')) ty = 'door';
        else if (ln.startsWith('KACA') || ln.startsWith('KUSEN')) ty = 'glassdoor';
        else if (!high || hn.startsWith('KACA') || hn.startsWith('KUSEN')) ty = 'window';
        else ty = 'solid';
        types[i] = ty;
      }
      // satukan menjadi segmen
      const segs = [];
      for (let i = 0; i < n; i++) {
        const last = segs[segs.length - 1];
        if (last && last.type === types[i]) last.b = (i + 1) * STEP; else segs.push({ type: types[i], a: i * STEP, b: (i + 1) * STEP });
      }
      // segmen pendek (kusen 5 cm) digabung ke tetangganya
      for (let k = segs.length - 1; k >= 0; k--) if (segs[k].b - segs[k].a < 0.12 && segs.length > 1) {
        const nb = segs[k - 1] || segs[k + 1];
        nb.a = Math.min(nb.a, segs[k].a); nb.b = Math.max(nb.b, segs[k].b); segs.splice(k, 1);
      }
      R.sides[s] = { len, depthMax, types, segs };
      for (const g of segs) {
        const mid = (g.a + g.b) / 2, w = g.b - g.a;
        if (g.type === 'window' || g.type === 'glassdoor') R.windows.push({ side: s, a: g.a, b: g.b, p: toWorld(R, s, mid, 0) });
        if (g.type === 'door' || g.type === 'glassdoor' || g.type === 'open') {
          R.doors.push({ side: s, a: g.a, b: g.b, type: g.type, p: toWorld(R, s, mid, 0) });
          const dd = g.type === 'door' ? (w <= 1.05 ? w + 0.05 : 0.8) : 0.7;
          mark(R, rectOn(R, s, g.a - 0.05, g.b + 0.05, 0, dd), 1);
        }
      }
    }
    // penghalang yang sudah ada (kitchen set, kloset, dll.) di bawah 1,3 m
    for (const ob of obstacles) {
      const b = new THREE.Box3().setFromObject(ob);
      if (b.min.y > y0 + 1.3 || b.max.x < X0 || b.min.x > X1 || b.max.z < Z0 || b.min.z > Z1) continue;
      mark(R, { x0: b.min.x - 0.05, x1: b.max.x + 0.05, z0: b.min.z - 0.05, z1: b.max.z + 0.05 }, 2);
    }
    return R;
  }

  // ------------------------------------------------------------ geometri bantu
  function toWorld(R, s, t, depth) {
    switch (s) {
      case 'xmin': return new THREE.Vector3(R.X0 + depth, R.y0, R.Z0 + t);
      case 'xmax': return new THREE.Vector3(R.X1 - depth, R.y0, R.Z0 + t);
      case 'zmin': return new THREE.Vector3(R.X0 + t, R.y0, R.Z0 + depth);
      default: return new THREE.Vector3(R.X0 + t, R.y0, R.Z1 - depth);
    }
  }
  function rectOn(R, s, t0, t1, d0, d1) {
    const a = toWorld(R, s, t0, d0), b = toWorld(R, s, t1, d1);
    return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
  }
  function cells(R, r, fn) {
    const i0 = Math.max(0, Math.floor((r.x0 - R.X0) / CELL + 1e-6)), i1 = Math.min(R.nx, Math.ceil((r.x1 - R.X0) / CELL - 1e-6));
    const j0 = Math.max(0, Math.floor((r.z0 - R.Z0) / CELL + 1e-6)), j1 = Math.min(R.nz, Math.ceil((r.z1 - R.Z0) / CELL - 1e-6));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (fn(j * R.nx + i) === false) return false;
    return true;
  }
  function mark(R, r, v) { cells(R, r, k => { if (R.grid[k] < v) R.grid[k] = v; }); }
  const inside = (R, r) => r.x0 >= R.X0 - 1e-3 && r.x1 <= R.X1 + 1e-3 && r.z0 >= R.Z0 - 1e-3 && r.z1 <= R.Z1 + 1e-3;
  const free = (R, r, maxVal = 0) => inside(R, r) && cells(R, r, k => R.grid[k] <= maxVal);
  const wallOk = (R, s, t0, t1, allow) => {
    const S = R.sides[s]; if (!S) return false;
    for (let i = Math.max(0, Math.floor(t0 / STEP)); i < Math.min(S.types.length, Math.ceil(t1 / STEP)); i++) if (!allow.includes(S.types[i])) return false;
    return t0 >= -1e-6 && t1 <= S.len + 1e-6;
  };
  const center = (r) => new THREE.Vector3((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const nearestWin = (R, p) => R.windows.reduce((m, w) => Math.min(m, dist2(p, w.p)), Infinity);
  const winOn = (R, s) => R.windows.some(w => w.side === s);
  const adj = (s) => Object.keys(SIDES).filter(k => k !== s && k !== SIDES[s].opp);

  // kandidat menempel dinding
  function wallCandidates(R, it) {
    const out = [];
    const allow = it.tall ? ['solid'] : it.slim ? ['solid', 'window'] : (it.h <= 0.85 ? ['solid', 'window'] : ['solid']);
    for (const s of Object.keys(SIDES)) {
      const S = R.sides[s]; if (!S) continue;
      for (let t = it.w / 2; t <= S.len - it.w / 2 + 1e-6; t += STEP) {
        if (!wallOk(R, s, t - it.w / 2, t + it.w / 2, allow)) continue;
        // barang tinggi (lemari, rak) jaga jarak 15 cm dari jendela: gorden menjuntai lebih lebar dari kusennya
        if (it.tall && R.windows.some(wn => wn.side === s && wn.a < t + it.w / 2 + 0.15 && wn.b > t - it.w / 2 - 0.15)) continue;
        const foot = rectOn(R, s, t - it.w / 2, t + it.w / 2, 0, it.d);
        if (!free(R, foot)) continue;
        const front = it.front ? rectOn(R, s, t - it.w / 2, t + it.w / 2, it.d, it.d + it.front) : null;
        if (front && !free(R, front, 1)) continue;
        out.push({ side: s, t, w: it.w, d: it.d, foot, front, c: center(foot), rot: SIDES[s].rot, n: SIDES[s].normal, wallP: toWorld(R, s, t, 0) });
      }
    }
    return out;
  }
  // kandidat menghadap barang lain (sofa menghadap TV)
  function facingCandidates(R, it, target) {
    const out = [], [nx, nz] = target.n, along = [-nz, nx];
    for (let gap = 0.9; gap <= 3.4; gap += 0.05) for (const off of [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3]) {
      const cx = target.c.x + nx * (target.d / 2 + gap + it.d / 2) + along[0] * off;
      const cz = target.c.z + nz * (target.d / 2 + gap + it.d / 2) + along[1] * off;
      const hw = (nx ? it.d : it.w) / 2, hd = (nx ? it.w : it.d) / 2;
      const foot = { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd };
      if (!free(R, foot)) continue;
      // jarak punggung sofa ke dinding: menempel (<6 cm) atau ada jalur >= 60 cm
      const backX = cx + nx * it.d / 2, backZ = cz + nz * it.d / 2;
      const back = nx > 0 ? R.X1 - backX : nx < 0 ? backX - R.X0 : nz > 0 ? R.Z1 - backZ : backZ - R.Z0;
      if (!(back < 0.06 || back >= 0.6)) continue;
      out.push({ foot, c: new THREE.Vector3(cx, 0, cz), rot: target.rot + Math.PI, n: [-nx, -nz], w: it.w, d: it.d, gap, against: back < 0.06, off });
    }
    return out;
  }
  function best(cands, score) {
    let b = null;
    for (const c of cands) { const r = score(c); if (r && r.s > -1e9 && (!b || r.s > b.s)) b = { ...r, c }; }
    return b;
  }

  // ------------------------------------------------------------ penempatan
  function put(R, group, c, extra = {}) {
    group.position.set(c.c.x, R.y0, c.c.z);
    group.rotation.y = c.rot;
    group.userData = { ...group.userData, ...extra };
    return group;
  }
  function commit(R, c, solid = true) { if (solid) mark(R, c.foot, 2); if (c.front) mark(R, c.front, 1); }
  function attach(parent, child, x, y, z, ry = 0) { child.position.set(x, y, z); child.rotation.y = ry; parent.add(child); return child; }

  // ------------------------------------------------------------ PAKET
  const PAKET = {
    kerja: {
      nama: 'Ruang Kerja',
      run(R, rep) {
        const items = [];
        // 1. meja kerja: cahaya dari samping, tidak membelakangi pintu
        let desk = null;
        for (const v of [{ w: 1.2, d: 0.6 }, { w: 1.0, d: 0.55 }, { w: 0.8, d: 0.5 }]) {
          desk = best(wallCandidates(R, { ...v, h: 0.75, front: 0.85 }), c => {
            let s = 0, why = [];
            const wd = nearestWin(R, c.c);
            if (isFinite(wd)) s += 4 - wd;
            if (adj(c.side).some(a => winOn(R, a)) && isFinite(wd) && wd < 2) { s += 2; why.push('dekat jendela dengan cahaya dari samping, layar tidak silau'); }
            if (winOn(R, SIDES[c.side].opp)) { s -= 2; }
            if (R.windows.some(w => w.side === c.side && Math.abs(w.p.x - c.wallP.x) + Math.abs(w.p.z - c.wallP.z) < c.w / 2 + 0.2)) s -= 1;
            if (R.doors.some(d => d.side === SIDES[c.side].opp)) { s -= 1; } else why.push('tidak membelakangi pintu');
            return { s, why: why.join(', ') || 'di dinding yang paling lapang' };
          });
          if (desk) { desk.v = v; break; }
        }
        if (!desk) { rep.skipped.push({ nama: 'Meja kerja', alasan: 'tidak ada dinding kosong yang cukup' }); return items; }
        commit(R, desk.c);
        const g = put(R, F.meja(desk.v.w, desk.v.d), desk.c, { nama: 'Meja kerja' });
        attach(g, F.monitor(24), 0, 0.75, -desk.v.d / 2 + 0.17);
        attach(g, F.keyboard(), -0.05, 0.75, 0.08);
        attach(g, F.lampuMeja(), desk.v.w / 2 - 0.15, 0.75, -desk.v.d / 2 + 0.15, -0.6);
        items.push(g);
        rep.placed.push({ nama: `Meja kerja ${Math.round(desk.v.w * 100)} cm + monitor + lampu`, alasan: desk.why });
        const chair = F.kursiKerja(); chair.position.set(desk.c.c.x + desk.c.n[0] * (desk.v.d / 2 + 0.32), R.y0, desk.c.c.z + desk.c.n[1] * (desk.v.d / 2 + 0.32));
        chair.rotation.y = desk.c.rot + Math.PI; chair.userData.nama = 'Kursi kerja'; items.push(chair);
        rep.placed.push({ nama: 'Kursi ergonomis', alasan: 'di depan meja, ruang tarik kursi 85 cm' });
        // 2. rak buku: idealnya di belakang kursi (jadi latar video call)
        const shelf = best(wallCandidates(R, { w: 0.8, d: 0.3, h: 1.8, tall: true, front: 0.5 }), c => {
          let s = dist2(c.c, desk.c.c) * 0.4, why = 'di dinding kosong, jauh dari meja';
          if (c.side === SIDES[desk.c.side].opp) { s += 2; why = 'di belakang kursi, jadi latar saat video call'; }
          return { s, why };
        });
        if (shelf) { commit(R, shelf.c); items.push(put(R, F.rakBuku(0.8, 1.8, 0.3), shelf.c, { nama: 'Rak buku' })); rep.placed.push({ nama: 'Rak buku', alasan: shelf.why }); }
        else rep.skipped.push({ nama: 'Rak buku', alasan: 'tidak ada dinding kosong 80 cm yang tidak menutup jendela/pintu' });
        // 3. tanaman: di sudut, dekat jendela
        const plant = best(wallCandidates(R, { w: 0.4, d: 0.4, h: 1.0, slim: true }), c => {
          const S = R.sides[c.side], corner = Math.min(c.t, S.len - c.t) < 0.35;
          return { s: (corner ? 2 : 0) + (isFinite(nearestWin(R, c.c)) ? 2 - nearestWin(R, c.c) : 0) - (dist2(c.c, desk.c.c) < 0.8 ? 1 : 0), why: corner ? 'di sudut dekat cahaya' : 'dekat jendela' };
        });
        if (plant) { commit(R, plant.c); items.push(put(R, F.tanaman(1.0), plant.c, { nama: 'Tanaman' })); rep.placed.push({ nama: 'Tanaman hias', alasan: plant.why }); }
        else rep.skipped.push({ nama: 'Tanaman hias', alasan: 'tidak ada sudut kosong tersisa' });
        return items;
      },
    },

    theater: {
      nama: 'Home Theater',
      run(R, rep) {
        const items = [];
        let tvu = null;
        for (const v of [{ w: 1.6, d: 0.42 }, { w: 1.2, d: 0.4 }]) {
          tvu = best(wallCandidates(R, { ...v, h: 0.5 }), c => {
            let s = 0; const why = [];
            const depth = R.sides[c.side].depthMax - c.d;
            if (winOn(R, c.side)) s -= 3; else why.push('dinding TV tanpa jendela');
            if (winOn(R, SIDES[c.side].opp)) s -= 2; else why.push('tidak ada jendela di belakang penonton, layar tidak silau');
            s += depth >= 2.4 ? 3 : depth - 0.4;
            s += 1 - Math.abs(c.t - R.sides[c.side].len / 2) / R.sides[c.side].len * 2;
            return { s, why: why.join(', ') || 'posisi terbaik yang tersedia' };
          });
          if (tvu) { tvu.v = v; break; }
        }
        if (!tvu) { rep.skipped.push({ nama: 'Bufet TV', alasan: 'tidak ada dinding kosong yang cukup' }); return items; }
        commit(R, tvu.c);
        // sofa menghadap TV di jarak pandang terbaik
        let sofa = null;
        for (const v of [{ w: 2.0, d: 0.88, nama: 'Sofa 3 dudukan' }, { w: 1.6, d: 0.85, nama: 'Sofa 2 dudukan' }, { w: 1.2, d: 0.8, nama: 'Loveseat' }]) {
          sofa = best(facingCandidates(R, v, tvu.c), c => ({ s: 3 - Math.abs(c.gap + 0.4 - 2.4) + (c.against ? 0.4 : 0) - Math.abs(c.off) }));
          if (sofa) { sofa.v = v; break; }
        }
        const view = sofa ? sofa.c.gap + 0.4 : 0;
        const inch = view >= 2.1 ? 55 : view >= 1.5 ? 43 : 32;
        const unit = put(R, F.bufetTV(tvu.v.w, tvu.v.d, 0.5), tvu.c, { nama: 'Bufet TV' });
        attach(unit, F.tv(inch), 0, 0.5, -0.02);
        items.push(unit);
        rep.placed.push({ nama: `Bufet TV + TV ${inch}"`, alasan: tvu.why + (sofa && inch < 55 ? `; TV ${inch}" karena jarak pandang hanya ${view.toFixed(1)} m` : '') });
        if (!sofa) { rep.skipped.push({ nama: 'Sofa', alasan: 'tidak ada ruang di depan TV dengan jalur jalan yang cukup' }); return items; }
        commit(R, sofa.c);
        let sofaObj;
        if (assets.sofa && sofa.v.w >= 1.5) {
          // model sofa beludru (Wayfair, CC BY 4.0) diskalakan ke lebar sofa; origin dipusatkan di alas.
          // sofa 2 dudukan: lebar diperkecil, tinggi & kedalaman hanya sedikit agar proporsi tetap wajar
          sofaObj = new THREE.Group();
          const kx = sofa.v.w / 2.19, kyz = Math.min(1, Math.max(0.88, kx * 1.12)), inner = assets.sofa.clone(true);
          inner.scale.set(kx, kyz, kyz); inner.position.set(0.02 * kx, 0, 0.116 * kyz);
          sofaObj.add(inner);
        } else sofaObj = F.sofa(sofa.v.w, sofa.v.d);
        items.push(put(R, sofaObj, sofa.c, { nama: sofa.v.nama }));
        rep.placed.push({ nama: sofa.v.nama, alasan: `menghadap TV, jarak pandang ±${view.toFixed(1)} m${sofa.c.against ? ', menempel dinding' : ', ada jalur di belakang sofa'}` });
        // meja kopi di antara sofa dan TV
        const [nx, nz] = sofa.c.n;
        let table = null;
        for (const v of [{ w: 1.0, d: 0.5 }, { w: 0.8, d: 0.45 }]) {
          const g = 0.38, cx = sofa.c.c.x + nx * (sofa.v.d / 2 + g + v.d / 2), cz = sofa.c.c.z + nz * (sofa.v.d / 2 + g + v.d / 2);
          const hw = (nx ? v.d : v.w) / 2, hd = (nx ? v.w : v.d) / 2;
          const foot = { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd };
          const toTv = sofa.c.gap - g - v.d;
          if (toTv >= 0.45 && free(R, foot)) { table = { c: { foot, c: new THREE.Vector3(cx, 0, cz), rot: sofa.c.rot }, v }; break; }
        }
        if (table) {
          commit(R, table.c);
          items.push(put(R, F.mejaKopi(table.v.w, table.v.d), table.c, { nama: 'Meja kopi' }));
          rep.placed.push({ nama: 'Meja kopi', alasan: 'di antara sofa dan TV, sisa jalur ±45 cm' });
          const rw = Math.min(sofa.v.w + 0.2, 2.0), rd = Math.min(1.4, sofa.c.gap - 0.1);
          const rc = sofa.c.c.clone().add(new THREE.Vector3(nx * (sofa.v.d / 2 + rd / 2 - 0.15), 0, nz * (sofa.v.d / 2 + rd / 2 - 0.15)));
          items.push(put(R, F.karpet(rw, rd), { c: rc, rot: sofa.c.rot }, { nama: 'Karpet' }));
        } else rep.skipped.push({ nama: 'Meja kopi', alasan: 'jarak sofa ke TV terlalu sempit' });
        // lampu berdiri di samping sofa
        const lamp = best(wallCandidates(R, { w: 0.4, d: 0.4, h: 1.6, slim: true }), c => ({ s: -dist2(c.c, sofa.c.c) + (dist2(c.c, sofa.c.c) < sofa.v.w / 2 + 0.6 ? 2 : 0), why: 'di samping sofa untuk cahaya redup saat menonton' }));
        if (lamp) { commit(R, lamp.c); items.push(put(R, F.lampuBerdiri(), lamp.c, { nama: 'Lampu berdiri' })); rep.placed.push({ nama: 'Lampu berdiri', alasan: lamp.why }); }
        else rep.skipped.push({ nama: 'Lampu berdiri', alasan: 'tidak ada tempat kosong di samping sofa' });
        return items;
      },
    },

    gaming: {
      nama: 'Gaming Room',
      run(R, rep) {
        const items = [];
        let desk = null;
        for (const v of [{ w: 1.4, d: 0.7 }, { w: 1.2, d: 0.6 }, { w: 1.0, d: 0.55 }]) {
          desk = best(wallCandidates(R, { ...v, h: 0.75, front: 0.9 }), c => {
            let s = R.sides[c.side].len * 0.3; const why = [];
            if (winOn(R, c.side)) s -= 3; else why.push('dinding tanpa jendela');
            if (winOn(R, SIDES[c.side].opp)) s -= 1.5; else why.push('tidak ada cahaya dari belakang yang memantul di monitor');
            if (R.doors.some(d => d.side === SIDES[c.side].opp)) s -= 0.8;
            return { s, why: why.join(', ') || 'dinding paling lapang' };
          });
          if (desk) { desk.v = v; break; }
        }
        if (!desk) { rep.skipped.push({ nama: 'Meja gaming', alasan: 'tidak ada dinding kosong yang cukup' }); return items; }
        commit(R, desk.c);
        const g = put(R, F.meja(desk.v.w, desk.v.d, 0.75, 'black', 'black'), desk.c, { nama: 'Meja gaming' });
        const two = desk.v.w >= 1.2;
        if (two) { attach(g, F.monitor(27), -0.32, 0.75, -desk.v.d / 2 + 0.2, 0.18); attach(g, F.monitor(24), 0.36, 0.75, -desk.v.d / 2 + 0.2, -0.25); }
        else attach(g, F.monitor(27), 0, 0.75, -desk.v.d / 2 + 0.2);
        attach(g, F.keyboard(), 0, 0.75, 0.1);
        attach(g, F.pc(), desk.v.w / 2 - 0.14, 0.75, -desk.v.d / 2 + 0.25);
        // strip LED di dinding belakang meja
        const led = F.led(desk.v.w); attach(g, led, 0, 0.85, -desk.v.d / 2 - 0.006);
        const led2 = F.led(desk.v.w, 'ledC'); attach(g, led2, 0, 0.72, -desk.v.d / 2 + 0.01);
        g.userData.lights = [{ color: '#ff3fd2', intensity: 2.5, x: -0.4, y: 1.2, z: -desk.v.d / 2 + 0.15, dist: 3 }, { color: '#2fe3ff', intensity: 2.5, x: 0.4, y: 1.2, z: -desk.v.d / 2 + 0.15, dist: 3 }];
        items.push(g);
        rep.placed.push({ nama: `Meja gaming ${Math.round(desk.v.w * 100)} cm + ${two ? '2 monitor' : 'monitor'} + PC + LED`, alasan: desk.why });
        const chair = F.kursiKerja(true); chair.position.set(desk.c.c.x + desk.c.n[0] * (desk.v.d / 2 + 0.34), R.y0, desk.c.c.z + desk.c.n[1] * (desk.v.d / 2 + 0.34));
        chair.rotation.y = desk.c.rot + Math.PI; chair.userData.nama = 'Kursi gaming'; items.push(chair);
        rep.placed.push({ nama: 'Kursi gaming', alasan: 'di depan meja, ruang gerak 90 cm' });
        const shelf = best(wallCandidates(R, { w: 0.8, d: 0.35, h: 1.6, tall: true, front: 0.5 }), c => ({ s: dist2(c.c, desk.c.c), why: c.side === SIDES[desk.c.side].opp ? 'di belakang kursi, jadi latar saat streaming' : 'di dinding kosong lain' }));
        if (shelf) { commit(R, shelf.c); items.push(put(R, F.rakBuku(0.8, 1.6, 0.35, 'black', 9), shelf.c, { nama: 'Rak koleksi' })); rep.placed.push({ nama: 'Rak koleksi/konsol', alasan: shelf.why }); }
        else rep.skipped.push({ nama: 'Rak koleksi', alasan: 'tidak ada dinding kosong tersisa' });
        const bag = best(wallCandidates(R, { w: 0.8, d: 0.8, h: 0.5 }), c => {
          const S = R.sides[c.side], corner = Math.min(c.t, S.len - c.t) < 0.5;
          return { s: (corner ? 2 : 0) + dist2(c.c, desk.c.c) * 0.3, why: 'di sudut untuk santai main konsol' };
        });
        if (bag) { commit(R, bag.c); items.push(put(R, F.beanbag(), bag.c, { nama: 'Bean bag' })); rep.placed.push({ nama: 'Bean bag', alasan: bag.why }); }
        else rep.skipped.push({ nama: 'Bean bag', alasan: 'ruangan sudah penuh, sisa lantai dipakai untuk jalur' });
        return items;
      },
    },

    kamar: {
      nama: 'Kamar Tidur',
      run(R, rep) {
        const items = [], D = 2.08, SIDE = 0.55;
        const VAR = [{ w: 1.6, nama: 'Tempat tidur queen 160×200' }, { w: 1.2, nama: 'Tempat tidur 120×200' }, { w: 0.9, nama: 'Tempat tidur single 90×200' }];
        // jalur 55 cm di sisi kasur (mulai 45 cm dari dinding kepala, area nakas tidak dihitung)
        const sideRect = (c, W, sign) => { const t0 = sign < 0 ? c.t - W / 2 - SIDE : c.t + W / 2; return rectOn(R, c.side, t0, t0 + SIDE, 0.45, D); };
        const findBed = (v, foot) => {
          const W = v.w + 0.06;
          const sc = (c) => {
            const open = [-1, 1].filter(sg => free(R, sideRect(c, W, sg), 1));
            if (!open.length) return null;                        // kasur harus bisa dinaiki dari minimal satu sisi
            if (v.w >= 1.4 && open.length < 2) return null;       // kasur ganda: dua orang naik dari dua sisi
            let s = open.length * 2; const why = [];
            if (open.length === 2) { s += 1 - Math.abs(c.t - R.sides[c.side].len / 2) / R.sides[c.side].len * 2; why.push('akses dari dua sisi'); }
            else why.push('satu sisi menempel dinding agar lantai lebih lega');
            const span = (d) => { const a = c.t - W / 2, b = c.t + W / 2; return d.side === SIDES[c.side].opp && d.b > a && d.a < b; };
            if (R.doors.some(span)) s -= 1.5; else why.push('kaki kasur tidak lurus ke arah pintu');
            if (R.doors.some(d => d.side === c.side)) s -= 0.5; else why.push('pintu terlihat dari kasur');
            if (adj(c.side).some(a => winOn(R, a))) { s += 0.8; why.push('cahaya jendela dari samping, tidak silau di wajah'); }
            const dd = R.doors.reduce((mn, d) => Math.min(mn, dist2(c.c, d.p)), Infinity);
            if (isFinite(dd)) s += Math.min(dd, 3) * 0.3;
            return { s, why: why.join(', '), open };
          };
          // semua posisi yang sah, urut dari skor terbaik (bukan hanya satu) agar bisa dicek bersama lemari
          return wallCandidates(R, { w: W, d: D, h: 1.08, front: foot }).map(c => { const r = sc(c); return r && { ...r, c }; }).filter(Boolean).sort((a, b) => b.s - a.s);
        };
        const findWardrobe = () => {
          for (const w of [1.6, 1.2, 1.0, 0.8]) {
            const wd = best(wallCandidates(R, { w, d: 0.6, h: 2.1, tall: true, front: 0.55 }), c => {
              const S = R.sides[c.side], corner = Math.min(c.t, S.len - c.t) - w / 2 < 0.08;
              const dd = R.doors.reduce((mn, d) => Math.min(mn, dist2(c.c, d.p)), Infinity);
              const why = [];
              let s = 0;
              if (corner) { s += 1.2; why.push('di sudut agar tengah kamar lapang'); }
              if (isFinite(dd) && dd < 2.2) { s += 1; why.push('dekat pintu, mudah dijangkau'); }
              return { s: s - (isFinite(dd) ? dd * 0.2 : 0), why: why.join(', ') || 'di dinding kosong yang tersisa' };
            });
            if (wd) { wd.w = w; return wd; }
          }
          return null;
        };
        const commitBed = (b) => { commit(R, b.c); for (const sg of b.open) mark(R, sideRect(b.c, b.v.w + 0.06, sg), 1); };

        // 1. kasur: coba ukuran terbesar yang masih menyisakan tempat untuk lemari
        const snap = R.grid.slice();
        let chosen = null, first = null;
        search: for (const foot of [0.6, 0.45]) for (const v of VAR) {
          const list = findBed(v, foot);
          for (const b of list.slice(0, 80)) {
            Object.assign(b, { v, foot });
            if (!first) first = b;
            commitBed(b);
            const ok = findWardrobe(); R.grid.set(snap);
            if (ok) { chosen = b; break search; }
          }
        }
        const bed = chosen || first;
        if (!bed) { rep.skipped.push({ nama: 'Tempat tidur', alasan: 'tidak ada dinding polos ≥1 m dengan ruang 2,7 m di depannya' }); return items; }
        commitBed(bed);
        items.push(put(R, F.kasur(bed.v.w), bed.c, { nama: bed.v.nama }));
        let why = bed.why + (bed.foot < 0.6 ? '; jalur di kaki kasur hanya 45 cm' : ', jalur 60 cm di kaki kasur');
        if (first && chosen && first.v.w > chosen.v.w) why += `; dipilih ${Math.round(chosen.v.w * 100)} cm (bukan ${Math.round(first.v.w * 100)} cm) supaya lemari tetap muat`;
        rep.placed.push({ nama: bed.v.nama, alasan: why });

        // 2. lemari pakaian (sebelum nakas: lemari lebih penting)
        const wd = findWardrobe();
        if (wd) {
          commit(R, wd.c);
          items.push(put(R, F.lemari(wd.w), wd.c, { nama: 'Lemari pakaian' }));
          rep.placed.push({ nama: `Lemari pakaian ${Math.round(wd.w * 100)} cm (${Math.min(4, Math.max(2, Math.round(wd.w / 0.5)))} pintu, 1 bercermin)`, alasan: wd.why + ', ruang buka pintu 55 cm' });
        } else rep.skipped.push({ nama: 'Lemari pakaian', alasan: 'tidak ada dinding polos ≥80 cm dengan ruang buka pintu 55 cm' });

        // 3. karpet di bawah 2/3 bagian bawah kasur, dipotong agar tidak menembus dinding
        {
          const S = R.sides[bed.c.side];
          const t0 = Math.max(0.05, bed.c.t - bed.v.w / 2 - 0.5), t1 = Math.min(S.len - 0.05, bed.c.t + bed.v.w / 2 + 0.5);
          const d0 = D * 0.4, d1 = Math.min(S.depthMax - 0.05, D + 0.5);
          if (t1 - t0 > 0.8 && d1 - d0 > 0.6) {
            const r = rectOn(R, bed.c.side, t0, t1, d0, d1);
            items.push(put(R, F.karpet(t1 - t0, d1 - d0, 'rugK', 'rugK2'), { c: center(r), rot: bed.c.rot }, { nama: 'Karpet' }));
          }
        }
        // 4. nakas + lampu tidur di kiri-kanan kepala kasur
        let nk = 0;
        for (const sg of [-1, 1]) {
          const tc = bed.c.t + sg * ((bed.v.w + 0.06) / 2 + 0.29); // celah 6 cm (> 1 sel grid)
          if (!wallOk(R, bed.c.side, tc - 0.225, tc + 0.225, ['solid', 'window'])) continue;
          const foot = rectOn(R, bed.c.side, tc - 0.225, tc + 0.225, 0, 0.4);
          if (!free(R, foot)) continue;
          const c = { foot, c: center(foot), rot: bed.c.rot };
          commit(R, c);
          const g = put(R, F.nakas(), c, { nama: 'Nakas' });
          attach(g, F.lampuTidur(), 0.05, 0.52, -0.03);
          items.push(g); nk++;
        }
        if (nk) rep.placed.push({ nama: `${nk === 2 ? '2 nakas' : 'Nakas'} + lampu tidur`, alasan: nk === 2 ? 'di kiri-kanan kepala kasur, lampu baca untuk masing-masing sisi' : 'di sisi kepala kasur yang masih kosong (sisi satunya mepet pintu, dinding, atau lemari)' });
        else rep.skipped.push({ nama: 'Nakas', alasan: 'sisi kepala kasur terhalang dinding/pintu' });

        // 5. meja rias + bangku: cermin butuh dinding polos, cahaya idealnya dari samping
        let vanity = null;
        for (const w of [0.9, 0.7]) {
          vanity = best(wallCandidates(R, { w, d: 0.42, h: 1.8, tall: true, front: 0.6 }), c => {
            const wdist = nearestWin(R, c.c);
            const side = adj(c.side).some(a => winOn(R, a));
            return { s: (isFinite(wdist) ? 3 - wdist : 0) + (side ? 1.5 : 0) - (dist2(c.c, bed.c.c) < 1 ? 1 : 0), why: side ? 'cahaya alami dari samping, wajah tidak gelap di cermin' : 'di dinding polos yang tersisa' };
          });
          if (vanity) { vanity.w = w; break; }
        }
        if (vanity) {
          commit(R, vanity.c);
          items.push(put(R, F.mejaRias(vanity.w), vanity.c, { nama: 'Meja rias' }));
          const st = F.bangku(), [nx, nz] = vanity.c.n;
          st.position.set(vanity.c.c.x + nx * 0.42, R.y0, vanity.c.c.z + nz * 0.42); st.userData.nama = 'Bangku rias'; items.push(st);
          rep.placed.push({ nama: `Meja rias ${Math.round(vanity.w * 100)} cm + cermin + bangku`, alasan: vanity.why });
        } else rep.skipped.push({ nama: 'Meja rias', alasan: 'dinding polos sudah terpakai kasur & lemari' });

        // 6. tanaman di sudut dekat jendela, kalau masih ada tempat
        const plant = best(wallCandidates(R, { w: 0.4, d: 0.4, h: 1.0, slim: true }), c => {
          const S = R.sides[c.side], corner = Math.min(c.t, S.len - c.t) < 0.35, wdist = nearestWin(R, c.c);
          if (!corner) return null;
          return { s: isFinite(wdist) ? 3 - wdist : 0, why: 'di sudut dekat jendela' };
        });
        if (plant) { commit(R, plant.c); items.push(put(R, F.tanaman(0.9), plant.c, { nama: 'Tanaman' })); rep.placed.push({ nama: 'Tanaman hias', alasan: plant.why }); }
        return items;
      },
    },
  };

  // ------------------------------------------------------------ API
  function clear(kode) {
    const old = placedByRoom[kode]; if (!old) return;
    scene.remove(old.group);
    old.meshes.forEach(m => { const i = colliders.indexOf(m); if (i >= 0) colliders.splice(i, 1); });
    old.group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
    delete placedByRoom[kode];
  }

  function apply(kode, paketId) {
    clear(kode);
    const R = analyze(kode);
    const P = PAKET[paketId];
    const rep = { ruang: kode, paket: P?.nama, placed: [], skipped: [], ukuran: R ? `${R.W.toFixed(2)} × ${R.D.toFixed(2)} m` : '' };
    if (!R || !P) { rep.skipped.push({ nama: 'Paket', alasan: 'ruangan ini tidak punya lantai yang bisa diisi' }); return rep; }
    const items = P.run(R, rep);
    const group = new THREE.Group(); group.name = `PAKET_${paketId}_${kode}`;
    const meshes = [];
    items.forEach((it, i) => {
      group.add(it);
      const lights = [...(it.userData.lights || [])];
      it.traverse(o => {
        if (o.isMesh) { onMaterial?.(o.material); if (!it.userData.noCollide && !o.parent.userData.noCollide) meshes.push(o); }
        if (o.userData.light) lights.push({ ...o.userData.light, obj: o });
      });
      for (const L of lights) {
        const pl = new THREE.PointLight(L.color, L.intensity, L.dist, 2);
        pl.position.set(L.x || 0, L.y, L.z || 0);
        (L.obj || it).add(pl);
      }
      // animasi muncul satu per satu
      const y = it.position.y; it.position.y = y + 0.6; it.scale.setScalar(0.9);
      tweens.push({ obj: it, y, t: -i * 0.12 });
    });
    scene.add(group);
    meshes.forEach(m => colliders.push(m));
    placedByRoom[kode] = { group, meshes, paketId };
    rep.R = R;
    return rep;
  }

  function update(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i]; tw.t += dt;
      const k = Math.min(Math.max(tw.t / 0.45, 0), 1), e = 1 - Math.pow(1 - k, 3);
      tw.obj.position.y = tw.y + 0.6 * (1 - e);
      tw.obj.scale.setScalar(0.9 + 0.1 * e);
      if (k >= 1) tweens.splice(i, 1);
    }
  }

  return { setAsset: (k, obj) => { assets[k] = obj; }, apply, clear, update, analyze, list: () => Object.entries(PAKET).map(([id, p]) => ({ id, nama: p.nama })), active: (k) => placedByRoom[k]?.paketId };
}
