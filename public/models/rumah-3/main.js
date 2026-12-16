import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { N8AOPass } from "n8ao";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createPaket } from "../rumah-1/paket.js";
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
} from "../rumah-1/lib/bvh/three-mesh-bvh.module.js";
import { loadLingkungan, patchLeaf, wind } from "../rumah-1/lingkungan.js";
import { createKehidupan } from "../rumah-1/kehidupan.js";
// Rumah 3 dibangun prosedural di browser (tanpa file glTF), dengan konvensi nama yang sama dengan Rumah A
import { buildRumah, buildKembar, LV, cekDenah } from "./rumah.js";
import { buildLingkungan } from "./lingkungan.js";
import { createMaterials } from "./tekstur.js";
// raycast dipercepat dengan BVH (MIT, three-mesh-bvh): tabrakan & lantai mode Jalan tetap ringan
// walau lingkungan perumahan berisi puluhan ribu segitiga
THREE.Mesh.prototype.raycast = acceleratedRaycast;
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;

// tombol buka/tutup panel samping
document.getElementById("tog").addEventListener("click", (e) => {
  const shut = document.getElementById("dock").classList.toggle("shut");
  e.currentTarget.setAttribute("aria-expanded", !shut);
  e.currentTarget.setAttribute(
    "aria-label",
    shut ? "Tampilkan panel" : "Sembunyikan panel",
  );
});

const $ = (id) => document.getElementById(id);
const stage = $("stage"),
  tagsEl = $("tags"),
  loadEl = $("load"),
  hintEl = $("hint"),
  joyEl = $("joy"),
  knob = $("knob");
const coarse = matchMedia("(pointer:coarse)").matches;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (e) {
  loadEl.textContent = "Browser ini tidak mendukung WebGL.";
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// tone mapping netral (Khronos PBR Neutral): warna material tetap akurat, putih tetap putih
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.localClippingEnabled = true;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
let env = null; // lingkungan perumahan (dimuat setelah rumah)
scene.background = new THREE.Color("#cfd8de");
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environmentIntensity = 1.0;
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300);
camera.rotation.order = "YXZ";
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;

const sun = new THREE.DirectionalLight("#fff3e0", 3);
sun.castShadow = true;
const small = matchMedia("(max-width:600px)").matches;
sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
Object.assign(sun.shadow.camera, {
  left: -15,
  right: 15,
  top: 15,
  bottom: -15,
  near: 1,
  far: 80,
});
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const center = new THREE.Vector3(3, 0, -11);
sun.target.position.copy(center);
// kotak bayangan: rapat di rumah saat di dalam/dollhouse, lebar saat melihat lingkungan dari luar
let shadowWide = null;
function updateShadowBox() {
  const wide = !inside && mode !== "dollhouse";
  if (wide === shadowWide) return;
  shadowWide = wide;
  const h = wide ? 26 : 15;
  Object.assign(sun.shadow.camera, {
    left: -h,
    right: h,
    top: h,
    bottom: -h,
    far: wide ? 110 : 80,
  });
  sun.shadow.camera.updateProjectionMatrix();
  center.set(3, 0, wide ? -6 : -11);
  sun.target.position.copy(center);
}

let mode = "orbit";
function baseFov() {
  if (mode === "jalan") return camera.aspect < 1 ? 80 : 70;
  const hHalf = Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) * 1.5);
  return camera.aspect < 1.5
    ? Math.min(
        68,
        THREE.MathUtils.radToDeg(
          2 * Math.atan(Math.tan(hHalf) / camera.aspect),
        ),
      )
    : 50;
}
// ---- pasca-proses: ambient occlusion layar (N8AO, CC0) -> bayangan halus di sudut ruang, bawah perabot, celah
const composer = new EffectComposer(renderer);
const ao = new N8AOPass(scene, camera, 2, 2);
ao.configuration.aoRadius = 0.6;
ao.configuration.distanceFalloff = 0.6;
ao.configuration.intensity = 2.2;
ao.configuration.gammaCorrection = false; // OutputPass yang melakukan tone mapping & sRGB
ao.setQualityMode(coarse ? "Low" : "Medium");
composer.addPass(ao);
composer.addPass(new OutputPass());
let hq = !coarse && !small;

function resize() {
  const w = stage.clientWidth,
    h = stage.clientHeight;
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = baseFov();
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();

// ---- langit HDRI (Poly Haven, CC0): siang = "sky", pagi/sore = "sunrise"
// Arah matahari di HDRI disejajarkan dengan matahari simulasi supaya pantulan cocok dengan bayangan.
const ENV = {};
let sunH = 16.5,
  envKey = null;
async function loadHdri(key) {
  const mod = await import(`../rumah-1/lib/hdri/${key}.exr.js`);
  const tex = await new EXRLoader()
    .setDataType(THREE.FloatType)
    .loadAsync(mod.default);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const { width: w, height: h, data } = tex.image;
  let best = -1,
    bx = 0;
  for (let i = 0; i < w * h; i++) {
    const l = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2];
    if (l > best) {
      best = l;
      bx = i % w;
    }
  }
  // piringan matahari di HDRI dibuang (dipotong) karena matahari sudah diwakili DirectionalLight
  // -> mencegah cahaya matahari dihitung dua kali dan warna bayangan yang terlalu biru/ungu
  const LIM = 6;
  for (let i = 0; i < w * h; i++) {
    const l = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
    // piksel tak hingga (half-float overflow) di piringan matahari -> NaN setelah dikali 0 -> bercak biru
    if (!Number.isFinite(l)) {
      data[i * 4] = LIM * 1.05;
      data[i * 4 + 1] = LIM;
      data[i * 4 + 2] = LIM * 0.9;
      continue;
    }
    if (l > LIM) {
      const k = LIM / l;
      data[i * 4] *= k;
      data[i * 4 + 1] *= k;
      data[i * 4 + 2] *= k;
    }
  }
  tex.needsUpdate = true;
  ENV[key] = {
    tex: pmrem.fromEquirectangular(tex).texture,
    sunAz: ((bx + 0.5) / w - 0.5) * Math.PI * 2,
  };
  tex.dispose();
}
// ruang netral (dinding putih + panel cahaya lembut) untuk interior dan tampilan potongan
ENV.room = {
  tex: pmrem.fromScene(new RoomEnvironment(), 0.04).texture,
  sunAz: 0,
};
Promise.all(["sky", "sunrise"].map(loadHdri))
  .then(() => setSun(sunH))
  .catch((e) => console.warn("HDRI gagal dimuat", e));

// ---- matahari: fasad menghadap utara (+Z), timur = -X, barat = +X
const SKY_DAY = new THREE.Color("#c9d9e6"),
  SKY_DUSK = new THREE.Color("#e9c3a0");
function setSun(h) {
  sunH = h;
  updateShadowBox();
  const t = (Math.PI * (h - 6)) / 12;
  const elRaw = Math.sin(t);
  const night = Math.max(0, Math.min(1, -elRaw / 0.12)); // 0 = siang, 1 = malam penuh
  const el = Math.max(elRaw, 0.02);
  const dir = new THREE.Vector3(-Math.cos(t), el, 0.3).normalize();
  sun.position.copy(center).addScaledVector(dir, 55);
  const warm = 1 - Math.min(el / 0.6, 1);
  sun.color.setHSL(0.08, 0.25 + 0.65 * warm, 0.95 - 0.25 * warm);
  sun.intensity =
    (1.0 + 4.5 * Math.min(el / 0.5, 1)) *
    (elRaw > 0 ? 1 : 0) *
    Math.min(1, Math.max(elRaw, 0) / 0.05 + 0.0);
  // di dalam rumah / tampilan potongan: lingkungan ruang netral, bukan langit
  const cutaway =
    mode === "dollhouse" || $("tAtap").getAttribute("aria-pressed") === "true";
  const skyKey = el > 0.42 ? "sky" : "sunrise";
  const key = inside || cutaway ? "room" : skyKey;
  const E = ENV[key];
  if (E) {
    if (envKey !== key) {
      scene.environment = E.tex;
      envKey = key;
    }
    scene.background =
      mode === "jalan" && night < 0.5
        ? ENV[skyKey]?.tex || E.tex
        : skyGradient(warm, night);
    const rot = key === "room" ? 0 : E.sunAz - Math.atan2(dir.z, dir.x);
    scene.environmentRotation.y = rot;
    scene.backgroundRotation.y = rot;
    scene.backgroundBlurriness = 0.02;
    scene.backgroundIntensity = (key === "sky" ? 0.9 : 0.8) * (1 - 0.9 * night);
  } else {
    scene.background = skyGradient(warm, night);
  }
  envBase =
    (key === "sky" ? 0.6 : key === "sunrise" ? 0.55 : 0.5) * (1 - 0.9 * night);
  applyEnvIntensity();
  updateLamps();
  const hh = Math.floor(h),
    mm = Math.round((h - hh) * 60);
  $("jam").textContent =
    `${String(hh).padStart(2, "0")}.${String(mm).padStart(2, "0")}`;
}
let envBase = 1.0;
// latar langit gradasi (biru di atas, kabut terang di cakrawala) untuk tampilan dari luar
const skyCanvas = document.createElement("canvas");
skyCanvas.width = 4;
skyCanvas.height = 256;
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
function skyGradient(warm, night = 0) {
  const g = skyCanvas.getContext("2d"),
    gr = g.createLinearGradient(0, 0, 0, 256);
  const top = new THREE.Color("#7fa7cf")
    .lerp(new THREE.Color("#8e9fc4"), warm)
    .lerp(new THREE.Color("#0b1426"), night);
  const hor = new THREE.Color("#dfe8ee")
    .lerp(new THREE.Color("#f2cfa6"), warm)
    .lerp(new THREE.Color("#2a2f45"), night);
  gr.addColorStop(0, "#" + top.getHexString());
  gr.addColorStop(0.62, "#" + hor.getHexString());
  gr.addColorStop(1, "#" + hor.getHexString());
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 256);
  skyTex.needsUpdate = true;
  return skyTex;
}
// di dalam rumah cahaya langit hanya masuk lewat jendela -> intensitas lingkungan diturunkan
function applyEnvIntensity() {
  scene.environmentIntensity = envBase;
}
// ---- lampu dalam rumah: cahaya nyata dibuat dari armatur LAMPU_* di model (1 lampu titik per ruang + lampu gantung)
const lamps = [],
  lampMats = new Set();
let lampsOn = true;
const LAMP_COLOR = new THREE.Color("#ffd2a1"); // putih hangat ±3000 K
const bounce = new THREE.HemisphereLight("#ffe3c4", "#b8a58e", 0); // pantulan cahaya lampu dari dinding/lantai (GI kasar)
scene.add(bounce);
function buildLamps() {
  const groups = {};
  model.traverse((o) => {
    if (!o.isMesh || !o.name.startsWith("LAMPU_")) return;
    const p = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    const key = o.name.includes("Gantung")
      ? o.name
      : o.userData.ruang || o.name;
    (groups[key] = groups[key] || {
      pts: [],
      gantung: o.name.includes("Gantung"),
    }).pts.push(p);
    lampMats.add(o.material);
  });
  for (const [key, g] of Object.entries(groups)) {
    const c = g.pts
      .reduce((a, p) => a.add(p), new THREE.Vector3())
      .divideScalar(g.pts.length);
    const L = new THREE.PointLight(LAMP_COLOR, 0, 0, 2);
    L.position.copy(c).add(new THREE.Vector3(0, g.gantung ? -0.08 : -0.25, 0));
    L.userData.base = g.gantung ? 1.4 : 1.6 * g.pts.length; // skala intensitas relatif matahari di adegan ini
    scene.add(L);
    lamps.push(L);
  }
  updateLamps();
}
// 0 = siang .. 1 = malam (dipakai lampu, PJU, jendela tetangga, warga, suara)
function darkness() {
  return Math.max(
    0,
    Math.min(1, (0.25 - Math.sin((Math.PI * (sunH - 6)) / 12)) / 0.35),
  );
}
function updateLamps() {
  const dark = darkness(); // makin gelap di luar, lampu terasa makin terang
  const k = lampsOn ? 0.3 + 0.7 * dark : 0;
  for (const L of lamps) L.intensity = L.userData.base * k;
  for (const m of lampMats) m.emissiveIntensity = lampsOn ? 1.5 + 4 * dark : 0;
  bounce.intensity = lampsOn
    ? (0.03 + 0.17 * dark) * (inside || mode === "jalan" ? 1 : 0.4)
    : 0;
  if (env) env.setNight(dark);
}

// kamera di dalam rumah? (batas bangunan Rumah 3, dua lantai)
let inside = false;
function checkInside() {
  const p = camera.position;
  const now =
    p.x > 0.15 && p.x < 5.85 && p.z < -4.65 && p.z > -19.25 && p.y < 6.8;
  if (now !== inside) {
    inside = now;
    setSun(sunH);
  }
}
$("sun").addEventListener("input", () => setSun(+$("sun").value));
setSun(+$("sun").value);

const CAMS = [
  ["Eksterior", "Depan"],
  ["Udara", "Udara"],
  ["Gerbang", "Gerbang cluster"],
  ["RuangTamu", "Ruang tamu"],
  ["RuangKeluarga", "Ruang keluarga"],
  ["Dapur", "Dapur"],
  ["KamarUtama", "Kamar utama"],
  ["Balkon", "Balkon"],
  ["RuangKeluargaAtas", "Keluarga atas"],
  ["Kamar2", "Kamar 2"],
];
const WALLS = [
  ["#EEE8D6", "Krem"],
  ["#F6F5F1", "Putih"],
  ["#C3CCB6", "Sage"],
  ["#D2CABF", "Abu hangat"],
  ["#DDAE98", "Terakota muda"],
  ["#BCCAD2", "Biru kabut"],
];
const FLOORS = [
  ["asli", "Granit 60×60"],
  ["kayu", "Kayu oak"],
  ["keramik", "Keramik abu"],
];

let model,
  paket = null,
  selected = null,
  doorsOpen = true,
  labels = true;
const houseMats = new Set();
const hotspots = [],
  doors = [],
  camPts = {},
  tex = {},
  walkables = [],
  colliders = [],
  envColliders = [];

let flyToken = 0;
function fly(pos, tgt, ms = 1100) {
  const p0 = camera.position.clone(),
    t0 = controls.target.clone(),
    s = performance.now(),
    my = ++flyToken;
  const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const step = (now) => {
    if (my !== flyToken || mode === "jalan") return; // dibatalkan oleh animasi lain / mode jalan
    const k = reduce ? 1 : Math.min((now - s) / ms, 1);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(p0, pos, e);
    controls.target.lerpVectors(t0, tgt, e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function setAtap(open) {
  ["GRP_Atap", "GRP_Plafon"].forEach((n) => {
    const g = model.getObjectByName(n);
    if (g) g.visible = !open;
  });
  $("tAtap").setAttribute("aria-pressed", open);
  setSun(sunH);
}
function setEnv(on) {
  if (env) env.setSamping(on);
  $("tEnv").setAttribute("aria-pressed", on);
}
const isVisible = (o) => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};

// ==================================================================== MODE
// Dollhouse: dinding dipotong setinggi 1,2 m dari lantai (seperti "walls down" di The Sims)
const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), LV[1].y + 1.35);
let lantai = 1;
function setLantai(l, flyTo = true) {
  lantai = l;
  cutPlane.constant = LV[l].y + 1.35;
  document
    .querySelectorAll("#lsel button")
    .forEach((b) => b.setAttribute("aria-pressed", +b.dataset.l === l));
  if (flyTo && mode === "dollhouse") {
    const off = camera.position.clone().sub(controls.target);
    const tgt = controls.target.clone();
    tgt.y = LV[l].y;
    fly(tgt.clone().add(off), tgt, 700);
  }
}
document.getElementById("lsel").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) setLantai(+b.dataset.l);
});
const yaw = { v: 0 },
  pitch = { v: 0 };

function setMode(m, opts = {}) {
  const prev = mode;
  mode = m;
  document
    .querySelectorAll("#modes button")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === m));
  setSun(sunH);
  houseMats.forEach((mt) => {
    mt.clippingPlanes = m === "dollhouse" ? [cutPlane] : null;
  });
  if (env) env.setClip(m === "dollhouse" ? [cutPlane] : null);
  controls.enabled = m !== "jalan";
  $("cross").style.display = m === "jalan" ? "block" : "none";
  $("lsel").style.display = m === "dollhouse" ? "flex" : "none";
  joyEl.style.display = m === "jalan" && coarse ? "block" : "none";
  hintEl.style.display = m === "jalan" ? "block" : "none";
  hintEl.textContent = coarse
    ? "Joystick: jalan · geser layar: menoleh"
    : "W A S D / panah: jalan · seret mouse: menoleh · Shift: lari";
  resize();
  if (m === "dollhouse") {
    setAtap(true);
    setEnv(true);
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 1.15;
    controls.minDistance = 6;
    controls.maxDistance = 36;
    const tgt = new THREE.Vector3(3, LV[lantai].y, -11.9);
    fly(new THREE.Vector3(13.5, LV[lantai].y + 14, 1.5), tgt);
  } else if (m === "orbit") {
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.1;
    controls.maxDistance = 80;
    if (prev === "jalan") {
      const f = new THREE.Vector3();
      camera.getWorldDirection(f);
      controls.target.copy(camera.position).addScaledVector(f, 2.5);
    }
    if (!opts.keepView) {
      setAtap(false);
      setEnv(true);
    }
  } else {
    setAtap(false);
    setEnv(true);
    flyToken++;
    startWalk(opts.room || selected);
  }
}

// ==================================================================== JALAN (first person)
const EYE = 1.6,
  RADIUS = 0.26,
  WALK = 1.5,
  RUN = 3.0;
const keys = new Set();
const joy = { x: 0, y: 0, id: null };
const ray = new THREE.Raycaster();
const DOWN = new THREE.Vector3(0, -1, 0);
let floorY = 0.15;

function floorAt(x, z, fromY) {
  ray.set(new THREE.Vector3(x, fromY, z), DOWN);
  ray.far = 4;
  const hit = ray
    .intersectObjects(walkables, false)
    .find((i) => isVisible(i.object));
  return hit ? hit.point.y : null;
}
function startWalk(room) {
  let pos, look;
  const cp = room && camPts[room.kode];
  if (cp && cp.pos && cp.tgt) {
    pos = cp.pos.clone();
    look = cp.tgt.clone();
  } else if (room) {
    pos = room.pos.clone();
    look = new THREE.Vector3(3, pos.y, -11.9);
  } else {
    pos = camPts.RuangTamu.pos.clone();
    look = camPts.RuangTamu.tgt.clone();
  }
  if (pos.distanceTo(look) < 0.5) look.z -= 2;
  const f = floorAt(pos.x, pos.z, pos.y + 0.3);
  floorY = f ?? LV[1].y;
  camera.position.set(pos.x, floorY + EYE, pos.z);
  const d = look.sub(camera.position);
  yaw.v = Math.atan2(-d.x, -d.z);
  pitch.v = 0;
  applyLook();
}
function applyLook() {
  camera.rotation.set(pitch.v, yaw.v, 0, "YXZ");
}

function castNearest(origin, dir, far) {
  ray.set(origin, dir);
  ray.far = far;
  const hits = ray
    .intersectObjects(colliders, false)
    .concat(ray.intersectObjects(envColliders, false))
    .sort((a, b) => a.distance - b.distance);
  for (const h of hits)
    if (
      isVisible(h.object) &&
      !(h.object.material.transparent && !h.object.name.startsWith("KACA"))
    )
      return h;
  return null;
}
const _n = new THREE.Vector3(),
  _o = new THREE.Vector3(),
  _side = new THREE.Vector3();
function blockedBy(pos, dir, dist) {
  // 3 titik (tengah, bahu kiri, bahu kanan) x 4 ketinggian (kaki, dudukan kursi, meja, dada)
  _side.set(-dir.z, 0, dir.x).multiplyScalar(RADIUS * 0.7);
  let best = null;
  for (const hgt of [0.25, 0.47, 0.74, 1.3])
    for (const s of [0, 1, -1]) {
      _o.set(pos.x + _side.x * s, floorY + hgt, pos.z + _side.z * s);
      const h = castNearest(_o, dir, dist + RADIUS);
      if (h && (!best || h.distance < best.distance)) best = h;
    }
  return best;
}
function moveWalker(dt) {
  let fx = 0,
    fz = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) fz += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) fz -= 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) fx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) fx += 1;
  fx += joy.x;
  fz += -joy.y;
  const len = Math.hypot(fx, fz);
  if (len < 0.05) return;
  if (len > 1) {
    fx /= len;
    fz /= len;
  }
  const speed =
    keys.has("ShiftLeft") ||
    keys.has("ShiftRight") ||
    Math.hypot(joy.x, joy.y) > 0.95
      ? RUN
      : WALK;
  const sy = Math.sin(yaw.v),
    cy = Math.cos(yaw.v);
  const move = new THREE.Vector3(
    -sy * fz + cy * fx,
    0,
    -cy * fz - sy * fx,
  ).multiplyScalar(speed * dt);
  const pos = camera.position;
  for (let i = 0; i < 3 && move.lengthSq() > 1e-10; i++) {
    const dist = move.length(),
      dir = move.clone().divideScalar(dist);
    const hit = blockedBy(pos, dir, dist);
    if (!hit) break;
    _n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    _n.y = 0;
    if (_n.lengthSq() < 1e-6) break;
    _n.normalize();
    if (_n.dot(dir) > 0) _n.negate();
    // geser sejajar dinding (wall sliding)
    move.addScaledVector(_n, -move.dot(_n));
    if (hit.distance < RADIUS)
      pos.addScaledVector(_n, (RADIUS - hit.distance) * 0.5);
  }
  if (move.lengthSq() < 1e-10) return;
  const nx = pos.x + move.x,
    nz = pos.z + move.z;
  const f = floorAt(nx, nz, floorY + 0.6); // naik anak tangga maks. ±0,5 m
  if (f === null || f - floorY > 0.45) return;
  pos.x = nx;
  pos.z = nz;
  floorY = f;
}

// input keyboard
addEventListener("keydown", (e) => {
  if (mode !== "jalan") return;
  if (
    ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
      e.code,
    )
  )
    e.preventDefault();
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());

// menoleh: seret mouse / jari di kanvas
let look = null;
renderer.domElement.addEventListener("pointerdown", (e) => {
  if (mode !== "jalan") return;
  look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener("pointermove", (e) => {
  if (!look || e.pointerId !== look.id) return;
  const k = coarse ? 0.006 : 0.004;
  yaw.v -= (e.clientX - look.x) * k;
  pitch.v = THREE.MathUtils.clamp(
    pitch.v - (e.clientY - look.y) * k,
    -1.2,
    1.2,
  );
  look.x = e.clientX;
  look.y = e.clientY;
  applyLook();
});
const endLook = (e) => {
  if (look && e.pointerId === look.id) look = null;
};
renderer.domElement.addEventListener("pointerup", endLook);
renderer.domElement.addEventListener("pointercancel", endLook);

// joystick virtual (ponsel)
function joyMove(e) {
  const r = joyEl.getBoundingClientRect();
  let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2),
    y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const l = Math.hypot(x, y);
  if (l > 1) {
    x /= l;
    y /= l;
  }
  joy.x = x;
  joy.y = y;
  knob.style.transform = `translate(${x * 35}px,${y * 35}px)`;
}
joyEl.addEventListener("pointerdown", (e) => {
  joy.id = e.pointerId;
  joyEl.setPointerCapture(e.pointerId);
  joyMove(e);
  e.stopPropagation();
});
joyEl.addEventListener("pointermove", (e) => {
  if (e.pointerId === joy.id) joyMove(e);
});
const joyEnd = (e) => {
  if (e.pointerId === joy.id) {
    joy.id = null;
    joy.x = joy.y = 0;
    knob.style.transform = "";
  }
};
joyEl.addEventListener("pointerup", joyEnd);
joyEl.addEventListener("pointercancel", joyEnd);

// ==================================================================== UI
let lastReport = null;
function showReport(r) {
  lastReport = r;
  const box = $("report");
  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "ok";
  head.textContent = r.paket
    ? `${r.paket}: ${r.placed.length} barang dipasang (ruang bersih ${r.ukuran})`
    : "";
  const ul = document.createElement("ul");
  for (const it of r.placed) {
    const li = document.createElement("li");
    const b = document.createElement("span");
    b.className = "ok";
    b.textContent = it.nama;
    const w = document.createElement("span");
    w.className = "why";
    w.textContent = " — " + it.alasan;
    li.append(b, w);
    ul.append(li);
  }
  for (const it of r.skipped) {
    const li = document.createElement("li");
    li.className = "skip";
    li.textContent = `${it.nama} tidak dipasang: ${it.alasan}`;
    ul.append(li);
  }
  box.append(head, ul);
}

function selectRoom(h, flyTo = false) {
  selected = h;
  hotspots.forEach((x) => x.el.classList.toggle("on", x === h));
  const d = h.obj.userData,
    info = $("info");
  info.innerHTML = "";
  const h3 = document.createElement("h3");
  h3.textContent = d.judul || h.kode;
  const p = document.createElement("p");
  p.textContent = `${d.luas_m2 ?? "–"} m² · ${d.deskripsi || ""}`;
  info.append(h3, p);
  const wall = model.getObjectByName("SWAP_Dinding_" + h.kode),
    floor = model.getObjectByName("SWAP_Lantai_" + h.kode);
  $("walls").classList.toggle("dis", !wall);
  $("floors").classList.toggle("dis", !floor);
  const wc = wall
    ? "#" + wall.material.color.getHexString(THREE.SRGBColorSpace).toUpperCase()
    : "";
  document
    .querySelectorAll("#walls .sw")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.c === wc));
  document
    .querySelectorAll("#floors .b")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        !!floor && b.dataset.f === (floor.userData.lantai || "asli"),
      ),
    );
  $("pakets").classList.toggle("dis", !floor);
  const act = paket && paket.active(h.kode);
  document
    .querySelectorAll("#pakets .b")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.p === act));
  if (!lastReport || lastReport.ruang !== h.kode)
    $("report").textContent = floor ? "" : "Paket hanya untuk ruang dalam.";
  const lt = d.lantai || 1;
  if (mode === "dollhouse" && lt !== lantai) setLantai(lt, false);
  if (flyTo && mode === "dollhouse") {
    const off = camera.position.clone().sub(controls.target);
    const tgt = new THREE.Vector3(h.pos.x, LV[lt].y, h.pos.z);
    fly(tgt.clone().add(off.setLength(Math.min(off.length(), 12))), tgt, 800);
  }
}

function buildUI() {
  $("modes").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b && b.dataset.m !== mode) setMode(b.dataset.m);
  });
  const cams = $("cams");
  cams.innerHTML = CAMS.filter(([k]) => camPts[k])
    .map(([k, n]) => `<button class="b" data-k="${k}">${n}</button>`)
    .join("");
  cams.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const c = camPts[b.dataset.k],
      aerial = b.dataset.k === "Udara";
    if (mode !== "orbit") setMode("orbit", { keepView: true });
    setAtap(aerial);
    setEnv(true);
    fly(c.pos, c.tgt);
  });
  const walls = $("walls");
  walls.innerHTML = WALLS.map(
    ([c, n]) =>
      `<button class="sw" data-c="${c}" title="${n}" aria-label="${n}" style="background:${c}"></button>`,
  ).join("");
  walls.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !selected) return;
    const m = model.getObjectByName("SWAP_Dinding_" + selected.kode);
    if (!m) return;
    m.material.color.set(b.dataset.c);
    selectRoom(selected);
  });
  const floors = $("floors");
  floors.innerHTML = FLOORS.map(
    ([f, n]) => `<button class="b" data-f="${f}">${n}</button>`,
  ).join("");
  floors.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !selected) return;
    const m = model.getObjectByName("SWAP_Lantai_" + selected.kode);
    if (!m) return;
    const t = tex[b.dataset.f];
    if (!t) return;
    // UV Rumah 3 dalam meter -> tekstur dipakai dengan skala aslinya (repeat = 1 / ukuran fisik tekstur)
    Object.assign(m.material, {
      map: t.map,
      normalMap: t.normal,
      roughnessMap: t.rough,
      roughness: 1,
      metalness: 0,
    });
    m.material.needsUpdate = true;
    m.userData.lantai = b.dataset.f;
    selectRoom(selected);
  });
  const pk = $("pakets");
  pk.innerHTML =
    paket
      .list()
      .map((p) => `<button class="b" data-p="${p.id}">${p.nama}</button>`)
      .join("") + '<button class="b" data-p="">Kosongkan</button>';
  pk.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || !selected) return;
    if (!b.dataset.p) {
      paket.clear(selected.kode);
      lastReport = null;
      $("report").textContent = "Ruangan dikosongkan.";
      selectRoom(selected);
      return;
    }
    const r = paket.apply(selected.kode, b.dataset.p);
    showReport(r);
    if (mode === "orbit") setMode("dollhouse");
    selectRoom(selected, true);
  });
  $("walkHere").onclick = () => {
    setMode("jalan", { room: selected });
    stage.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  $("tAtap").onclick = () =>
    setAtap($("tAtap").getAttribute("aria-pressed") !== "true");
  $("tEnv").onclick = (e) =>
    setEnv(e.currentTarget.getAttribute("aria-pressed") !== "true");
  $("tPintu").onclick = (e) => {
    doorsOpen = !doorsOpen;
    e.currentTarget.setAttribute("aria-pressed", doorsOpen);
    doors.forEach((d) => (d.goal = doorsOpen ? d.open : d.closed));
  };
  $("tLamp").onclick = (e) => {
    lampsOn = !lampsOn;
    e.currentTarget.setAttribute("aria-pressed", lampsOn);
    updateLamps();
  };
  $("tHQ").setAttribute("aria-pressed", hq);
  $("tHQ").onclick = (e) => {
    hq = !hq;
    e.currentTarget.setAttribute("aria-pressed", hq);
  };
  $("tLife").onclick = (e) => {
    life.setEnabled(!life.enabled);
    e.currentTarget.setAttribute("aria-pressed", life.enabled);
  };
  $("tSnd").onclick = (e) => {
    e.currentTarget.setAttribute("aria-pressed", life.sound.toggle());
  };
  $("tLabel").onclick = (e) => {
    labels = !labels;
    e.currentTarget.setAttribute("aria-pressed", labels);
    tagsEl.style.display = labels ? "" : "none";
  };
}

// sisi dalam benda yang terpotong (mode dollhouse) diberi warna gelap, seperti tepi dinding di The Sims
function capBackFaces(mat) {
  if (
    mat.userData.capped ||
    mat.transparent ||
    mat.userData.leaf ||
    /Gorden/.test(mat.name)
  )
    return; // kain tipis: dua sisi sama
  mat.userData.capped = true;
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <dithering_fragment>",
      "#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor = vec4(0.16, 0.16, 0.15, 1.0);",
    );
  };
}

const M = createMaterials();
console.info("cek denah Rumah 3", cekDenah());
function onModel(built) {
  model = built;
  scene.add(model);
  model.updateMatrixWorld(true);
  const WALK_PREFIX = [
    "SWAP_Lantai_",
    "TANGGA_",
    "AMBANG_",
    "LUAR_Carport",
    "LUAR_Teras",
    "LUAR_TamanDepan",
    "LUAR_Balkon",
  ];
  const NO_COLLIDE = [
    "PLAFON_",
    "ATAP_Genteng",
    "ATAP_Kanopi",
    "LUAR_Tanaman_Kartu",
    "FURN_Gorden",
    "DETAIL_",
  ];
  model.traverse((o) => {
    if (o.isMesh) {
      if (/^MAT_Kartu_/.test(o.material.name)) patchLeaf(o.material);
      const glass = o.name.startsWith("KACA") || o.material.transparent;
      o.castShadow =
        !glass &&
        !o.name.startsWith("PLAFON_") &&
        !o.name.startsWith("LINGKUNGAN_Tanah");
      o.receiveShadow = true;
      if (glass) {
        o.material.depthWrite = false;
        o.renderOrder = 2;
      }
      capBackFaces(o.material);
      houseMats.add(o.material);
      if (WALK_PREFIX.some((p) => o.name.startsWith(p))) {
        walkables.push(o);
        o.geometry.computeBoundsTree();
      } else if (!NO_COLLIDE.some((p) => o.name.startsWith(p))) {
        colliders.push(o);
        o.geometry.computeBoundsTree();
      }
    }
    const m = o.name.match(/^CAM_(\w+?)(_Target)?$/);
    if (m) {
      camPts[m[1]] = camPts[m[1]] || {};
      camPts[m[1]][m[2] ? "tgt" : "pos"] = o.getWorldPosition(
        new THREE.Vector3(),
      );
    }
    if (o.name.startsWith("HOTSPOT_")) {
      const el = document.createElement("button");
      el.className = "tag";
      const sp = document.createElement("span");
      sp.textContent = o.userData.judul || o.name.slice(8);
      el.append(sp);
      el.setAttribute("aria-label", sp.textContent);
      tagsEl.append(el);
      const h = {
        obj: o,
        kode: o.name.slice(8),
        el,
        pos: o.getWorldPosition(new THREE.Vector3()),
      };
      el.addEventListener("click", () => selectRoom(h, true));
      hotspots.push(h);
    }
    if (
      o.name.startsWith("PINTU_") &&
      o.userData.sudut_buka_deg !== undefined
    ) {
      const a = THREE.MathUtils.degToRad(o.userData.sudut_buka_deg);
      // pintu utama tersimpan tertutup (0°): bukanya +80° ke dalam rumah
      const d =
        a > 0
          ? { open: o.rotation.y, closed: o.rotation.y - a }
          : {
              open: o.rotation.y + THREE.MathUtils.degToRad(80),
              closed: o.rotation.y,
            };
      doors.push({ obj: o, ...d, goal: d.open });
    }
  });
  const grab = (mt) => ({
    map: mt.map,
    normal: mt.normalMap,
    rough: mt.roughnessMap,
  });
  Object.assign(tex, {
    asli: grab(M.Lantai_Granit),
    kayu: grab(M.Kayu_Louver),
    keramik: grab(M.Keramik_Abu),
  });
  paket = createPaket({
    scene,
    model,
    colliders,
    onMaterial: capBackFaces,
    textures: { oak: M.Kayu_Louver, dark: M.Kayu_Pintu, linen: M.Kain_Gorden },
  });
  // model sofa realistis untuk paket Home Theater (dimuat belakangan agar halaman cepat terbuka)
  new GLTFLoader().load(
    "../rumah-1/models/GlamVelvetSofa.gltf.json",
    (g) => {
      const s = g.scene;
      const lights = [];
      s.traverse((o) => {
        if (o.isLight) lights.push(o);
        if (o.isMesh) {
          o.castShadow = o.receiveShadow = true;
        }
      });
      lights.forEach((l) => l.parent.remove(l));
      paket.setAsset("sofa", s);
    },
    undefined,
    (e) => console.warn("model sofa gagal dimuat", e),
  );
  buildLamps();
  buildUI();
  // lingkungan perumahan (dibangun di browser, low-poly) diproses dengan modul lingkungan Rumah A
  const envRoot = buildLingkungan(M);
  envRoot.add(buildKembar(model, M)); // unit kanan rumah kopel (fasad cermin, tanpa isi)
  loadLingkungan({
    scene,
    root: envRoot,
    home: new THREE.Vector3(3, 0, 0),
    walkables,
    colliders: envColliders,
    onSampingMaterial: capBackFaces,
  })
    .ready.then((e) => {
      env = e;
      setEnv($("tEnv").getAttribute("aria-pressed") === "true");
      updateLamps();
      env.setClip(mode === "dollhouse" ? [cutPlane] : null);
    })
    .catch((err) => console.warn("lingkungan gagal dimuat", err));
  const c = camPts.Eksterior;
  camera.position.copy(c.pos);
  controls.target.copy(c.tgt);
  setAtap(false);
  setEnv(true);
  selectRoom(hotspots.find((h) => h.kode === "RuangTamu") || hotspots[0]);
  loadEl.remove();
}
// dibangun setelah teks "Memuat model…" sempat tampil
requestAnimationFrame(() =>
  setTimeout(() => {
    try {
      onModel(buildRumah(M));
    } catch (err) {
      loadEl.textContent = "Model gagal dibangun.";
      console.error(err);
    }
  }),
);

// ---- label ruang
const v = new THREE.Vector3(),
  tagRay = new THREE.Raycaster();
let frame = 0;
function updateTags() {
  const w = stage.clientWidth,
    h = stage.clientHeight,
    check = frame++ % 8 === 0;
  const roofOpen = $("tAtap").getAttribute("aria-pressed") === "true";
  for (const t of hotspots) {
    const lt = t.obj.userData.lantai || 1;
    const p =
      mode === "dollhouse"
        ? v.set(t.pos.x, LV[lt].y + 0.7, t.pos.z)
        : v.copy(t.pos);
    const wp = p.clone();
    p.project(camera);
    if (mode === "dollhouse") t.hidden = lt !== lantai;
    else if (roofOpen && !inside)
      t.hidden = lt !== 2; // atap dibuka dari luar: yang terlihat lantai 2
    else if (check && model) {
      const d = camera.position.distanceTo(wp);
      tagRay.set(camera.position, wp.clone().sub(camera.position).normalize());
      tagRay.far = d - 0.3;
      const occ = env ? [model, env.root] : [model];
      t.hidden = !!tagRay
        .intersectObjects(occ, true)
        .find(
          (i) =>
            !i.object.material.transparent &&
            !i.object.material.userData.leaf &&
            isVisible(i.object),
        );
    }
    const show =
      p.z < 1 && !t.hidden && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
    t.el.style.display = show ? "" : "none";
    if (show) {
      t.el.style.left = ((p.x + 1) / 2) * w + "px";
      t.el.style.top = ((1 - p.y) / 2) * h + "px";
    }
  }
}

// kucing berjalan di bak tanaman taman gerbang, di kiri Rumah 3
const life = createKehidupan(scene, {
  kucing: { x0: -7.2, x1: -0.8, y: 0.35, z: -1.6 },
});
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  wind.uTime.value += dt;
  if (mode === "jalan") {
    if (model) moveWalker(dt);
    camera.position.y += (floorY + EYE - camera.position.y) * 0.25;
  } else controls.update();
  for (const d of doors) d.obj.rotation.y += (d.goal - d.obj.rotation.y) * 0.12;
  if (paket) paket.update(dt);
  life.update(dt, { dark: darkness(), camera, inside });
  checkInside();
  if (model) updateTags();
  if (hq && mode !== "dollhouse") composer.render();
  else renderer.render(scene, camera);
});
window.__viewer = {
  ao,
  scene,
  renderer,
  get env() {
    return env;
  },
  setSun,
  sun,
  life,
  get paket() {
    return paket;
  },
  selectByKode: (k) =>
    selectRoom(
      hotspots.find((h) => h.kode === k),
      true,
    ),
  setMode,
  camera,
  keys,
  yaw,
  applyLook,
  step: (n) => {
    for (let i = 0; i < n; i++) {
      moveWalker(0.05);
      model.updateMatrixWorld();
    }
  },
  get floorY() {
    return floorY;
  },
  get mode() {
    return mode;
  },
  setLantai,
  get model() {
    return model;
  },
  startWalk,
  setAtap,
};
