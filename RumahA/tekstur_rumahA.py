"""
Generator tekstur prosedural untuk Rumah A (tanpa unduhan).
Setiap tekstur berisi tepat satu "periode" yang bisa diulang (seamless).
Output: textures/<nama>_albedo.jpg dan (bila ada) textures/<nama>_normal.jpg

Catatan: tekstur ini placeholder yang rapi. Untuk hasil lebih realistis,
ganti dengan tekstur PBR CC0 dari ambientCG / Poly Haven dengan nama file sama.
"""
import os
import sys
import numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else "textures"
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def tileable_noise(n, scale, octaves=4, seed=0):
    """value noise yang seamless (berbasis FFT-filtered white noise)"""
    r = np.random.default_rng(seed)
    acc = np.zeros((n, n))
    amp = 1.0
    for o in range(octaves):
        w = r.standard_normal((n, n))
        f = np.fft.fft2(w)
        fy = np.fft.fftfreq(n)[:, None]
        fx = np.fft.fftfreq(n)[None, :]
        cutoff = scale * (2 ** o) / n
        filt = np.exp(-(fx ** 2 + fy ** 2) / (2 * cutoff ** 2))
        layer = np.real(np.fft.ifft2(f * filt))
        layer = (layer - layer.mean()) / (layer.std() + 1e-9)
        acc += amp * layer
        amp *= 0.5
    acc = (acc - acc.min()) / (acc.max() - acc.min())
    return acc


def save(name, rgb, height=None, strength=2.0):
    rgb = np.clip(rgb, 0, 1)
    Image.fromarray((rgb * 255).astype(np.uint8)).save(f"{OUT}/{name}_albedo.jpg", quality=90)
    if height is not None:
        gy, gx = np.gradient(height)
        # gradient seamless: pakai roll agar tepi menyambung
        gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
        gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
        nx, ny, nz = -gx * strength, gy * strength, np.ones_like(height)
        l = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
        nrm = np.stack([nx / l, ny / l, nz / l], -1) * 0.5 + 0.5
        Image.fromarray((nrm * 255).astype(np.uint8)).save(f"{OUT}/{name}_normal.jpg", quality=92)
    print("ok", name)


def grid_tiles(n, tiles, grout_px, base, var=0.03, noise_amt=0.04, seed=1, grout_col=(0.78, 0.77, 0.74)):
    """ubin persegi tiles x tiles dalam satu periode"""
    y, x = np.mgrid[0:n, 0:n]
    cell = n // tiles
    gx = (x % cell) < grout_px
    gy = (y % cell) < grout_px
    grout = gx | gy
    r = np.random.default_rng(seed)
    idx = (y // cell) * tiles + (x // cell)
    offs = r.normal(0, var, tiles * tiles)[idx]
    nz = tileable_noise(n, 6, seed=seed) * noise_amt
    col = np.array(base)[None, None, :] + offs[..., None] + nz[..., None]
    col[grout] = grout_col
    h = np.where(grout, 0.0, 1.0)
    # sedikit bevel pada tepi ubin
    h = np.clip(h + 0 * nz, 0, 1)
    return col, h.astype(float)


N = 1024

# 1. Keramik lantai 40x40 putih (periode 0.8 m = 2x2 ubin) — sesuai foto
col, h = grid_tiles(N, 2, 4, (0.93, 0.92, 0.90), var=0.012, noise_amt=0.035, seed=1)
marble = tileable_noise(N, 3, octaves=5, seed=11)
veins = np.abs(np.sin(marble * 18)) ** 16 * 0.025
col -= veins[..., None]
save("keramik40_putih", col, h, 3)

# 2. Keramik KM 20x20 abu (periode 0.4 m = 2x2)
col, h = grid_tiles(512, 2, 4, (0.62, 0.63, 0.64), var=0.02, noise_amt=0.06, seed=2,
                    grout_col=(0.45, 0.45, 0.45))
save("keramik20_abu", col, h, 3)

# 3. Keramik dinding KM 25x40 putih (periode 0.5 x 0.8 -> dibuat persegi 2x2 ubin 25x25)
col, h = grid_tiles(512, 2, 3, (0.95, 0.96, 0.97), var=0.008, noise_amt=0.02, seed=3,
                    grout_col=(0.82, 0.83, 0.84))
save("keramik_dinding_km", col, h, 2)

# 4. Paving carport motif (periode 0.9 m = 3x3 batu 30x30, warna bervariasi)
y, x = np.mgrid[0:768, 0:768]
cell = 256
r = np.random.default_rng(4)
palette = np.array([[0.55, 0.50, 0.44], [0.62, 0.56, 0.48], [0.48, 0.44, 0.40], [0.66, 0.60, 0.52]])
idx = (y // cell) * 3 + (x // cell)
col = palette[r.integers(0, 4, 9)][idx]
# motif lingkaran di tengah tiap batu (mirip paving dekoratif di foto)
cx = (x % cell) - cell / 2
cy = (y % cell) - cell / 2
ring = np.abs(np.sqrt(cx ** 2 + cy ** 2) - 70) < 6
col[ring] *= 0.85
col += tileable_noise(768, 10, seed=4)[..., None] * 0.08 - 0.04
grout = ((x % cell) < 5) | ((y % cell) < 5)
col[grout] = (0.35, 0.33, 0.31)
h = np.where(grout, 0, 1.0) - ring * 0.2
save("paving_carport", col, h.astype(float), 3)

# 5. Rumput (periode 2 m)
n1 = tileable_noise(N, 40, octaves=5, seed=5)
n2 = tileable_noise(N, 8, octaves=3, seed=55)
col = np.stack([0.20 + 0.12 * n1, 0.42 + 0.18 * n1 + 0.08 * n2, 0.12 + 0.06 * n1], -1)
save("rumput", col, n1 * 0.5, 2)

# 6. Tanah taman (periode 2 m)
n1 = tileable_noise(512, 30, octaves=5, seed=6)
col = np.stack([0.30 + 0.12 * n1, 0.22 + 0.09 * n1, 0.15 + 0.06 * n1], -1)
save("tanah", col, n1, 2)

# 7. Kayu pintu (serat vertikal, periode 1 m)
y, x = np.mgrid[0:N, 0:N]
warp = tileable_noise(N, 4, seed=7)
grain = np.sin((x / N * 2 * np.pi * 14) + warp * 8) * 0.5 + 0.5
fine = tileable_noise(N, 60, octaves=2, seed=77)
t = grain * 0.7 + fine * 0.3
col = np.stack([0.42 + 0.12 * t, 0.25 + 0.08 * t, 0.13 + 0.05 * t], -1)
save("kayu_pintu", col, t * 0.4, 1.5)

# 8. Kayu louver fasad (bilah horizontal, periode 1 m -> 8 bilah)
bil = ((y % (N // 8)) < 10)
t2 = np.sin((y / N * 2 * np.pi * 30) + warp * 6) * 0.5 + 0.5
col = np.stack([0.33 + 0.08 * t2, 0.22 + 0.05 * t2, 0.15 + 0.03 * t2], -1)
col[bil] *= 0.45
save("kayu_louver", col, np.where(bil, 0, 1.0), 4)

# 9. Genteng beton abu tua (periode 1 m: 3 baris x 3 kolom)
y, x = np.mgrid[0:768, 0:768]
row = 256
rowi = y // row
shift = (rowi % 2) * 128
cellx = (x + shift) % 256
v = (y % row) / row
h = v * 0.8 + 0.2  # tiap baris melandai (efek tumpang)
h[cellx < 6] = 0.1
col = np.stack([0.30 + 0.05 * v, 0.31 + 0.05 * v, 0.33 + 0.05 * v], -1)
col += tileable_noise(768, 20, seed=9)[..., None] * 0.06 - 0.03
col[cellx < 6] *= 0.6
save("genteng", col, h, 6)

# 10. Atap metal gelombang (periode 0.5 m, alur searah kemiringan)
y, x = np.mgrid[0:512, 0:512]
wave = np.sin(x / 512 * 2 * np.pi * 6) * 0.5 + 0.5
col = np.stack([0.36 + 0.08 * wave] * 3, -1) * np.array([1, 1.02, 1.06])
save("atap_metal", col, wave, 8)

# 11. Aspal (periode 4 m)
n1 = tileable_noise(512, 80, octaves=4, seed=10)
col = np.stack([0.20 + 0.08 * n1] * 3, -1)
save("aspal", col, n1, 1)

# 12. Batu pijak / beton (periode 1 m)
n1 = tileable_noise(512, 25, octaves=5, seed=12)
col = np.stack([0.66 + 0.1 * n1, 0.65 + 0.1 * n1, 0.62 + 0.1 * n1], -1)
save("beton", col, n1, 1)
