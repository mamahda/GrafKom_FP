import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createWalkControls } from './walk.js';
import { createEnvironment } from './environment.js';
import { createRoomFinishes, finishRooms } from './room-finishes.js';

const element = id => document.getElementById(id);
const viewport = element('viewport');
const status = element('status');
const statusMessage = status.querySelector('span');
const dock = element('dock');
const panelToggle = element('toggle-panel');
const roomLabels = element('room-labels');
const joystick = element('joystick');
const mobileLayout = window.matchMedia('(max-width: 700px)');
const touch = window.matchMedia('(pointer: coarse)');

panelToggle.addEventListener('click', () => {
  const closed = dock.classList.toggle('shut');
  element('side').inert = closed;
  panelToggle.setAttribute('aria-expanded', String(!closed));
  panelToggle.setAttribute('aria-label', closed ? 'Tampilkan panel' : 'Sembunyikan panel');
});

async function startTour() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (error) {
    statusMessage.textContent = 'Tur 3D memerlukan browser dengan WebGL aktif.';
    console.error(error);
    return;
  }

  try {
    const { scene: house } = await new GLTFLoader().loadAsync('./rumahB_v01.glb?v=fitur-tur');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#cedae3');
    scene.add(house);

    const ambient = new THREE.HemisphereLight('#f2f8ff', '#8b7963', 1.75);
    const sun = new THREE.DirectionalLight('#fff0dc', 2.5);
    sun.target.position.set(4.5, 1.8, -8);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: .5, far: 55 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = .022;
    sun.shadow.autoUpdate = false;
    scene.add(ambient, sun, sun.target);

    const lamps = [
      [4.1, 2.92, -6.37], [5.4, 2.95, -10.5],
      [4.15, 5.82, -9.2], [7.0, 5.82, -6.6],
    ].map(position => {
      const light = new THREE.PointLight('#ffe2be', 11, 5.4);
      light.position.set(...position);
      scene.add(light);
      return light;
    });
    const fill = new THREE.PointLight('#fff4e5', 10, 7);
    scene.add(fill);

    const roofs = [];
    house.traverse(object => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      object.castShadow = materials.every(material => !material.transparent);
      object.receiveShadow = true;
      if (/^(ATAP_|LUAR_(Panel|Rangka|Palang)Kanopi|INT_(Panel|Rangka|Palang|Bresing|Soffit)TerasBelakang)/.test(object.name)) {
        roofs.push(object);
      }
    });
    house.updateMatrixWorld(true);
    const hinges = ['Kiri', 'Kanan'].map(side => house.getObjectByName(`PINTU_Engsel_${side}`));
    const finish = createRoomFinishes(house);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: '#a3aeb3' }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -.17;
    ground.receiveShadow = true;
    scene.add(ground);

    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Tampilan interaktif Rumah 2');
    canvas.setAttribute('aria-describedby', 'controls');
    viewport.append(canvas);

    const camera = new THREE.PerspectiveCamera(42, 1, .05, 220);
    const orbit = new OrbitControls(camera, canvas);
    orbit.minDistance = 1.2;
    orbit.maxDistance = 85;
    orbit.maxPolarAngle = Math.PI / 2 - .015;
    orbit.listenToKeyEvents(canvas);
    const walk = createWalkControls(camera, canvas, house, render, joystick);
    const updateEnvironment = createEnvironment(scene, render);
    const outside = {
      front: { position: [5.3, 3.4, 13.5], target: [4.5, 3.25, -4.1] },
      rear: { position: [16, 10, -20], target: [4.5, 2, -12.5] },
      aerial: { position: [18, 20, 14], target: [4.5, 1.7, -7.5] },
    };
    const exteriorHelp = element('controls').textContent;
    const modes = { exterior: element('exterior-mode'), plan: element('plan-mode'), interior: element('interior-mode') };
    const roomButtons = [...document.querySelectorAll('[data-room]')];
    const floorButtons = [...document.querySelectorAll('[data-floor]')];
    const switches = Object.fromEntries(['roof', 'door', 'labels', 'lights', 'neighbors', 'life', 'quality']
      .map(key => [key, element(`${key}-switch`)]));
    const finishSelect = element('finish-room');
    const finishFields = Object.fromEntries(['furniture', 'wall', 'floor']
      .map(key => [key, element(`finish-${key}`)]));
    const time = element('time-slider');
    const topCut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2.37);
    const bottomCut = new THREE.Plane(new THREE.Vector3(0, 1, 0), -3.34);
    const rooms = new Map();
    let mode = 'exterior';
    let floor = 1;
    let exteriorView = 'front';
    let activeRoom = 'RuangTamu';
    let orbiting = false;
    let visibleWidth = 0;
    let visibleHeight = 0;
    const projected = new THREE.Vector3();

    for (const button of roomButtons) {
      const id = button.dataset.room;
      const eye = house.getObjectByName(`TUR_${id}_Pos`);
      const look = house.getObjectByName(`TUR_${id}_Target`);
      if (!eye || !look) continue;
      const position = eye.getWorldPosition(new THREE.Vector3());
      const target = look.getWorldPosition(new THREE.Vector3());
      const label = document.createElement('button');
      label.type = 'button';
      label.textContent = button.textContent;
      label.addEventListener('click', () => selectRoom(id));
      roomLabels.append(label);
      rooms.set(id, { position: position.toArray(), target: target.toArray(),
        label, button, floor: position.y > 3.35 ? 2 : 1 });
      button.disabled = false;
      button.addEventListener('click', () => {
        selectRoom(id);
        showMode('interior');
      });
    }
    if (!rooms.has(activeRoom)) activeRoom = rooms.keys().next().value;

    function placeLabels() {
      if (roomLabels.hidden) return;
      for (const [id, room] of rooms) {
        projected.set(...room.position);
        projected.y = floor === 1 ? 1.0 : 4.1;
        projected.project(camera);
        const x = (projected.x + 1) * .5 * viewport.clientWidth;
        const y = (1 - projected.y) * .5 * viewport.clientHeight;
        room.label.hidden = room.floor !== floor || projected.z < -1 || projected.z > 1 ||
          x < 28 || y < 42 || x > visibleWidth - 28 || y > visibleHeight - 20;
        room.label.style.left = `${x}px`;
        room.label.style.top = `${y}px`;
        room.label.setAttribute('aria-pressed', String(id === activeRoom));
      }
    }

    function render() {
      if (mode === 'interior') {
        fill.position.copy(camera.position);
        fill.position.y += .45;
      }
      renderer.render(scene, camera);
      placeLabels();
    }

    function resize() {
      const { clientWidth: width, clientHeight: height } = viewport;
      if (!width || !height) return;
      const panelOpen = !dock.classList.contains('shut');
      visibleWidth = panelOpen && !mobileLayout.matches ? Math.max(1, dock.offsetLeft - 26) : width;
      visibleHeight = panelOpen && mobileLayout.matches ? Math.max(1, dock.offsetTop - 26) : height;
      camera.aspect = visibleWidth / visibleHeight;
      const halfFov = THREE.MathUtils.degToRad(mode === 'interior' ? 28 : 21);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfFov) / Math.min(1, camera.aspect)));
      if (panelOpen) camera.setViewOffset(visibleWidth, visibleHeight, 0, 0, width, height);
      else camera.clearViewOffset();
      renderer.setSize(width, height, false);
      render();
    }

    function setOrbitView(view) {
      camera.position.set(...view.position);
      orbit.target.set(...view.target);
      orbit.update();
    }

    function updateOutdoors() {
      updateEnvironment({
        visible: mode !== 'plan' && switches.neighbors.checked,
        animated: switches.life.checked,
        active: mode === 'exterior' && !orbiting,
      });
    }

    function updateLighting() {
      const hour = Number(time.value);
      const altitude = Math.sin(Math.PI * (hour - 6) / 12);
      const daylight = THREE.MathUtils.smoothstep(altitude, -.06, .38);
      const angle = Math.PI * (hour - 6) / 12;
      const target = sun.target.position;
      sun.position.set(target.x - 15 * Math.cos(angle), target.y + 4 + 16 * Math.max(0, altitude), target.z + 12);
      sun.color.set(daylight > .8 ? '#fff3e4' : '#ffc694');
      sun.intensity = 2.65 * daylight;
      ambient.intensity = .40 + 1.35 * daylight;
      ambient.color.set('#8398c8').lerp(new THREE.Color('#f2f8ff'), daylight);
      scene.background.set('#263348').lerp(new THREE.Color('#cedae3'), daylight);
      sun.castShadow = daylight > .10 && mode !== 'plan';
      sun.shadow.needsUpdate = true;
      for (const lamp of lamps) lamp.visible = switches.lights.checked && mode !== 'plan';
      fill.visible = switches.lights.checked && mode === 'interior';
      const minutes = Math.round(hour * 60);
      element('time-value').textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}.${String(minutes % 60).padStart(2, '0')}`;
    }

    function updateModeGeometry() {
      const plan = mode === 'plan';
      topCut.constant = floor === 1 ? 2.37 : 5.58;
      renderer.clippingPlanes = plan ? (floor === 1 ? [topCut] : [topCut, bottomCut]) : [];
      ground.visible = !plan;
      for (const roof of roofs) roof.visible = !plan && (!switches.roof.checked || mode === 'interior');
      switches.roof.disabled = mode !== 'exterior';
      roomLabels.hidden = !plan || !switches.labels.checked;
      joystick.hidden = mode !== 'interior' || !touch.matches;
      updateLighting();
      updateOutdoors();
    }

    function syncFinishControls() {
      const values = finish.get(finishSelect.value);
      for (const [key, input] of Object.entries(finishFields)) input.value = values[key];
    }

    function selectRoom(id) {
      if (!rooms.has(id)) return;
      activeRoom = id;
      for (const [roomId, room] of rooms) room.button.setAttribute('aria-pressed', String(roomId === id));
      const selected = rooms.get(id);
      element('walk-selected').textContent = `Jelajahi dari ${selected.button.textContent.toLowerCase()}`;
      element('walk-selected').hidden = selected.floor !== floor;
      if (Object.hasOwn(finishRooms, id)) {
        finishSelect.value = id;
        syncFinishControls();
      }
      render();
    }

    function setFloor(value) {
      floor = value;
      for (const button of floorButtons) button.setAttribute('aria-pressed', String(Number(button.dataset.floor) === floor));
      element('walk-selected').hidden = rooms.get(activeRoom)?.floor !== floor;
      const height = floor === 1 ? .26 : 3.35;
      setOrbitView({ position: [11.5, height + 13.3, 3.4], target: [4.55, height + .65, floor === 1 ? -9.93 : -8.9] });
      updateModeGeometry();
      resize();
    }

    function showMode(next) {
      mode = next;
      orbit.enabled = mode !== 'interior';
      if (mode !== 'interior') walk.stop();
      for (const [name, button] of Object.entries(modes)) {
        button.setAttribute('aria-pressed', String(name === mode));
        element(`${name}-views`).hidden = name !== mode;
      }
      element('controls').textContent = mode === 'interior'
        ? (touch.matches ? 'Gunakan joystick untuk berjalan. Seret tampilan untuk menoleh.'
                         : 'WASD atau tombol panah untuk berjalan. Shift untuk berlari. Seret untuk menoleh.')
        : mode === 'plan' ? 'Pilih lantai, lalu klik label untuk memilih ruangan.' : exteriorHelp;
      if (mode === 'plan') {
        setFloor(rooms.get(activeRoom)?.floor ?? floor);
        return;
      }
      updateModeGeometry();
      if (mode === 'interior') walk.start(rooms.get(activeRoom));
      else setOrbitView(outside[exteriorView]);
      resize();
    }

    function toggleDoors() {
      const position = camera.position;
      if (mode === 'interior' && position.x > 3.60 && position.x < 5.31 && position.z > -5.50 && position.z < -4.45) {
        switches.door.checked = !switches.door.checked;
        const message = element('door-message');
        message.textContent = 'Geser dari ambang pintu, lalu coba lagi.';
        message.hidden = false;
        return;
      }
      element('door-message').hidden = true;
      // Rotate both framed leaves into the living room, keeping the opening clear.
      hinges.forEach((hinge, i) => { hinge.rotation.y = switches.door.checked ? (i ? -1 : 1) * Math.PI / 2 : 0; });
      walk.refreshObstacles();
      sun.shadow.needsUpdate = true;
      render();
    }

    switches.door.addEventListener('change', toggleDoors);
    for (const key of ['roof', 'labels', 'lights', 'neighbors', 'life']) {
      switches[key].addEventListener('change', () => { updateModeGeometry(); render(); });
    }
    function updateQuality() {
      const high = switches.quality.checked;
      const size = high ? 2048 : 1024;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 2 : 1.35));
      if (sun.shadow.mapSize.x !== size) {
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(size, size);
      }
      sun.shadow.needsUpdate = true;
      resize();
    }
    switches.quality.addEventListener('change', updateQuality);
    time.addEventListener('input', () => { updateLighting(); render(); });

    for (const [id, room] of Object.entries(finishRooms)) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = room.name;
      finishSelect.append(option);
    }
    finishSelect.value = 'RuangTamu';
    syncFinishControls();
    finishSelect.addEventListener('change', syncFinishControls);
    for (const input of Object.values(finishFields)) {
      input.addEventListener('change', () => {
        const id = finishSelect.value;
        finish.set(id, Object.fromEntries(Object.entries(finishFields).map(([key, control]) => [key, control.value])));
        sun.shadow.needsUpdate = true;
        if (mode !== 'interior') {
          selectRoom(id);
          showMode('plan');
        } else if (id !== activeRoom) {
          selectRoom(id);
          showMode('interior');
        } else render();
      });
    }
    element('walk-finish-room').addEventListener('click', () => {
      selectRoom(finishSelect.value);
      showMode('interior');
    });
    element('walk-selected').addEventListener('click', () => showMode('interior'));
    for (const [name, button] of Object.entries(modes)) button.addEventListener('click', () => showMode(name));
    for (const id of Object.keys(outside)) {
      element(id).addEventListener('click', () => {
        exteriorView = id;
        for (const view of Object.keys(outside)) element(view).setAttribute('aria-pressed', String(view === id));
        showMode('exterior');
      });
      element(id).disabled = false;
    }
    for (const button of floorButtons) button.addEventListener('click', () => setFloor(Number(button.dataset.floor)));

    orbit.addEventListener('change', render);
    orbit.addEventListener('start', () => { orbiting = true; updateOutdoors(); });
    orbit.addEventListener('end', () => { orbiting = false; updateOutdoors(); });
    document.addEventListener('visibilitychange', updateOutdoors);
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', updateOutdoors);
    touch.addEventListener('change', updateModeGeometry);
    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(viewport);
    sizeObserver.observe(dock);
    panelToggle.addEventListener('click', resize);

    element('appearance').disabled = false;
    element('customization').disabled = false;
    switches.door.disabled = !hinges.every(Boolean);
    time.disabled = false;
    modes.exterior.disabled = false;
    modes.plan.disabled = false;
    modes.interior.disabled = !activeRoom;
    selectRoom(activeRoom);
    updateQuality();
    showMode('exterior');
    status.hidden = true;
  } catch (error) {
    renderer.dispose();
    statusMessage.textContent = 'Model gagal dimuat. Muat ulang halaman untuk mencoba kembali.';
    console.error(error);
  }
}

startTour();
