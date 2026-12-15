import { Box3, MathUtils, Vector3 } from 'three';

const keyDirections = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const walkable = /^(SWAP_Lantai_|TANGGA_Anak_|LUAR_(Kavling|Carport|PolaCarport|Teras|JalurMasuk)$|AMBANG_Teras$|INT_LantaiTerasBelakang$)/;
const decoration = /^(INT_(NatLantai|KeramikTerasBelakang)|LUAR_Tanaman_)/;
const radius = 0.17;
const stepUp = 0.24;
const stepDown = 0.30;

export function createWalkControls(camera, canvas, house, render, joystick) {
  const floors = [];
  const obstacles = [];
  house.traverse(object => {
    if (!object.isMesh || decoration.test(object.name)) return;
    const bounds = new Box3().setFromObject(object);
    if (walkable.test(object.name)) floors.push(bounds);
    else obstacles.push({ object, bounds });
  });

  const keys = new Set();
  let enabled = false;
  let frame;
  let lastTime;
  let floor;
  let eyeHeight;
  let drag;
  let running = false;
  let joystickPointer;
  let joystickX = 0;
  let joystickY = 0;

  function floorAt(x, z, ceiling) {
    let highest = -Infinity;
    for (const { min, max } of floors) {
      if (x >= min.x && x <= max.x && z >= min.z && z <= max.z && max.y <= ceiling) {
        highest = Math.max(highest, max.y);
      }
    }
    return highest;
  }

  function tryStep(dx, dz) {
    if (!Number.isFinite(floor)) return false;
    const x = camera.position.x + dx;
    const z = camera.position.z + dz;
    const nextFloor = floorAt(x, z, floor + stepUp);
    if (nextFloor < floor - stepDown) return false;
    const height = nextFloor + eyeHeight;
    for (const { object, bounds: { min, max } } of obstacles) {
      if (!object.visible) continue;
      if (max.y <= nextFloor + 0.055 || min.y >= height + 0.09) continue;
      const gapX = x - MathUtils.clamp(x, min.x, max.x);
      const gapZ = z - MathUtils.clamp(z, min.z, max.z);
      if (gapX * gapX + gapZ * gapZ < radius * radius) return false;
    }
    floor = nextFloor;
    camera.position.set(x, height, z);
    return true;
  }

  function tick(time) {
    const dt = Math.min((time - (lastTime ?? time)) / 1000, 0.045);
    lastTime = time;
    let side = joystickX;
    let forward = joystickY;
    for (const key of keys) {
      const [x, z] = keyDirections[key];
      side += x;
      forward += z;
    }
    const length = Math.hypot(side, forward);
    if (length && dt) {
      const speed = (running ? 2.85 : 1.65) * dt / Math.max(1, length);
      const yaw = camera.rotation.y;
      const dx = (side * Math.cos(yaw) - forward * Math.sin(yaw)) * speed;
      const dz = (-side * Math.sin(yaw) - forward * Math.cos(yaw)) * speed;
      if (!tryStep(dx, dz)) {
        if (dx) tryStep(dx, 0);
        if (dz) tryStep(0, dz);
      }
      render();
    }
    frame = requestAnimationFrame(tick);
  }

  function clearKeys() {
    keys.clear();
    running = false;
    joystickPointer = undefined;
    joystickX = joystickY = 0;
    if (joystick) joystick.firstElementChild.style.transform = '';
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    lastTime = undefined;
  }

  canvas.addEventListener('keydown', event => {
    if (enabled && event.key === 'Shift') running = true;
    if (!enabled || !Object.hasOwn(keyDirections, event.code) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    running = event.shiftKey ?? running;
    keys.add(event.code);
    if (frame === undefined) frame = requestAnimationFrame(tick);
  });
  canvas.addEventListener('keyup', event => {
    if (event.key === 'Shift') running = false;
    keys.delete(event.code);
    if (!keys.size && joystickPointer === undefined) clearKeys();
  });
  canvas.addEventListener('blur', clearKeys);
  window.addEventListener('blur', clearKeys);

  canvas.addEventListener('pointerdown', event => {
    if (!enabled || event.button !== 0 || drag) return;
    canvas.focus({ preventScroll: true });
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const { rotation } = camera;
    rotation.y -= (event.clientX - drag.x) * 0.004;
    rotation.x = MathUtils.clamp(rotation.x - (event.clientY - drag.y) * 0.004, -1.25, 1.25);
    drag.x = event.clientX;
    drag.y = event.clientY;
    render();
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });

  if (joystick) {
    function moveJoystick(event) {
      if (event.pointerId !== joystickPointer) return;
      const rect = joystick.getBoundingClientRect();
      const x = (event.clientX - rect.left - rect.width / 2) / (rect.width / 2);
      const y = (event.clientY - rect.top - rect.height / 2) / (rect.height / 2);
      const limit = Math.max(1, Math.hypot(x, y));
      joystickX = x / limit;
      joystickY = -y / limit;
      joystick.firstElementChild.style.transform = `translate(${joystickX * 30}px, ${-joystickY * 30}px)`;
    }

    joystick.addEventListener('pointerdown', event => {
      if (!enabled || joystickPointer !== undefined) return;
      event.preventDefault();
      joystickPointer = event.pointerId;
      joystick.setPointerCapture(event.pointerId);
      moveJoystick(event);
      if (frame === undefined) frame = requestAnimationFrame(tick);
    });
    joystick.addEventListener('pointermove', moveJoystick);
    joystick.addEventListener('lostpointercapture', event => {
      if (event.pointerId !== joystickPointer) return;
      clearKeys();
    });
  }

  return {
    refreshObstacles() {
      house.updateMatrixWorld(true);
      for (const { object, bounds } of obstacles) bounds.setFromObject(object);
    },
    start(view) {
      clearKeys();
      enabled = true;
      drag = undefined;
      camera.position.set(...view.position);
      camera.rotation.order = 'YXZ';
      camera.lookAt(new Vector3(...view.target));
      floor = floorAt(camera.position.x, camera.position.z, camera.position.y - 0.6);
      eyeHeight = camera.position.y - floor;
      canvas.focus({ preventScroll: true });
    },
    stop() {
      clearKeys();
      enabled = false;
      drag = undefined;
    },
  };
}
