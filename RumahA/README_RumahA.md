# Rumah A — Model 3D (Victoria Dream Home)

Model 3D Rumah A, dibuat dengan script Blender (bpy) sehingga bisa dibangun ulang
kapan saja setelah data denah diubah.

> **Status data:** ukuran ruang, letak bukaan, dan material adalah **DATA DUMMY**
> yang disusun dari foto dan standar rumah deret. Ganti dengan data asli dari mitra
> (denah/ukur ulang) di `layout_rumahA.py`, lalu jalankan ulang build.

## Isi folder

| File | Fungsi |
|---|---|
| `rumahA_v01.glb` | Model siap pakai untuk Three.js (`GLTFLoader`) |
| `rumahA_v01.blend` | File Blender (tekstur sudah di-pack), untuk diedit manual |
| `layout_rumahA.py` | **Sumber data**: kavling, ruang, dinding, pintu, jendela |
| `build_rumahA.py` | Membangun model dari layout → .blend + .glb |
| `tekstur_rumahA.py` | Membuat tekstur prosedural (keramik, kayu, genteng, dll.) |
| `denah_rumahA.py` | Menggambar denah 2D → `denah_rumahA.png` |
| `render_preview.py` | Render pratinjau (Cycles) untuk dokumentasi |
| `viewer/` | Halaman uji Three.js: mode Orbit / Dollhouse / Jalan, paket ruangan, buka atap, matahari, ganti warna & lantai |
| `renders/` | Gambar pratinjau |

## Data Rumah A

Dari mitra: LT 105 m², LB ±80 m², KT 2 + 1 (kaca), KM 1, gudang 1, SHM, listrik 2200 W, air PAM.

Asumsi (dummy):

- Kavling 7 × 15 m, garis sempadan 3,5 m (carport + taman depan), bangunan 7 × 11,5 m.
- 1 lantai, rumah deret: dinding kiri, kanan, belakang = dinding batas (tanpa jendela).
- Taman dalam (inner court) 3 × 2 m sebagai sumber cahaya untuk kamar tengah.
- Tinggi plafon 3,0 m, peil lantai +15 cm, dinding 15 cm, atap pelana genteng 25°.
- Pintu utama 90 cm, pintu kamar 80 cm, pintu KM 70 cm, ambang jendela 90 cm.
- Fasad menghadap utara (untuk simulasi matahari).

| Ruang | Ukuran | Luas |
|---|---|---|
| Ruang Tamu | 4,0 × 3,5 m | 14,0 m² |
| Ruang Keluarga | 4,0 × 3,5 m | 14,0 m² |
| Ruang Makan & Dapur | 4,0 × 2,5 m | 10,0 m² |
| Kamar Tidur Utama | 3,0 × 3,7 m | 11,1 m² |
| Kamar Tidur 2 | 3,0 × 3,3 m | 9,9 m² |
| Kamar Tidur 3 (Kaca) | 3,0 × 2,5 m | 7,5 m² |
| Kamar Mandi | 1,6 × 2,0 m | 3,2 m² |
| Gudang | 1,2 × 2,0 m | 2,4 m² |
| Taman Dalam (terbuka) | 3,0 × 2,0 m | 6,0 m² |
| Area Cuci & Jemur (terbuka) | 1,2 × 2,0 m | 2,4 m² |

## Konvensi tim (wajib sama untuk Rumah B dan C)

- **Skala:** 1 unit = 1 meter.
- **Origin:** pojok depan-kiri kavling, setinggi tanah.
- **Arah:** di Blender fasad menghadap **-Y** (tampak depan = Numpad 1).
  Setelah ekspor glTF (+Y up), fasad menghadap **+Z** dan rumah memanjang ke **-Z**.
- **Lampu tidak diekspor.** Semua pencahayaan diatur di Three.js.

### Penamaan objek

| Awalan | Arti | Dipakai di Three.js untuk |
|---|---|---|
| `GRP_*` | Grup: Struktur, Lantai, Plafon, Atap, Bukaan, Fixture, Furnitur, Luar, Lingkungan, Penanda | `getObjectByName('GRP_Atap').visible = false` (mode dollhouse) |
| `SWAP_Lantai_<Ruang>` | Lantai per ruang, material sendiri | ganti tekstur lantai |
| `SWAP_Dinding_<Ruang>` | Sisi dinding yang menghadap ruang itu, material sendiri | ganti warna cat per ruang |
| `SWAP_Dinding_Luar` | Cat fasad / dinding luar | ganti warna fasad |
| `PLAFON_<Ruang>` | Plafon satu sisi (menghadap bawah) | otomatis tak terlihat dari atas |
| `ATAP_*` | Genteng, kanopi, dinding gevel | disembunyikan saat "buka atap" |
| `PINTU_<Dinding>_<n>` | Daun pintu, **origin di engsel** | animasi buka/tutup: `rotation.y` |
| `FIX_*` | Perabot tetap: kitchen set, sanitair, AC, rak | — |
| `FURN_*` | Furnitur lepas (meja makan, kursi, mesin cuci) | diganti preset gaya |
| `HOTSPOT_<Ruang>` | Titik info ruang; `userData`: `judul`, `luas_m2`, `deskripsi` | label/pop-up ruang |
| `CAM_<Nama>` + `CAM_<Nama>_Target` | Posisi kamera & titik bidik | tombol kamera / fly-to |
| `LUAR_*`, `LINGKUNGAN_*` | Taman, carport, jalan, rumah tetangga | konteks, bisa disembunyikan |

Custom property Blender ikut terekspor sebagai `userData` (glTF *extras*).
Contoh: `SWAP_Lantai_RuangTamu.userData = { ruang: "Ruang Tamu", luas_m2: 14, ... }`.

### Contoh pemakaian di Three.js

```js
const gltf = await new GLTFLoader().loadAsync('rumahA_v01.glb');
scene.add(gltf.scene);

// mode dollhouse
gltf.scene.getObjectByName('GRP_Atap').visible = false;

// ganti warna dinding ruang tamu
gltf.scene.getObjectByName('SWAP_Dinding_RuangTamu').material.color.set('#C3CCB6');

// buka/tutup pintu (origin di engsel)
const pintu = gltf.scene.getObjectByName('PINTU_As3_2');
pintu.rotation.y -= THREE.MathUtils.degToRad(pintu.userData.sudut_buka_deg); // tutup

// kamera ke spot santai
const p = gltf.scene.getObjectByName('CAM_SpotSantai').getWorldPosition(new THREE.Vector3());
const t = gltf.scene.getObjectByName('CAM_SpotSantai_Target').getWorldPosition(new THREE.Vector3());
camera.position.copy(p); controls.target.copy(t);
```

## Mode kamera di viewer

| Mode | Cara kerja |
|---|---|
| **Orbit** | `OrbitControls` + tombol kamera dari penanda `CAM_*` |
| **Dollhouse** | Atap & plafon disembunyikan, lalu `renderer.clippingPlanes` memotong semua benda setinggi ±1,2 m dari lantai ("walls down" ala The Sims). Sisi dalam yang terpotong diwarnai gelap lewat `onBeforeCompile` (`gl_FrontFacing`). |
| **Jalan** | First person setinggi mata 1,6 m. Laptop: WASD/panah + seret mouse, Shift untuk lari. Ponsel: joystick virtual + geser layar. |

Tabrakan di mode Jalan **tidak memakai angka khusus Rumah A**, tapi membaca nama objek,
jadi otomatis bekerja di Rumah B dan C selama penamaannya sama:

- **Lantai yang bisa diinjak:** `SWAP_Lantai_*`, `LUAR_Carport/Teras/Taman*/AreaCuci/BatuPijak`, `LINGKUNGAN_Tanah/Jalan`.
  Tinggi kamera mengikuti lantai (raycast ke bawah), bisa naik undakan sampai ±45 cm.
- **Penghalang:** semua mesh lain (dinding, kusen, kaca, pintu, furnitur), kecuali `PLAFON_*`, atap, dan daun pohon.
  Dicek dengan 12 raycast (tengah + dua bahu × 4 ketinggian) lalu gerakan digeser sejajar dinding (*wall sliding*).
- Pintu tertutup menghalangi, pintu terbuka bisa dilewati. Pintu utama ikut terbuka dengan tombol "Pintu terbuka".

## Paket ruangan (`viewer/paket.js`)

Pilih ruang dalam → pilih paket (**Ruang Kerja**, **Home Theater**, **Gaming Room**) → furnitur
dipasang otomatis beserta alasan penempatannya. Paket tidak memakai koordinat tetap, jadi bisa
dipakai di Rumah B/C selama konvensi nama sama.

Cara kerjanya:

1. **Analisis ruang** (`analyze`): batas bersih dicari dengan raycast setinggi 2,8 m ke 4 arah
   (dibatasi kotak `SWAP_Lantai_<Ruang>`). Tiap dinding disampel per 5 cm dan diklasifikasi:
   `solid`, `window` (kena `KACA`/`KUSEN` di 1,5 m), `door` (kosong di 0,5 m), `glassdoor`, `open` (tanpa dinding).
2. **Grid okupansi 5 cm**: zona ayun pintu & jalur masuk = *keepout*, perabot yang sudah ada (`FIX_`/`FURN_`) = *solid*.
3. **Solver**: tiap barang punya kandidat posisi (menempel dinding, atau menghadap barang lain seperti sofa ke TV),
   lalu dinilai dengan aturan:
   - Meja kerja: cahaya dari samping, tidak membelakangi pintu, tidak tepat di depan jendela.
   - TV: dinding tanpa jendela, tidak ada jendela di belakang penonton; ukuran TV (55/43/32") mengikuti jarak pandang.
   - Sofa: jarak pandang ideal ±2,4 m; menempel dinding atau sisakan jalur ≥ 60 cm.
   - Meja gaming: dinding tanpa jendela; rak di belakang kursi (latar video call/streaming).
4. **Fallback**: kalau tidak muat, ukuran diturunkan (meja 120 → 100 → 80 cm, sofa 3 → 2 dudukan → loveseat),
   kalau tetap tidak muat dilaporkan "tidak dipasang" beserta alasannya.
5. Lampu per paket (lampu meja, lampu berdiri, cahaya TV, LED magenta/cyan) dan animasi muncul.
   Furnitur paket ikut jadi penghalang di mode Jalan dan **tidak** ikut terpotong di mode Dollhouse.

Furnitur masih low-poly buatan sendiri (`F.meja`, `F.sofa`, dst.). Untuk mengganti dengan model
Kenney/Quaternius (CC0), ganti isi fungsi builder dengan `GLTFLoader` dan skalakan ke ukuran yang sama.

## Cara build ulang

```bash
pip install bpy          # modul Blender untuk Python (versi Python harus cocok)
python tekstur_rumahA.py textures
python build_rumahA.py . out
python denah_rumahA.py . denah_rumahA.png
```

Atau dengan Blender terpasang:
`blender --background --python build_rumahA.py -- . out`

## Statistik model

- ±4.100 segitiga, 75 objek mesh, 6 daun pintu, GLB ±1,4 MB (tekstur JPEG 512–1024 px).
- 19 material memakai normal map (keramik, paving, genteng, kayu, rumput, dll.).

## Yang masih perlu diganti / ditambah

1. Denah asli dari mitra → ubah angka di `layout_rumahA.py`.
2. Tekstur prosedural → tekstur PBR CC0 (ambientCG / Poly Haven), nama file sama di `textures/`.
3. Furnitur kotak → model low-poly (catat sumber & lisensi di README proyek).
4. Arah fasad asli untuk simulasi matahari.

## Catatan penggunaan AI

Script generator, data dummy, dan tekstur prosedural disusun dengan bantuan
**Claude (Anthropic)**. Cantumkan ini di laporan sesuai ketentuan FP.
