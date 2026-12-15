import * as THREE from 'three';

export function createEnvironment(scene, render) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial();
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  const staticParts = [];
  const people = [];
  const cars = [];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  let phase = 0;

  function part(parts, x, y, z, w, h, d, tint, tilt = 0) {
    parts.push({ position: [x, y, z], size: [w, h, d], tint, tilt });
  }

  // Warm white to the left and mint to the right are visible in listing photo 01.
  for (const [x, wall] of [[-3.95, '#ded8cb'], [12.95, '#a8c8b8']]) {
    part(staticParts, x, 2.56, -8.00, 7.65, 5.12, 7.45, wall);
    part(staticParts, x, 5.12, -8.00, 7.91, .16, 7.78, '#f1eadc');
    part(staticParts, x, 5.42, -6.06, 7.92, .13, 4.13, '#6d5045', .15);
    part(staticParts, x, 5.42, -9.94, 7.92, .13, 4.13, '#6d5045', -.15);
    for (const offset of [-1.9, 1.05]) {
      part(staticParts, x + offset, 3.90, -4.23, 1.54, 1.19, .09, '#f0eadc');
      part(staticParts, x + offset, 3.90, -4.17, 1.31, .99, .04, '#667b7e');
    }
    part(staticParts, x, .055, -1.75, 7.55, .10, 3.80, '#8d9b74');
    part(staticParts, x + 1.8, .09, -1.75, 2.9, .08, 3.80, '#a3a49b');
  }
  part(staticParts, 4.5, -.09, 4.16, 43, .10, 6.80, '#777b77');
  part(staticParts, 4.5, -.03, .76, 43, .11, .52, '#b8b4a5');
  part(staticParts, 4.5, -.03, 7.55, 43, .11, .51, '#b8b4a5');

  part(cars, 0, .40, 4.45, 3.45, .47, 1.42, '#657b82');
  part(cars, -.15, .76, 4.45, 1.73, .35, 1.22, '#8a9a9a');
  for (const x of [-1.05, 1.03]) {
    for (const z of [3.82, 5.08]) part(cars, x, .20, z, .42, .40, .22, '#2d3436');
  }
  part(people, 0, 1.04, 1.05, .31, .53, .22, '#ac7959');
  part(people, 0, 1.46, 1.05, .22, .25, .20, '#9f7456');
  part(people, 0, .43, .99, .13, .74, .11, '#4f5961');
  part(people, 0, .43, 1.11, .13, .74, .11, '#4f5961');

  function batch(parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    parts.forEach(({ position, size, tint, tilt }, i) => {
      transform.position.set(...position);
      transform.scale.set(...size);
      transform.rotation.set(tilt, 0, 0);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      mesh.setColorAt(i, color.set(tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    return mesh;
  }

  const neighborhood = batch(staticParts);
  neighborhood.receiveShadow = true;
  const car = batch(cars);
  const resident = batch(people);

  function updateMotion() {
    car.position.x = -11 + (8.6 + phase * 1.22) % 29;
    resident.position.x = -3 + (3.4 + phase * .38) % 16;
  }

  return function updateEnvironment({ visible, animated, active }) {
    neighborhood.visible = visible;
    car.visible = resident.visible = visible && animated;
    const run = car.visible && active && !document.hidden && !reducedMotion.matches;
    if (run && timer === undefined) {
      timer = setInterval(() => {
        phase += .12;
        updateMotion();
        render();
      }, 120);
    }
    if (!run && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
    updateMotion();
  };
}
