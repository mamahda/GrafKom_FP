// =====================================================================
// interior_fx.js — Peningkatan realisme interior Rumah A (ringan untuk laptop)
//   1. Environment map arsitektural siang/malam (pengganti RoomEnvironment studio)
//   2. Sistem lampu interior terarah (SpotLight downlight + lampu gantung,
//      tanpa shadow pass tambahan agar FPS tetap tinggi di GPU laptop)
//   3. Corner & Edge AO analitik per-ruang (GLSL ringan, menyerupai baked AO)
//   4. Peningkatan material interior (MeshStandardMaterial PBR + kaca bening)
// =====================================================================
import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}

function toTex(canvas, { color = true, rep = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.anisotropy = 4;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function normalFromCanvas(srcCanvas, strength = 1.4) {
  const n = srcCanvas.width;
  const src = srcCanvas.getContext('2d').getImageData(0, 0, n, n).data;
  const out = document.createElement('canvas');
  out.width = out.height = n;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(n, n);
  const d = img.data;
  const h = (x, y) => src[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const nx = -dx, ny = dy, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const i = (y * n + x) * 4;
      d[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

let _pbrCache = null;
function getInteriorPBR() {
  if (_pbrCache) return _pbrCache;

  // 256 px cukup tajam pada skala 0.5 m dan jauh lebih hemat VRAM/bandwidth laptop
  const granAlb = makeCanvas(256, (g, s) => {
    const r = mulberry32(101);
    g.fillStyle = '#1b1c1f';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2400; i++) {
      const x = r() * s, y = r() * s, rad = 0.5 + r() * 1.6;
      const v = r() < 0.72 ? (28 + r() * 34) : (68 + r() * 62);
      g.fillStyle = `rgba(${Math.round(v)},${Math.round(v)},${Math.round(v)},${0.2 + r() * 0.42})`;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(220,210,190,${0.14 + r() * 0.25})`;
      g.fillRect(r() * s, r() * s, 1.2, 1.2);
    }
  });
  const granRgh = makeCanvas(256, (g, s) => {
    const r = mulberry32(102);
    g.fillStyle = 'rgb(44,44,44)';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const v = Math.round(30 + r() * 52);
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.beginPath(); g.arc(r() * s, r() * s, 1 + r() * 3, 0, Math.PI * 2); g.fill();
    }
  });

  const hplAlb = makeCanvas(256, (g, s) => {
    const r = mulberry32(201);
    g.fillStyle = '#e7dfd1';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const v = Math.round((r() - 0.5) * 9);
      g.fillStyle = `rgba(${180 + v},${168 + v},${148 + v},0.16)`;
      g.fillRect(0, y, s, 2);
    }
    for (let i = 0; i < 110; i++) {
      const y = r() * s;
      g.strokeStyle = `rgba(155,140,118,${0.05 + r() * 0.08})`;
      g.lineWidth = 0.8 + r();
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(s * 0.33, y + (r() - 0.5) * 4, s * 0.66, y + (r() - 0.5) * 4, s, y);
      g.stroke();
    }
  });
  const hplRgh = makeCanvas(256, (g, s) => {
    const r = mulberry32(202);
    g.fillStyle = 'rgb(108,108,108)';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const v = Math.round(92 + r() * 34);
      g.fillStyle = `rgba(${v},${v},${v},0.28)`;
      g.fillRect(0, y, s, 2);
    }
  });

  const marbAlb = makeCanvas(256, (g, s) => {
    const r = mulberry32(301);
    g.fillStyle = '#e6e0d5';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      let x = r() * s, y = r() * s;
      g.strokeStyle = `rgba(148,140,128,${0.14 + r() * 0.22})`;
      g.lineWidth = 0.7 + r() * 1.4;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 10; k++) { x += (r() - 0.35) * 32; y += (r() - 0.45) * 28; g.lineTo(x, y); }
      g.stroke();
    }
  });

  const steelRgh = makeCanvas(128, (g, s) => {
    const r = mulberry32(401);
    g.fillStyle = 'rgb(70,70,70)';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y++) {
      const v = Math.round(50 + r() * 42);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(0, y, s, 1);
    }
  });

  _pbrCache = {
    granite: {
      map: toTex(granAlb, { color: true, rep: 2 }),
      roughnessMap: toTex(granRgh, { color: false, rep: 2 }),
      normalMap: toTex(normalFromCanvas(granRgh, 0.8), { color: false, rep: 2 }),
    },
    hpl: {
      map: toTex(hplAlb, { color: true, rep: 2 }),
      roughnessMap: toTex(hplRgh, { color: false, rep: 2 }),
      normalMap: toTex(normalFromCanvas(hplRgh, 0.4), { color: false, rep: 2 }),
    },
    marble: {
      map: toTex(marbAlb, { color: true, rep: 1.5 }),
    },
    steel: {
      roughnessMap: toTex(steelRgh, { color: false, rep: 3 }),
    },
  };
  return _pbrCache;
}

// ------------------------------------------------------------ Environment PMREM Interior Arsitektural
export function createInteriorEnvs(pmrem) {
  function build(night) {
    const sc = new THREE.Scene();
    sc.background = new THREE.Color(night ? '#1e1914' : '#c8c5bc');
    const wallCol = night ? '#5c5247' : '#ded9ce';
    const ceilCol = night ? '#484037' : '#f2efe8';
    const floorCol = night ? '#3c352e' : '#c6c0b5';
    const box = (w, h, d, col, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: col }));
      m.position.set(x, y, z); sc.add(m);
    };
    const S = 14;
    box(S, 0.2, S, ceilCol, 0, 4.2, 0);
    box(S, 0.2, S, floorCol, 0, -3.5, 0);
    box(0.2, 8, S, wallCol, -S / 2, 0.4, 0);
    box(0.2, 8, S, wallCol, S / 2, 0.4, 0);
    box(S, 8, 0.2, wallCol, 0, 0.4, -S / 2);
    box(S, 8, 0.2, wallCol, 0, 0.4, S / 2);

    if (!night) {
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 3.0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.55, 2.75) }));
      w1.position.set(0, 0.7, S / 2 - 0.25); w1.rotation.y = Math.PI; sc.add(w1);
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.1, 2.0) }));
      w2.position.set(-S / 2 + 0.25, 0.7, -1.0); w2.rotation.y = Math.PI / 2; sc.add(w2);
    }

    const lampCol = night ? new THREE.Color(3.6, 2.65, 1.75) : new THREE.Color(1.4, 1.25, 1.05);
    const lMat = new THREE.MeshBasicMaterial({ color: lampCol });
    for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), lMat);
      d.position.set(lx, 4.05, lz); d.rotation.x = Math.PI / 2; sc.add(d);
    }

    const rt = pmrem.fromScene(sc, 0.08);
    sc.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return { tex: rt.texture, sunAz: 0 };
  }
  return { day: build(false), night: build(true) };
}

// ------------------------------------------------------------ Peningkatan Material Interior (MeshStandardMaterial ringan!)
export function enhanceInteriorMaterials(model) {
  const pbr = getInteriorPBR();

  model.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const m = o.material;
    const mn = m.name || '';

    // 1. Kaca bening dengan pantulan tajam (MeshStandardMaterial -> jauh lebih ringan dari MeshPhysicalMaterial)
    if (mn === 'MAT_Kaca' || o.name.startsWith('KACA')) {
      const glass = new THREE.MeshStandardMaterial({
        name: mn || 'MAT_Kaca',
        color: new THREE.Color('#e2f0f2'),
        roughness: 0.04,
        metalness: 0.18,
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
        side: THREE.DoubleSide,
        envMapIntensity: 2.1,
      });
      glass.userData = { ...m.userData };
      o.material = glass;
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = 2;
      return;
    }

    // 2. Countertop granit dapur
    if (mn === 'MAT_Countertop_Granit') {
      m.color.set('#ffffff');
      m.map = pbr.granite.map;
      m.roughnessMap = pbr.granite.roughnessMap;
      m.normalMap = pbr.granite.normalMap;
      m.normalScale = new THREE.Vector2(0.35, 0.35);
      m.roughness = 0.82;
      m.metalness = 0.1;
      m.envMapIntensity = 1.2;
      m.needsUpdate = true;
      return;
    }

    // 3. Kabinet dapur HPL & pintu kabinet
    if (mn === 'MAT_Kabinet_HPL' || mn === 'MAT_Pintu_Kabinet') {
      m.map = pbr.hpl.map;
      m.roughnessMap = pbr.hpl.roughnessMap;
      m.normalMap = pbr.hpl.normalMap;
      m.normalScale = new THREE.Vector2(0.25, 0.25);
      m.roughness = 0.78;
      m.metalness = 0.0;
      m.envMapIntensity = 0.75;
      m.needsUpdate = true;
      return;
    }

    // 4. Ambang jendela marmer
    if (mn === 'MAT_Ambang_Marmer') {
      m.color.set('#f4f1eb');
      m.map = pbr.marble.map;
      m.roughness = 0.18;
      m.needsUpdate = true;
      return;
    }

    // 5. Stainless & trim downlight putih satin
    if (mn === 'MAT_Stainless') {
      if (o.name === 'DETAIL_TrimLampu') {
        o.material = new THREE.MeshStandardMaterial({
          name: 'MAT_Trim_Lampu',
          color: new THREE.Color('#e8e6e0'),
          roughness: 0.38,
          metalness: 0.1,
        });
        return;
      }
      m.roughnessMap = pbr.steel.roughnessMap;
      m.metalness = 0.92;
      m.roughness = 0.72;
      m.envMapIntensity = 1.25;
      m.needsUpdate = true;
      return;
    }

    if (mn === 'MAT_Sanitair_Putih') {
      m.color.set('#f8f8f6');
      m.roughness = 0.1;
      m.envMapIntensity = 1.0;
      m.needsUpdate = true;
      return;
    }

    if (o.name.startsWith('SWAP_Lantai_')) {
      if (m.normalMap) m.normalScale = new THREE.Vector2(1.15, 1.15);
      m.envMapIntensity = 0.8;
      m.needsUpdate = true;
      return;
    }

    if (mn === 'MAT_Plint_Keramik') {
      m.roughness = 0.22;
      m.envMapIntensity = 0.65;
      m.needsUpdate = true;
      return;
    }

    if (mn === 'MAT_Kain_Gorden' || mn === 'MAT_Kursi_Kain') {
      m.roughness = 0.96;
      m.envMapIntensity = 0.45;
      m.needsUpdate = true;
      return;
    }

    if (mn === 'MAT_Kayu_Pintu' || mn === 'MAT_Meja_Kayu' || mn === 'MAT_Kayu_Gelap') {
      m.envMapIntensity = 0.85;
      m.needsUpdate = true;
      return;
    }

    if (o.name.startsWith('SWAP_Dinding_') || o.name.startsWith('PLAFON_')) {
      m.envMapIntensity = 0.55;
      m.needsUpdate = true;
    }
  });
}

// ------------------------------------------------------------ Shader Corner & Edge AO analitik per-ruang
export function applyInteriorWallShading(mat, isInteriorWall, roomBounds = null, kind = 'other') {
  if (mat.userData.capped || mat.transparent || mat.userData.leaf || /Gorden/.test(mat.name)) return;
  mat.userData.capped = true;
  const hasBox = !!roomBounds && (isInteriorWall || kind === 'floor' || kind === 'ceiling');
  mat.customProgramCacheKey = () =>
    hasBox ? `rumahA_boxao_${kind}` : (isInteriorWall ? 'rumahA_wall_cap' : 'rumahA_cap');
  mat.onBeforeCompile = (sh) => {
    if (hasBox) {
      sh.uniforms.uRoomBox = { value: new THREE.Vector4(roomBounds.minX, roomBounds.maxX, roomBounds.minZ, roomBounds.maxZ) };
      sh.vertexShader = 'varying vec3 vWorldPosAO;\n' + sh.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n  vWorldPosAO = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
      let aoSnippet = '';
      if (isInteriorWall) {
        aoSnippet = `
          float hNorm = clamp((vWorldPosAO.y - 0.15) / 3.0, 0.0, 1.0);
          float botAO = smoothstep(0.0, 0.15, hNorm);
          float topAO = smoothstep(1.0, 0.83, hNorm);
          float dx = min(abs(vWorldPosAO.x - uRoomBox.x), abs(uRoomBox.y - vWorldPosAO.x));
          float dz = min(abs(vWorldPosAO.z - uRoomBox.z), abs(uRoomBox.w - vWorldPosAO.z));
          float cornerAO = smoothstep(0.0, 0.48, max(dx, dz));
          gl_FragColor.rgb *= mix(0.88, 1.0, botAO) * mix(0.92, 1.0, topAO) * mix(0.86, 1.0, cornerAO);`;
      } else if (kind === 'floor') {
        aoSnippet = `
          float dx = min(abs(vWorldPosAO.x - uRoomBox.x), abs(uRoomBox.y - vWorldPosAO.x));
          float dz = min(abs(vWorldPosAO.z - uRoomBox.z), abs(uRoomBox.w - vWorldPosAO.z));
          float edgeAO = smoothstep(0.0, 0.36, min(dx, dz));
          gl_FragColor.rgb *= mix(0.90, 1.0, edgeAO);`;
      } else if (kind === 'ceiling') {
        aoSnippet = `
          float dx = min(abs(vWorldPosAO.x - uRoomBox.x), abs(uRoomBox.y - vWorldPosAO.x));
          float dz = min(abs(vWorldPosAO.z - uRoomBox.z), abs(uRoomBox.w - vWorldPosAO.z));
          float edgeAO = smoothstep(0.0, 0.42, min(dx, dz));
          gl_FragColor.rgb *= mix(0.87, 1.0, edgeAO);`;
      }
      sh.fragmentShader = 'uniform vec4 uRoomBox;\nvarying vec3 vWorldPosAO;\n' + sh.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        if (!gl_FrontFacing) {
          gl_FragColor = vec4(0.16, 0.16, 0.15, 1.0);
        } else {${aoSnippet}
        }`
      );
    } else {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor = vec4(0.16, 0.16, 0.15, 1.0);'
      );
    }
  };
  mat.needsUpdate = true;
}

export function collectRoomBounds(model) {
  const map = {};
  model.traverse(o => {
    if (!o.isMesh || !o.name.startsWith('SWAP_Lantai_')) return;
    const kode = o.name.slice('SWAP_Lantai_'.length);
    const b = new THREE.Box3().setFromObject(o);
    map[kode] = { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
  });
  return map;
}

let _glowTex = null;
function getGlowTexture() {
  if (_glowTex) return _glowTex;
  const c = makeCanvas(64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    gr.addColorStop(0.0, 'rgba(255, 244, 222, 0.92)');
    gr.addColorStop(0.3, 'rgba(255, 224, 178, 0.4)');
    gr.addColorStop(0.7, 'rgba(255, 200, 138, 0.08)');
    gr.addColorStop(1.0, 'rgba(255, 190, 120, 0.0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  _glowTex = new THREE.CanvasTexture(c);
  _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}

// ------------------------------------------------------------ Sistem Pencahayaan Interior dengan Light Pooling
// Menggunakan pool tetap 4 SpotLight yang otomatis berpindah ke 4 ruang terdekat kamera
// + 1 portal cahaya siang + 1 LED dapur -> beban fragment shader turun ~65% di laptop!
export function createInteriorLighting({ scene, model }) {
  const lampColor = new THREE.Color('#ffebd4');      // 3500K putih hangat bersih
  const pendantColor = new THREE.Color('#ffd39e');   // 2900K meja makan
  const dayWindowColor = new THREE.Color('#e3efff'); // cahaya alami jendela

  const rigSpecs = [];
  const lampMats = new Set();
  const glowSprites = [];
  let kitchenStrip = null;
  let kitchenPos = null;

  const groups = {};
  const glowTex = getGlowTexture();

  model.traverse(o => {
    if (!o.isMesh || !o.name.startsWith('LAMPU_')) return;
    const p = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    const gantung = o.name.includes('Gantung');
    const key = gantung ? o.name : (o.userData.ruang || o.name);
    (groups[key] = groups[key] || { pts: [], gantung, key }).pts.push(p);
    lampMats.add(o.material);

    const spMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: gantung ? '#ffd39b' : '#ffe3be',
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(spMat);
    sp.position.copy(p).add(new THREE.Vector3(0, gantung ? -0.04 : -0.025, 0));
    const sc = gantung ? 0.40 : 0.34;
    sp.scale.set(sc, sc, 1);
    scene.add(sp);
    glowSprites.push(sp);
  });

  // Simpan data tiap sumber lampu ruang (bukan membuat 9 SpotLight sekaligus)
  for (const [, g] of Object.entries(groups)) {
    const c = g.pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(g.pts.length);
    const isSmall = g.pts.length === 1 && !g.gantung;
    rigSpecs.push({
      pos: c.clone().add(new THREE.Vector3(0, g.gantung ? -0.06 : -0.10, 0)),
      tgt: new THREE.Vector3(c.x, 0.15, c.z),
      color: g.gantung ? pendantColor : lampColor,
      dist: g.gantung ? 5.2 : (isSmall ? 5.0 : 6.8),
      angle: g.gantung ? 1.02 : 1.32,
      penumbra: g.gantung ? 0.78 : 0.92,
      baseSpot: g.gantung ? 9.5 : (isSmall ? 9.2 : 13.8),
      isFront: c.z > -7.2 && c.x > 2.8, // Ruang Tamu (terlihat dari jendela depan)
    });
  }

  // Pool tetap: hanya 4 SpotLight nyata di seluruh scene (paling hemat fragment shader)
  const POOL = 4;
  const spotPool = [];
  for (let i = 0; i < POOL; i++) {
    const sp = new THREE.SpotLight(lampColor, 0, 6.5, 1.3, 0.9, 2);
    sp.visible = false;
    scene.add(sp, sp.target);
    spotPool.push(sp);
  }

  // 1 LED bawah kabinet dapur (aktif hanya saat di dalam / dekat dapur)
  const kTop = model.getObjectByName('FIX_KitchenSet_Top');
  if (kTop) {
    const kb = new THREE.Box3().setFromObject(kTop);
    const kc = kb.getCenter(new THREE.Vector3());
    kitchenPos = new THREE.Vector3(kc.x - 0.05, kb.max.y + 0.56, kc.z);
    kitchenStrip = new THREE.PointLight('#ffe5c0', 0, 2.5, 2);
    kitchenStrip.position.copy(kitchenPos);
    kitchenStrip.visible = false;
    scene.add(kitchenStrip);
  }

  // 1 PointLight portal cahaya siang (berpindah ke jendela terdekat kamera, mati total saat malam/luar)
  const portalPts = [
    { pos: new THREE.Vector3(5.1, 1.85, -4.6), dist: 6.2, base: 4.5 },
    { pos: new THREE.Vector3(3.6, 1.85, -10.3), dist: 6.2, base: 4.4 },
    { pos: new THREE.Vector3(1.5, 1.85, -11.9), dist: 5.0, base: 3.4 },
  ];
  const portalLight = new THREE.PointLight(dayWindowColor, 0, 6.2, 2);
  portalLight.visible = false;
  scene.add(portalLight);

  const bounce = new THREE.HemisphereLight('#ffebd2', '#b5a694', 0);
  scene.add(bounce);

  let lampsOn = true;
  const lastCam = new THREE.Vector3(999, 999, 999);

  function update({ dark, inside, mode, cutaway, camera, force = true }) {
    const camPos = camera ? camera.position : null;
    if (!force && camPos && camPos.distanceToSquared(lastCam) < 0.85) return;
    if (camPos) lastCam.copy(camPos);

    const k = lampsOn ? (0.3 + 0.7 * dark) : 0;
    const isOutdoorWalk = mode === 'jalan' && !inside && !cutaway;
    const outdoorScale = isOutdoorWalk ? 0.5 : 1.0;

    // Pilih lampu ruang yang relevan:
    //   - Siang di luar / Dollhouse / Orbit -> matikan SpotLight dalam (cukup matahari + hemisphere = 2 lampu total!)
    //   - Malam di luar -> cukup 1 lampu Ruang Tamu agar tampak hangat dari depan
    //   - Di dalam rumah -> 4 ruang terdekat kamera
    let activeSpecs = [];
    const daytimeExterior = !inside && dark < 0.18;
    if (lampsOn && k > 0.01 && !daytimeExterior) {
      if (isOutdoorWalk) {
        activeSpecs = dark > 0.15 ? rigSpecs.filter(s => s.isFront).slice(0, 1) : [];
      } else {
        const ref = camPos || new THREE.Vector3(4.5, 1.6, -8.5);
        activeSpecs = [...rigSpecs]
          .sort((a, b) => a.pos.distanceToSquared(ref) - b.pos.distanceToSquared(ref))
          .slice(0, POOL);
      }
    }

    for (let i = 0; i < POOL; i++) {
      const sp = spotPool[i];
      const spec = activeSpecs[i];
      if (!spec) {
        sp.visible = false;
        sp.intensity = 0;
        continue;
      }
      sp.visible = true;
      sp.position.copy(spec.pos);
      sp.target.position.copy(spec.tgt);
      sp.color.copy(spec.color);
      sp.distance = spec.dist;
      sp.angle = spec.angle;
      sp.penumbra = spec.penumbra;
      sp.intensity = spec.baseSpot * k * outdoorScale;
    }

    if (kitchenStrip) {
      const showKitchen = lampsOn && !daytimeExterior && !isOutdoorWalk && (!camPos || camPos.distanceTo(kitchenPos) < 9.5);
      kitchenStrip.visible = showKitchen;
      kitchenStrip.intensity = showKitchen ? 1.6 * k * outdoorScale : 0;
    }

    for (const m of lampMats) m.emissiveIntensity = lampsOn ? (1.6 + 4.2 * dark) : 0;
    for (const sp of glowSprites) {
      sp.visible = lampsOn && !cutaway && !isOutdoorWalk;
      sp.material.opacity = 0.22 + 0.34 * dark;
    }

    const dayFactor = Math.max(0, 1 - dark * 1.15) * (cutaway ? 0.15 : 1.0);
    const showPortal = inside && dayFactor > 0.03;
    portalLight.visible = showPortal;
    if (showPortal) {
      const ref = camPos || portalPts[0].pos;
      let best = portalPts[0], bestD = Infinity;
      for (const pt of portalPts) {
        const d = pt.pos.distanceToSquared(ref);
        if (d < bestD) { bestD = d; best = pt; }
      }
      portalLight.position.copy(best.pos);
      portalLight.distance = best.dist;
      portalLight.intensity = best.base * dayFactor;
    } else {
      portalLight.intensity = 0;
    }

    bounce.intensity = lampsOn
      ? (0.14 + 0.28 * dark) * (inside ? 1.0 : 0.4)
      : (inside ? 0.12 * (1 - dark) : 0);
  }

  return {
    get lampsOn() { return lampsOn; },
    setLampsOn(v) { lampsOn = v; },
    update,
  };
}
