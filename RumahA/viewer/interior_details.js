// =====================================================================
// interior_details.js — Upgrade geometri & detail arsitektur interior Rumah A
//   Mengganti/memperdetail fixture kotak bawaan (dapur, kamar mandi, AC,
//   daun pintu) + menambahkan staging mikro (runner meja makan, mangkuk,
//   talenan, range hood, cermin LED kamar mandi, lukisan dinding & jam)
//   agar interior terasa nyata saat dijelajahi di mode First-Person.
// =====================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Gabungkan semua mesh anak di dalam satu Group berdasarkan material -> memangkas draw call hingga >80%
function mergeGroupByMaterial(group) {
  group.updateMatrixWorld(true);
  const invGroup = group.matrixWorld.clone().invert();
  const buckets = new Map();
  const toRemove = [];
  group.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.material) return;
    const mat = o.material;
    const rel = new THREE.Matrix4().multiplyMatrices(invGroup, o.matrixWorld);
    const raw = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    // samakan daftar atribut (position, normal, uv) agar mergeGeometries selalu sukses
    for (const k of Object.keys(raw.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') raw.deleteAttribute(k);
    }
    if (!raw.attributes.normal) raw.computeVertexNormals();
    if (!raw.attributes.uv) {
      const cnt = raw.attributes.position.count;
      raw.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    raw.applyMatrix4(rel);
    if (!buckets.has(mat)) buckets.set(mat, { geos: [], receive: o.receiveShadow });
    buckets.get(mat).geos.push(raw);
    toRemove.push(o);
  });
  for (const o of toRemove) {
    if (o.parent) o.parent.remove(o);
    o.geometry.dispose();
  }
  // bersihkan sub-group kosong
  for (const ch of [...group.children]) {
    if (ch.isGroup && ch.children.length === 0) group.remove(ch);
  }
  for (const [mat, { geos, receive }] of buckets.entries()) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = false;
    m.receiveShadow = receive;
    group.add(m);
    if (geos.length > 1) geos.forEach(g => g.dispose());
  }
}

function makeRoundedBox(w, h, d, r = 0.015) {
  const rad = Math.min(r, w * 0.42, h * 0.42, d * 0.42);
  const geo = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const pos = geo.attributes.position;
  const hw = w / 2 - rad, hh = h / 2 - rad, hd = d / 2 - rad;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    c.set(
      THREE.MathUtils.clamp(v.x, -hw, hw),
      THREE.MathUtils.clamp(v.y, -hh, hh),
      THREE.MathUtils.clamp(v.z, -hd, hd)
    );
    const diff = v.clone().sub(c);
    if (diff.lengthSq() > 1e-8) {
      diff.normalize().multiplyScalar(rad);
      v.copy(c).add(diff);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Lukisan dinding minimalis (kanvas prosedural resolusi tinggi)
function makeArtTexture(variant) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const g = c.getContext('2d');
  // latar kertas katun hangat
  g.fillStyle = '#f3efe6';
  g.fillRect(0, 0, 512, 640);
  // border passe-partout (mat board)
  g.fillStyle = '#faf8f2';
  g.fillRect(0, 0, 512, 640);
  g.fillStyle = '#eee8dc';
  g.fillRect(46, 54, 420, 532);

  if (variant === 0) {
    // Komposisi organik abstrak mid-century (terakota, sage, arang)
    g.fillStyle = '#c87f5a';
    g.beginPath(); g.arc(210, 270, 118, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7e8f7b';
    g.beginPath();
    g.moveTo(140, 540); g.quadraticCurveTo(220, 320, 390, 360);
    g.lineTo(430, 540); g.closePath(); g.fill();
    g.strokeStyle = '#262523'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(130, 440); g.bezierCurveTo(180, 240, 340, 220, 355, 420);
    g.stroke();
  } else if (variant === 1) {
    // Lengkungan arsitektur hangat (arch + matahari)
    g.fillStyle = '#d9ccb8';
    g.beginPath();
    g.moveTo(136, 540); g.lineTo(136, 285);
    g.arc(256, 285, 120, Math.PI, 0);
    g.lineTo(376, 540); g.closePath(); g.fill();
    g.fillStyle = '#b45f3e';
    g.beginPath(); g.arc(256, 250, 52, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2d3133';
    g.fillRect(136, 470, 240, 70);
  } else {
    // Ilustrasi botani daun tropis minimalis
    g.fillStyle = '#e2dfd4';
    g.fillRect(68, 76, 376, 488);
    g.strokeStyle = '#334234'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(256, 530); g.quadraticCurveTo(250, 340, 265, 130); g.stroke();
    g.fillStyle = '#4d654e';
    const leaves = [
      [256, 440, -0.7, 72, 28], [254, 380, 0.75, 76, 30],
      [255, 320, -0.65, 78, 30], [257, 260, 0.65, 70, 26],
      [260, 200, -0.55, 56, 22], [264, 155, 0.4, 42, 18],
    ];
    for (const [x, y, a, rx, ry] of leaves) {
      g.save(); g.translate(x, y); g.rotate(a);
      g.beginPath(); g.ellipse(rx * 0.75 * Math.sign(a), 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Kanvas jam dinding minimalis
function makeClockTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f2ea';
  g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#302c28';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const inner = i % 3 === 0 ? 94 : 104;
    g.lineWidth = i % 3 === 0 ? 5 : 2.5;
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
    g.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114);
    g.stroke();
  }
  // jarum jam (10:10 klasik arsitektur)
  g.lineCap = 'round';
  g.strokeStyle = '#1f1d1b'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(128, 128); g.lineTo(84, 96); g.stroke();
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(128, 128); g.lineTo(186, 86); g.stroke();
  g.fillStyle = '#b6894a';
  g.beginPath(); g.arc(128, 128, 7, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildInteriorDetails({ scene, model, registerMat }) {
  const root = new THREE.Group();
  root.name = 'INTERIOR_DETAILS';
  scene.add(root);

  const trackedMats = [];
  const M = (opts) => {
    const clean = { ...opts };
    delete clean.clearcoat;
    delete clean.clearcoatRoughness;
    const m = new THREE.MeshStandardMaterial(clean);
    trackedMats.push(m);
    if (registerMat) registerMat(m);
    return m;
  };

  // Kumpulan material arsitektur mikro
  const matChrome = M({ color: '#e2e5e8', metalness: 0.96, roughness: 0.14 });
  const matBrushed = M({ color: '#cfd3d7', metalness: 0.9, roughness: 0.28 });
  const matDarkMetal = M({ color: '#202124', metalness: 0.72, roughness: 0.42 });
  const matBrass = M({ color: '#c49d5e', metalness: 0.88, roughness: 0.24 });
  const matCeramicW = M({ color: '#f7f6f2', roughness: 0.1, metalness: 0, clearcoat: 0.85, clearcoatRoughness: 0.06 });
  const matCeramicMatte = M({ color: '#dfd9ce', roughness: 0.72, metalness: 0 });
  const matTerracotta = M({ color: '#b46a47', roughness: 0.78, metalness: 0 });
  const matSageCeramic = M({ color: '#7d8d7a', roughness: 0.42, metalness: 0, clearcoat: 0.3 });
  const matWoodOak = M({ color: '#c89e6c', roughness: 0.52, metalness: 0 });
  const matWoodDark = M({ color: '#563925', roughness: 0.48, metalness: 0 });
  const matAcWhite = M({ color: '#f4f4f1', roughness: 0.26, metalness: 0.02, clearcoat: 0.35, clearcoatRoughness: 0.2 });
  const matAcVent = M({ color: '#1b1d20', roughness: 0.75, metalness: 0.1 });
  const matLinen = M({ color: '#e6dfd1', roughness: 0.96, metalness: 0 });
  const matLeaf = M({ color: '#3f6b3a', roughness: 0.65, metalness: 0, side: THREE.DoubleSide });
  const matFruit1 = M({ color: '#c84b31', roughness: 0.35, clearcoat: 0.4 });
  const matFruit2 = M({ color: '#7b9944', roughness: 0.42, clearcoat: 0.3 });
  const matFruit3 = M({ color: '#e0a938', roughness: 0.45, clearcoat: 0.25 });
  const matLedWhite = M({ color: '#fff7e8', emissive: '#ffecd0', emissiveIntensity: 2.2, roughness: 0.3 });
  const matLedGreen = M({ color: '#42f59b', emissive: '#38f090', emissiveIntensity: 1.8, roughness: 0.2 });
  const matMirror = M({ color: '#eef3f6', metalness: 0.98, roughness: 0.04, envMapIntensity: 1.4 });
  const matGlassArt = M({ color: '#ffffff', roughness: 0.06, metalness: 0.05, clearcoat: 1, transparent: true, opacity: 0.14, depthWrite: false });
  const matDoorMolding = M({ color: '#4c301d', roughness: 0.5, metalness: 0 });

  // Ambil tekstur kayu oak dari model bila ada
  model.traverse(o => {
    if (o.isMesh && o.material?.name === 'MAT_Kayu_Louver' && o.material.map) {
      matWoodOak.map = o.material.map;
      matWoodOak.normalMap = o.material.normalMap;
      matWoodOak.color.set('#f5eee4');
      matWoodOak.needsUpdate = true;
    }
    if (o.isMesh && o.material?.name === 'MAT_Kayu_Pintu' && o.material.map) {
      matDoorMolding.map = o.material.map;
      matDoorMolding.normalMap = o.material.normalMap;
      matDoorMolding.color.set('#d2c0b2');
      matDoorMolding.needsUpdate = true;
    }
  });

  const addM = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ================================================================ 1. DETAIL PINTU (panel + gagang melengkung)
  model.traverse(o => {
    if (!o.isMesh || !o.name.startsWith('PINTU_') || o.name.endsWith('_Gagang')) return;
    // sembunyikan gagang kotak lama
    o.children.forEach(ch => { if (ch.name.endsWith('_Gagang')) ch.visible = false; });
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    const w = bb.max.x - bb.min.x;
    const h = bb.max.y - bb.min.y;
    const d = bb.max.z - bb.min.z;
    const cx = (bb.min.x + bb.max.x) / 2;
    const cz = (bb.min.z + bb.max.z) / 2;

    // 2 panel profil timbul halus di kedua sisi daun pintu (atas & bawah)
    const doorDet = new THREE.Group();
    doorDet.name = o.name + '_Detail';
    o.add(doorDet);
    const pw = w - 0.24;
    for (const sz of [-1, 1]) {
      const fz = cz + sz * (d / 2 + 0.004);
      // panel atas & panel bawah dengan bingkai molding tipis
      for (const [py0, ph] of [[bb.min.y + 0.2, 0.72], [bb.min.y + 1.06, 0.84]]) {
        const py = py0 + ph / 2;
        addM(doorDet, new THREE.BoxGeometry(pw, 0.022, 0.008), matDoorMolding, cx, py + ph / 2, fz);
        addM(doorDet, new THREE.BoxGeometry(pw, 0.022, 0.008), matDoorMolding, cx, py - ph / 2, fz);
        addM(doorDet, new THREE.BoxGeometry(0.022, ph, 0.008), matDoorMolding, cx - pw / 2, py, fz);
        addM(doorDet, new THREE.BoxGeometry(0.022, ph, 0.008), matDoorMolding, cx + pw / 2, py, fz);
      }
      // gagang lever stainless modern + rosette bundar + lubang kunci
      const hx = bb.max.x - 0.085;
      const hy = bb.min.y + 1.0;
      const ros = addM(doorDet, new THREE.CylinderGeometry(0.026, 0.026, 0.008, 12), matChrome, hx, hy, cz + sz * (d / 2 + 0.004));
      ros.rotation.x = Math.PI / 2;
      const neck = addM(doorDet, new THREE.CylinderGeometry(0.009, 0.009, 0.046, 10), matChrome, hx, hy, cz + sz * (d / 2 + 0.026));
      neck.rotation.x = Math.PI / 2;
      const lever = addM(doorDet, makeRoundedBox(0.115, 0.016, 0.014, 0.005), matChrome, hx - 0.048, hy, cz + sz * (d / 2 + 0.048));
      lever.castShadow = false;
      const keyRos = addM(doorDet, new THREE.CylinderGeometry(0.018, 0.018, 0.007, 12), matChrome, hx, hy - 0.085, cz + sz * (d / 2 + 0.003));
      keyRos.rotation.x = Math.PI / 2;
    }
    mergeGroupByMaterial(doorDet);
  });

  // ================================================================ 2. UPGRADE DAPUR (Sink, Faucet, Stove Grates, Range Hood, Props)
  const kTop = model.getObjectByName('FIX_KitchenSet_Top');
  const kSink = model.getObjectByName('FIX_KitchenSet_Sink');
  const kStove = model.getObjectByName('FIX_KitchenSet_Kompor');
  if (kTop) {
    const tb = new THREE.Box3().setFromObject(kTop);
    const topY = tb.max.y;
    const wallX = tb.max.x;

    // Sembunyikan kran/bak kotak lama agar diganti versi cekung + kran gooseneck melengkung
    if (kSink) kSink.visible = false;

    // Pasang ulang gagang pintu kabinet dapur (4 bawah + 4 atas) dengan profil silinder modern
    const ky0 = 10.75, ky1 = 12.9, dw = (ky1 - ky0) / 4;
    for (let i = 0; i < 4; i++) {
      const ya = ky0 + i * dw + 0.002, yb = ky0 + (i + 1) * dw - 0.002;
      const hzLow = -(i % 2 === 0 ? yb - 0.055 : ya + 0.055);
      const hzHi = -(i % 2 === 0 ? yb - 0.05 : ya + 0.05);
      // gagang bawah (matte dark metal modern)
      addM(root, makeRoundedBox(0.012, 0.18, 0.012, 0.004, 2), matDarkMetal, wallX - 0.628, topY - 0.20, hzLow);
      addM(root, new THREE.BoxGeometry(0.026, 0.012, 0.010), matDarkMetal, wallX - 0.614, topY - 0.13, hzLow);
      addM(root, new THREE.BoxGeometry(0.026, 0.012, 0.010), matDarkMetal, wallX - 0.614, topY - 0.27, hzLow);
      // gagang atas
      addM(root, makeRoundedBox(0.011, 0.15, 0.011, 0.004, 2), matDarkMetal, wallX - 0.392, topY + 0.74, hzHi);
      addM(root, new THREE.BoxGeometry(0.022, 0.010, 0.009), matDarkMetal, wallX - 0.380, topY + 0.80, hzHi);
      addM(root, new THREE.BoxGeometry(0.022, 0.010, 0.009), matDarkMetal, wallX - 0.380, topY + 0.68, hzHi);
    }

    // Bak cuci stainless recessed illusion + rim tebal + lubang drainase
    const sx = wallX - 0.30, sz = -12.35; // pusat bak cuci
    addM(root, makeRoundedBox(0.42, 0.012, 0.56, 0.004, 2), matBrushed, sx, topY + 0.004, sz);
    addM(root, new THREE.BoxGeometry(0.36, 0.006, 0.50), matDarkMetal, sx, topY + 0.009, sz); // cekungan gelap
    const drain = addM(root, new THREE.CylinderGeometry(0.032, 0.032, 0.004, 20), matChrome, sx + 0.02, topY + 0.013, sz);
    drain.castShadow = false;

    // Kran gooseneck (pipa melengkung smooth)
    const fx = wallX - 0.085, fz = sz;
    addM(root, new THREE.CylinderGeometry(0.022, 0.026, 0.045, 18), matChrome, fx, topY + 0.022, fz);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx, topY + 0.04, fz),
      new THREE.Vector3(fx, topY + 0.27, fz),
      new THREE.Vector3(fx - 0.06, topY + 0.35, fz),
      new THREE.Vector3(fx - 0.16, topY + 0.33, fz),
      new THREE.Vector3(fx - 0.20, topY + 0.25, fz),
    ]);
    const spout = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.011, 12, false), matChrome);
    spout.castShadow = true; root.add(spout);
    // tuas kran samping
    addM(root, new THREE.CylinderGeometry(0.006, 0.006, 0.065, 10), matChrome, fx, topY + 0.07, fz - 0.035, Math.PI / 2.4, 0, 0);
    // botol sabun cuci piring estetik di samping kran
    addM(root, new THREE.CylinderGeometry(0.032, 0.034, 0.125, 18), matSageCeramic, fx - 0.02, topY + 0.062, fz + 0.17);
    addM(root, new THREE.CylinderGeometry(0.01, 0.012, 0.035, 12), matDarkMetal, fx - 0.02, topY + 0.135, fz + 0.17);

    // Kompor tanam: tambahkan tatakan besi (cast-iron grates), tungku kuningan & knop putar
    if (kStove) {
      const sb = new THREE.Box3().setFromObject(kStove);
      const stY = sb.max.y;
      const burners = [[wallX - 0.38, -11.15, 0.095], [wallX - 0.22, -11.45, 0.08]];
      for (const [bx_, bz_, rad] of burners) {
        // ring tatakan luar
        const ring = addM(root, new THREE.TorusGeometry(rad, 0.006, 8, 24), matDarkMetal, bx_, stY + 0.018, bz_, Math.PI / 2, 0, 0);
        ring.castShadow = true;
        // 4 jari penyangga panci
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + Math.PI / 4;
          addM(root, new THREE.BoxGeometry(rad * 1.45, 0.012, 0.008), matDarkMetal, bx_, stY + 0.016, bz_, 0, a, 0);
        }
        // kepala tungku kuningan
        addM(root, new THREE.CylinderGeometry(rad * 0.42, rad * 0.46, 0.014, 18), matBrass, bx_, stY + 0.008, bz_);
      }
      // 2 knop pengatur api di depan kompor
      for (const kz of [-11.18, -11.42]) {
        addM(root, new THREE.CylinderGeometry(0.016, 0.018, 0.014, 16), matDarkMetal, wallX - 0.47, stY + 0.008, kz);
      }
      // Slim Cooker Hood (penghisap asap) di bawah kabinet atas tepat di atas kompor
      addM(root, makeRoundedBox(0.46, 0.075, 0.72, 0.008, 2), matBrushed, wallX - 0.24, topY + 0.61, -11.30);
      addM(root, new THREE.BoxGeometry(0.32, 0.008, 0.56), matDarkMetal, wallX - 0.25, topY + 0.57, -11.30);
    }

    // Batang lampu LED bawah kabinet atas
    addM(root, new THREE.BoxGeometry(0.025, 0.012, 1.95), matLedWhite, wallX - 0.12, topY + 0.635, -11.82);

    // Properti mikro dapur (talenan kayu, wadah peralatan masak, toples kopi, cangkir)
    addM(root, makeRoundedBox(0.018, 0.28, 0.20, 0.005, 2), matWoodOak, wallX - 0.045, topY + 0.14, -11.88, 0, 0, -0.14);
    addM(root, new THREE.CylinderGeometry(0.052, 0.055, 0.14, 18), matCeramicMatte, wallX - 0.12, topY + 0.07, -10.85);
    addM(root, new THREE.CylinderGeometry(0.046, 0.048, 0.105, 18), matTerracotta, wallX - 0.14, topY + 0.052, -10.97);
    addM(root, new THREE.CylinderGeometry(0.04, 0.036, 0.095, 16), matCeramicW, wallX - 0.24, topY + 0.048, -11.85);
    // sendok kayu di dalam wadah
    addM(root, new THREE.CylinderGeometry(0.006, 0.005, 0.24, 8), matWoodOak, wallX - 0.12, topY + 0.15, -10.84, 0.18, 0, -0.15);
    addM(root, new THREE.CylinderGeometry(0.006, 0.005, 0.22, 8), matWoodDark, wallX - 0.11, topY + 0.14, -10.87, -0.15, 0, 0.12);
  }

  // ================================================================ 3. STAGING MEJA MAKAN (Table Runner & Mangkuk Buah)
  const meja = model.getObjectByName('FURN_MejaMakan');
  if (meja) {
    const mb = new THREE.Box3().setFromObject(meja);
    const mc = mb.getCenter(new THREE.Vector3());
    const my = mb.max.y;
    // taplak runner kain linen memanjang di tengah meja
    const runner = addM(root, new THREE.BoxGeometry(1.16, 0.005, 0.28), matLinen, mc.x, my + 0.003, mc.z);
    runner.castShadow = false;
    // mangkuk keramik patung (LatheGeometry halus)
    const bowlPts = [
      new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.075, 0.0),
      new THREE.Vector2(0.115, 0.03), new THREE.Vector2(0.135, 0.075),
      new THREE.Vector2(0.128, 0.078), new THREE.Vector2(0.102, 0.035),
      new THREE.Vector2(0.055, 0.012), new THREE.Vector2(0.0, 0.012),
    ];
    addM(root, new THREE.LatheGeometry(bowlPts, 28), matCeramicMatte, mc.x, my + 0.005, mc.z);
    // buah-buahan kecil alami di dalam mangkuk
    addM(root, new THREE.SphereGeometry(0.038, 16, 12), matFruit1, mc.x - 0.038, my + 0.055, mc.z + 0.02);
    addM(root, new THREE.SphereGeometry(0.035, 16, 12), matFruit2, mc.x + 0.036, my + 0.052, mc.z - 0.025);
    addM(root, new THREE.SphereGeometry(0.036, 16, 12), matFruit3, mc.x + 0.01, my + 0.058, mc.z + 0.04);
    addM(root, new THREE.SphereGeometry(0.034, 16, 12), matFruit1, mc.x - 0.012, my + 0.088, mc.z - 0.005);
    // 2 gelas/cangkir keramik di meja
    addM(root, new THREE.CylinderGeometry(0.036, 0.032, 0.085, 18), matCeramicW, mc.x - 0.36, my + 0.044, mc.z + 0.22);
    addM(root, new THREE.CylinderGeometry(0.036, 0.032, 0.085, 18), matSageCeramic, mc.x + 0.35, my + 0.044, mc.z - 0.21);
  }

  // ================================================================ 4. UPGRADE AC SPLIT (Bodi melengkung + louver + LED)
  model.traverse(o => {
    if (!o.isMesh || !o.name.startsWith('FIX_AC_')) return;
    const b = new THREE.Box3().setFromObject(o);
    const sz = b.getSize(new THREE.Vector3());
    const c = b.getCenter(new THREE.Vector3());
    o.visible = false; // ganti kotak putih lama dengan unit AC detail

    const g = new THREE.Group();
    g.position.copy(c);
    // tentukan orientasi (panjang = 0.80m sepanjang X atau Z)
    const alongX = sz.x > sz.z;
    const W = Math.max(sz.x, sz.z);
    const H = sz.y;
    const D = Math.min(sz.x, sz.z);
    // tentukan arah hadap ke dalam ruang
    if (alongX) {
      // menghadap +Z bila dekat dinding depan (z > -6), -Z bila dinding belakang (z < -12)
      g.rotation.y = c.z > -8 ? 0 : Math.PI;
    } else {
      // menghadap +X bila dekat dinding kiri (x < 2), -X bila dinding kanan (x > 5)
      g.rotation.y = c.x < 3.5 ? Math.PI / 2 : -Math.PI / 2;
    }
    // bodi utama dengan tepi membulat halus
    addM(g, makeRoundedBox(W, H, D, 0.032, 3), matAcWhite, 0, 0, 0);
    // garis aksen perak horizontal
    addM(g, new THREE.BoxGeometry(W - 0.04, 0.006, 0.006), matChrome, 0, -0.02, D / 2 + 0.001);
    // kisi keluar udara gelap di bawah + bilah louver miring
    addM(g, new THREE.BoxGeometry(W - 0.1, 0.042, 0.02), matAcVent, 0, -H / 2 + 0.038, D / 2 - 0.008);
    addM(g, new THREE.BoxGeometry(W - 0.12, 0.018, 0.03), matAcWhite, 0, -H / 2 + 0.026, D / 2 + 0.008, 0.45, 0, 0);
    // indikator LED suhu tipis
    const led = addM(g, new THREE.BoxGeometry(0.032, 0.012, 0.004), matLedGreen, W / 2 - 0.11, 0.02, D / 2 + 0.001);
    led.castShadow = false;
    root.add(g);
  });

  // ================================================================ 5. UPGRADE KAMAR MANDI (Kloset, Vanity Wastafel, Cermin LED, Shower)
  const kmSan = model.getObjectByName('FIX_KamarMandi_Sanitair');
  const kmFloor = model.getObjectByName('SWAP_Lantai_KamarMandi');
  const kmLogam = model.getObjectByName('FIX_Logam');
  if (kmSan && kmFloor) {
    kmSan.visible = false; // ganti kotak sanitair lama dengan model melengkung
    if (kmLogam) kmLogam.visible = false;
    const fb = new THREE.Box3().setFromObject(kmFloor);
    const fy = fb.max.y;

    // 5a. Kloset duduk modern (ditempel ke dinding belakang z = -14.82, menghadap +Z)
    const toilet = new THREE.Group();
    toilet.position.set(3.40, fy, -14.58);
    // kaki & mangkuk porselen (Lathe)
    const bowlLathe = [
      new THREE.Vector2(0.11, 0.0), new THREE.Vector2(0.125, 0.12),
      new THREE.Vector2(0.175, 0.30), new THREE.Vector2(0.185, 0.39),
      new THREE.Vector2(0.155, 0.40), new THREE.Vector2(0.135, 0.34),
    ];
    const bowl = addM(toilet, new THREE.LatheGeometry(bowlLathe, 24), matCeramicW, 0, 0, 0.06);
    bowl.scale.set(0.95, 1, 1.25);
    // dudukan & tutup kloset tipis membulat
    const lid = addM(toilet, new THREE.CylinderGeometry(0.185, 0.185, 0.026, 24), matCeramicW, 0, 0.405, 0.06);
    lid.scale.set(0.96, 1, 1.22);
    // tangki air melengkung di belakang + tombol dual-flush krom
    addM(toilet, makeRoundedBox(0.36, 0.38, 0.16, 0.025, 2), matCeramicW, 0, 0.57, -0.14);
    addM(toilet, new THREE.CylinderGeometry(0.022, 0.022, 0.008, 16), matChrome, 0, 0.765, -0.14);
    root.add(toilet);

    // 5b. Vanity melayang kayu + countertop marmer + wastafel mangkuk + kran + cermin LED
    const vanX = 4.30, vanZ = -13.72;
    const vanity = new THREE.Group();
    vanity.position.set(vanX, fy, vanZ);
    // kabinet kayu gantung
    addM(vanity, makeRoundedBox(0.42, 0.34, 0.56, 0.012, 2), matWoodOak, 0, 0.62, 0);
    addM(vanity, new THREE.BoxGeometry(0.015, 0.012, 0.18), matChrome, -0.215, 0.68, 0);
    // top marmer
    addM(vanity, makeRoundedBox(0.45, 0.032, 0.60, 0.006, 2), matCeramicW, -0.01, 0.805, 0);
    // baskom wastafel bundar melengkung
    const basinPts = [
      new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.12, 0.0),
      new THREE.Vector2(0.175, 0.045), new THREE.Vector2(0.19, 0.115),
      new THREE.Vector2(0.178, 0.118), new THREE.Vector2(0.155, 0.048),
      new THREE.Vector2(0.06, 0.015), new THREE.Vector2(0.0, 0.015),
    ];
    addM(vanity, new THREE.LatheGeometry(basinPts, 28), matCeramicW, -0.03, 0.82, 0);
    addM(vanity, new THREE.CylinderGeometry(0.02, 0.02, 0.004, 14), matChrome, -0.03, 0.838, 0);
    // kran wastafel tinggi
    addM(vanity, new THREE.CylinderGeometry(0.014, 0.016, 0.21, 14), matChrome, 0.145, 0.92, 0);
    addM(vanity, new THREE.CylinderGeometry(0.008, 0.008, 0.11, 10), matChrome, 0.095, 1.01, 0, 0, 0, Math.PI / 2.2);
    // cermin dinding kamar mandi dengan bingkai tipis + backlight LED hangat
    addM(vanity, makeRoundedBox(0.014, 0.72, 0.52, 0.01, 2), matLedWhite, 0.21, 1.48, 0);
    addM(vanity, makeRoundedBox(0.016, 0.68, 0.48, 0.008, 2), matMirror, 0.196, 1.48, 0);
    root.add(vanity);

    // 5c. Set shower krom di area shower
    addM(root, new THREE.CylinderGeometry(0.01, 0.01, 1.15, 12), matChrome, 4.30, fy + 1.45, -14.79);
    addM(root, new THREE.BoxGeometry(0.16, 0.05, 0.06), matChrome, 4.30, fy + 1.05, -14.78);
    addM(root, new THREE.CylinderGeometry(0.095, 0.085, 0.016, 24), matChrome, 4.30, fy + 2.02, -14.62);
    addM(root, new THREE.CylinderGeometry(0.009, 0.009, 0.20, 10), matChrome, 4.30, fy + 2.03, -14.71, Math.PI / 2, 0, 0);
  }

  // ================================================================ 6. DEKORASI DINDING (Lukisan Berbingkai & Jam Dinding)
  function addFramedArt(variant, x, y, z, ry, w = 0.58, h = 0.72) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const d = 0.026;
    // bingkai kayu oak tipis (4 sisi)
    addM(g, new THREE.BoxGeometry(w, 0.022, d), matWoodDark, 0, h / 2 - 0.011, d / 2);
    addM(g, new THREE.BoxGeometry(w, 0.022, d), matWoodDark, 0, -h / 2 + 0.011, d / 2);
    addM(g, new THREE.BoxGeometry(0.022, h, d), matWoodDark, -w / 2 + 0.011, 0, d / 2);
    addM(g, new THREE.BoxGeometry(0.022, h, d), matWoodDark, w / 2 - 0.011, 0, d / 2);
    // kanvas karya seni
    const artMat = M({ map: makeArtTexture(variant), roughness: 0.75, metalness: 0 });
    const art = addM(g, new THREE.PlaneGeometry(w - 0.04, h - 0.04), artMat, 0, 0, d * 0.55);
    art.castShadow = false;
    // kaca pelindung tipis
    const gl = addM(g, new THREE.PlaneGeometry(w - 0.04, h - 0.04), matGlassArt, 0, 0, d * 0.92);
    gl.castShadow = false; gl.receiveShadow = false;
    root.add(g);
  }

  // Diptych lukisan modern di dinding kanan Ruang Tamu (x = 6.85, menghadap -X, jauh dari AC di z = -5.4 atas)
  addFramedArt(0, 6.845, 1.72, -4.95, -Math.PI / 2, 0.54, 0.68);
  addFramedArt(1, 6.845, 1.72, -5.65, -Math.PI / 2, 0.54, 0.68);

  // Lukisan botani di dinding belakang ruang makan (sebelah pintu dapur/servis) -> dinding kanan x=6.845 di z=-9.65 (tinggi 1.80, tipis 2.6cm)
  addFramedArt(2, 6.845, 1.82, -8.75, -Math.PI / 2, 0.62, 0.78);

  // Jam dinding minimalis di dinding sekat atas antara Ruang Keluarga & Dapur (x=6.845, z=-10.35, y=2.22)
  const clock = new THREE.Group();
  clock.position.set(6.845, 2.22, -10.35);
  clock.rotation.y = -Math.PI / 2;
  const rim = addM(clock, new THREE.CylinderGeometry(0.175, 0.175, 0.028, 32), matWoodDark, 0, 0, 0.014, Math.PI / 2, 0, 0);
  rim.castShadow = true;
  const faceMat = M({ map: makeClockTexture(), roughness: 0.45, metalness: 0 });
  const face = addM(clock, new THREE.CircleGeometry(0.162, 32), faceMat, 0, 0, 0.029);
  face.castShadow = false;
  root.add(clock);

  // Gabungkan semua detail interior statis berdasarkan material (dari ~135 draw call -> ~20 draw call)
  mergeGroupByMaterial(root);

  return { root, materials: trackedMats };
}
