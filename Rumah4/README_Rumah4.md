# Rumah 4 — rumah mewah 2½ lantai, kavling 12 × 20 m

Data denah **DUMMY** (proyeksi dari 8 foto di `public/images/rumah-4/` dan data listing; bukan denah asli).

## Satu sumber data, dua keluaran
`public/models/rumah-4/denah.json` (ruang, bukaan, tangga, pagar kaca, kamera) dibaca oleh:

| Keluaran | Berkas | Cara |
|---|---|---|
| Viewer Three.js (prosedural) | `public/models/rumah-4/{index.html,rumah.js,lingkungan.js,tekstur.js}` | buka `/models/rumah-4/index.html` (tombol "tur virtual" di listing 4) |
| Blender (`bpy`) | `Rumah4/build_rumah4.py` → `rumah4_v01.blend`, `rumah4_v01.glb` | lihat di bawah |

```
blender --background --python Rumah4/build_rumah4.py -- public/models/rumah-4/denah.json Rumah4
```

Mengubah denah cukup di `denah.json`, lalu jalankan ulang script untuk Blender; viewer langsung ikut.

## Konvensi
Sama dengan Rumah A: 1 unit = 1 m, origin pojok depan-kiri kavling. Di Blender fasad menghadap -Y (denah `(x, d)` → Blender `(x, d, tinggi)`);
setelah ekspor glTF fasad menghadap +Z dan rumah memanjang ke -Z. Nama objek: `GRP_*`, `SWAP_Lantai_*`, `SWAP_Dinding_*`, `PLAFON_*`,
`PINTU_*` (origin di engsel, `sudut_buka_deg`), `KACA_*`, `KUSEN_*`, `HOTSPOT_*`, `CAM_*`, `LUAR_*`, `TANGGA_*`, `AMBANG_*`, `ATAP_*`.

## Cakupan Blender
Struktur (dinding ber-bukaan, lantai, plafon, tangga U, atap perisai, fasad travertine, gerbang, pagar kaca, teras/balkon), penanda ruang dan kamera.
Perabot detail, lampu, tekstur kanvas, dan lingkungan cluster hanya ada di viewer Three.js; model Blender dimaksudkan sebagai dasar modeling manual.
