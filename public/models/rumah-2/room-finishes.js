import * as THREE from 'three';

// Bounds are in exported metres. Wall accents use solid faces without window openings.
export const finishRooms = {
  RuangTamu: { name: 'Ruang tamu', floor: 1, bounds: [.53, 5.93, 4.73, 7.64], wall: 'right', remove: /^INT_(MejaKopi|KakiMejaKopi)/ },
  RuangMakan: { name: 'Ruang makan', floor: 1, bounds: [.53, 4.80, 7.64, 10.65], wall: 'left', remove: /^INT_(KakiKursi|KursiMakan|SandaranKursi)/ },
  KamarUtama: { name: 'Kamar utama', floor: 2, bounds: [5.96, 8.47, 4.73, 8.14], wall: 'right', remove: /^INT_(Lemari|PeganganLemari)/ },
  KamarDepan: { name: 'Kamar depan', floor: 2, bounds: [.53, 3.36, 4.73, 8.14], wall: 'left', remove: /^INT_(Lemari|PeganganLemari)/ },
  KamarBelakang: { name: 'Kamar belakang', floor: 2, bounds: [.53, 3.36, 9.64, 13.07], wall: 'left', remove: /^INT_(Lemari|PeganganLemari)/ },
};

const wallColors = { warm: '#ded1b9', sage: '#b2beaa' };

function surfaceTexture(wood) {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const row = Math.floor(y / 24);
    const seam = wood ? y % 24 < 2 || (x + row * 43) % 128 < 2 : x < 2 || y < 2;
    const noise = Math.sin(x * .045 + Math.sin(y * .6) * 1.7) + Math.sin(y * .87);
    const tone = seam ? .72 : .96 + noise * (wood ? .031 : .009);
    const base = wood ? [176, 132, 88] : [209, 198, 171];
    pixels.set([...base.map(value => Math.round(value * tone)), 255], i * 4);
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function createRoomFinishes(house) {
  const pack = new Map();
  const center = new THREE.Vector3();
  const bounds = new THREE.Box3();
  const floorMaterials = {
    cream: new THREE.MeshStandardMaterial({ map: surfaceTexture(false), roughness: .73 }),
    wood: new THREE.MeshStandardMaterial({ map: surfaceTexture(true), roughness: .63 }),
  };

  for (const [id, room] of Object.entries(finishRooms)) {
    const [x0, x1, y0, y1] = room.bounds;
    const height = room.floor === 1 ? .26 : 3.35;
    const decor = [];
    house.traverse(object => {
      if (!object.isMesh || !room.remove.test(object.name)) return;
      bounds.setFromObject(object).getCenter(center);
      if (center.x >= x0 && center.x <= x1 && -center.z >= y0 && -center.z <= y1 &&
          center.y >= height && center.y < height + 2.6) {
        // Keep the rear pair of chairs in the open dining layout.
        if (id !== 'RuangMakan' || -center.z < 8.5) decor.push(object);
      }
    });

    const slab = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), floorMaterials.cream);
    slab.position.set((x0 + x1) / 2, height + .004, -(y0 + y1) / 2);
    slab.rotation.x = -Math.PI / 2;
    const uv = slab.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / .55, uv.getY(i) * (y1 - y0) / .55);
    slab.receiveShadow = true;
    slab.visible = false;

    const ceiling = room.floor === 1 ? 3.17 : 6.05;
    const accent = new THREE.Mesh(
      new THREE.PlaneGeometry(y1 - y0, ceiling - height),
      new THREE.MeshStandardMaterial({ roughness: .82 }),
    );
    const right = room.wall === 'right';
    accent.rotation.y = right ? -Math.PI / 2 : Math.PI / 2;
    accent.position.set(right ? x1 - .004 : x0 + .004, (height + ceiling) / 2, -(y0 + y1) / 2);
    accent.receiveShadow = true;
    accent.visible = false;
    // These finish surfaces are visual only; existing walls and slabs handle collision.
    house.parent.add(slab, accent);
    pack.set(id, { slab, accent, decor, values: { furniture: 'original', wall: 'original', floor: 'original' } });
  }

  return {
    get(id) { return pack.get(id).values; },
    set(id, values) {
      const room = pack.get(id);
      const { slab, accent, decor } = room;
      room.values = values;
      slab.visible = values.floor !== 'original';
      if (slab.visible) slab.material = floorMaterials[values.floor];
      accent.visible = values.wall !== 'original';
      if (accent.visible) accent.material.color.set(wallColors[values.wall]);
      for (const object of decor) object.visible = values.furniture === 'original';
    },
  };
}
