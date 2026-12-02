"""
Victoria Dream Home — generator model 3D Rumah A (Blender / bpy).

Jalankan:
    blender --background --python build_rumahA.py -- <folder_proyek> <folder_output>
atau (dengan modul bpy):
    python build_rumahA.py <folder_proyek> <folder_output>

Hasil:
    rumahA_v01.blend  (tekstur di-pack, bisa langsung dibuka & diedit di Blender)
    rumahA_v01.glb    (siap di-load Three.js GLTFLoader)

Semua ukuran berasal dari layout_rumahA.py (DATA DUMMY).
"""
import math
import os
import sys

import bpy  # bpy harus di-import sebelum bmesh/mathutils
import bmesh
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
PROJ = os.path.abspath(argv[0] if len(argv) > 0 else ".")
OUT = os.path.abspath(argv[1] if len(argv) > 1 else PROJ)
sys.path.insert(0, PROJ)
import layout_rumahA as L  # noqa: E402

TEX = os.path.join(PROJ, "textures")
T = L.TEBAL_DINDING
PEIL = L.PEIL_LANTAI
H = L.TINGGI_DINDING
Z_PLAFON = PEIL + L.TINGGI_PLAFON
TAN = math.tan(math.radians(L.KEMIRINGAN_ATAP))
Y_RIDGE = (L.BANGUNAN["y0"] + L.BANGUNAN["y1"]) / 2          # 9.25
Z_RIDGE = H + (L.BANGUNAN["y1"] - Y_RIDGE) * TAN              # ~6.08


def z_atap(y):
    """tinggi bidang bawah atap genteng pada posisi y"""
    return Z_RIDGE - abs(y - Y_RIDGE) * TAN


# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0


def srgb(h):
    """hex sRGB -> RGBA linear (Blender bekerja di ruang warna linear)"""
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, 1.0)


# ---------------------------------------------------------------- materials
# key: (warna_hex, roughness, metallic, tekstur, periode_uv_m, kuat_normal, alpha)
MAT_SPEC = {
    "Cat_Dinding_Dalam": ("#EEE8D6", 0.85, 0.0, None, 1.0, 0, 1),
    "Cat_Dinding_Luar":  ("#F3F2EE", 0.85, 0.0, None, 1.0, 0, 1),
    "Keramik40_Putih":   ("#FFFFFF", 0.12, 0.0, "keramik40_putih", 0.8, 0.6, 1),
    "Keramik20_Abu":     ("#FFFFFF", 0.35, 0.0, "keramik20_abu", 0.4, 0.6, 1),
    "Keramik_Dinding_KM": ("#FFFFFF", 0.10, 0.0, "keramik_dinding_km", 0.5, 0.4, 1),
    "Plafon":            ("#F7F7F5", 0.9, 0.0, None, 1.0, 0, 1),
    "Paving_Carport":    ("#FFFFFF", 0.8, 0.0, "paving_carport", 0.9, 1.0, 1),
    "Rumput":            ("#FFFFFF", 0.95, 0.0, "rumput", 2.0, 0.8, 1),
    "Tanah":             ("#FFFFFF", 0.95, 0.0, "tanah", 2.0, 0.8, 1),
    "Beton":             ("#FFFFFF", 0.85, 0.0, "beton", 1.0, 0.5, 1),
    "Aspal":             ("#FFFFFF", 0.9, 0.0, "aspal", 4.0, 0.5, 1),
    "Kayu_Pintu":        ("#FFFFFF", 0.45, 0.0, "kayu_pintu", 1.0, 0.4, 1),
    "Kayu_Louver":       ("#FFFFFF", 0.6, 0.0, "kayu_louver", 1.0, 0.6, 1),
    "Genteng":           ("#FFFFFF", 0.7, 0.0, "genteng", 1.0, 1.0, 1),
    "Atap_Metal":        ("#FFFFFF", 0.45, 0.6, "atap_metal", 0.5, 1.0, 1),
    "Kusen_Aluminium":   ("#ECECEA", 0.35, 0.4, None, 1.0, 0, 1),
    "Kaca":              ("#BFD9DE", 0.05, 0.0, None, 1.0, 0, 0.22),
    "Besi_Hitam":        ("#1C1C1C", 0.5, 0.7, None, 1.0, 0, 1),
    "Kabinet_HPL":       ("#E7DFCF", 0.5, 0.0, None, 1.0, 0, 1),
    "Countertop_Granit": ("#2B2B2D", 0.25, 0.0, None, 1.0, 0, 1),
    "Stainless":         ("#B9BBBD", 0.25, 1.0, None, 1.0, 0, 1),
    "Kaca_Hitam":        ("#101010", 0.1, 0.0, None, 1.0, 0, 1),
    "Sanitair_Putih":    ("#FAFAFA", 0.08, 0.0, None, 1.0, 0, 1),
    "Plastik_Putih":     ("#F2F2F0", 0.4, 0.0, None, 1.0, 0, 1),
    "Kain_Oranye":       ("#C8692E", 0.9, 0.0, None, 1.0, 0, 1),
    "Daun":              ("#3F6B2A", 0.8, 0.0, None, 1.0, 0, 1),
    "Daun_Tua":          ("#2E5320", 0.8, 0.0, None, 1.0, 0, 1),
    "Batang":            ("#5A4632", 0.9, 0.0, None, 1.0, 0, 1),
    "Tetangga":          ("#DAD7D0", 0.9, 0.0, None, 1.0, 0, 1),
    "Atap_Tetangga":     ("#6B5E57", 0.8, 0.0, None, 1.0, 0, 1),
}
_mats = {}


def material(name, key=None):
    """buat/ambil material. name = nama material di glTF (unik per objek SWAP)."""
    if name in _mats:
        return _mats[name]
    key = key or name
    col, rough, metal, tex, _period, nstr, alpha = MAT_SPEC[key]
    m = bpy.data.materials.new("MAT_" + name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = srgb(col)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if tex:
        img = bpy.data.images.load(os.path.join(TEX, tex + "_albedo.jpg"), check_existing=True)
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = img
        n.location = (-500, 250)
        nt.links.new(n.outputs["Color"], bsdf.inputs["Base Color"])
        npath = os.path.join(TEX, tex + "_normal.jpg")
        if nstr and os.path.exists(npath):
            nimg = bpy.data.images.load(npath, check_existing=True)
            nimg.colorspace_settings.name = "Non-Color"
            nn = nt.nodes.new("ShaderNodeTexImage")
            nn.image = nimg
            nn.location = (-700, -200)
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = nstr
            nm.location = (-300, -200)
            nt.links.new(nn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            m.blend_method = "BLEND"
    m.diffuse_color = srgb(col)
    _mats[name] = m
    m["periode_uv"] = _period
    return m


def period_of(matname):
    return _mats[matname]["periode_uv"]


# ---------------------------------------------------------------- mesh builder
class Bucket:
    def __init__(self, name, matname, group, matkey=None, props=None):
        self.name, self.matname, self.group = name, matname, group
        material(matname, matkey)
        self.verts, self.faces, self.uvs = [], [], []
        self.props = props or {}

    def add_face(self, pts):
        n = (Vector(pts[1]) - Vector(pts[0])).cross(Vector(pts[2]) - Vector(pts[1]))
        if n.length < 1e-9 and len(pts) > 3:
            n = (Vector(pts[2]) - Vector(pts[0])).cross(Vector(pts[3]) - Vector(pts[0]))
        n.normalize()
        p = period_of(self.matname)
        ax = max(range(3), key=lambda i: abs(n[i]))
        base = len(self.verts)
        for q in pts:
            self.verts.append(tuple(q))
            if ax == 2:
                u, v = q[0], q[1]
            elif ax == 0:
                u, v = q[1], q[2]
            else:
                u, v = q[0], q[2]
            self.uvs.append((u / p, v / p))
        self.faces.append(list(range(base, base + len(pts))))


BUCKETS = {}
GROUPS = {}


def bucket(name, matname, group, matkey=None, props=None):
    if name not in BUCKETS:
        BUCKETS[name] = Bucket(name, matname, group, matkey, props)
    return BUCKETS[name]


def convex_solid(faces, target):
    """faces: list of polygon point lists. Orientasi otomatis keluar dari centroid.
    target: Bucket, atau fungsi(center, normal) -> Bucket"""
    allp = [Vector(p) for f in faces for p in f]
    cen = sum(allp, Vector()) / len(allp)
    for f in faces:
        fv = [Vector(p) for p in f]
        n = (fv[1] - fv[0]).cross(fv[2] - fv[1])
        if n.length < 1e-12:
            continue
        fc = sum(fv, Vector()) / len(fv)
        if n.dot(fc - cen) < 0:
            f = list(reversed(f))
            n = -n
        n.normalize()
        b = target(fc, n) if callable(target) else target
        if b is not None:
            b.add_face([tuple(p) for p in f])


def hexa(b, target):
    """b: 8 titik (4 bawah CCW, 4 atas CCW)"""
    b0, b1, b2, b3, t0, t1, t2, t3 = b
    faces = [[b0, b1, b2, b3], [t0, t1, t2, t3], [b0, b1, t1, t0],
             [b1, b2, t2, t1], [b2, b3, t3, t2], [b3, b0, t0, t3]]
    convex_solid(faces, target)


def box(x0, x1, y0, y1, z0, z1, target):
    if x1 - x0 < 1e-6 or y1 - y0 < 1e-6 or z1 - z0 < 1e-6:
        return
    hexa([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
          (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], target)


def prism_x(poly_yz, xa, xb, target):
    """poligon cembung di bidang Y-Z, diekstrusi dari x=xa ke x=xb"""
    a = [(xa, y, z) for y, z in poly_yz]
    b = [(xb, y, z) for y, z in poly_yz]
    faces = [a, b] + [[a[i], a[(i + 1) % len(a)], b[(i + 1) % len(a)], b[i]] for i in range(len(a))]
    convex_solid(faces, target)


def prism_y(poly_xz, ya, yb, target):
    a = [(x, ya, z) for x, z in poly_xz]
    b = [(x, yb, z) for x, z in poly_xz]
    faces = [a, b] + [[a[i], a[(i + 1) % len(a)], b[(i + 1) % len(a)], b[i]] for i in range(len(a))]
    convex_solid(faces, target)


def bm_into(bm, target, matrix=Matrix.Identity(4)):
    for f in bm.faces:
        pts = [tuple(matrix @ v.co) for v in f.verts]
        b = target
        b.add_face(pts)
    bm.free()


def cylinder(cx, cy, z0, z1, r, target, seg=10, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r2 if r2 is not None else r,
                          depth=z1 - z0)
    bm_into(bm, target, Matrix.Translation((cx, cy, (z0 + z1) / 2)))


def blob(cx, cy, cz, rx, ry, rz, target, seed=0, sub=2):
    import random
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    for v in bm.verts:
        k = 1 + rnd.uniform(-0.12, 0.12)
        v.co = Vector((v.co.x * rx * k, v.co.y * ry * k, v.co.z * rz * k))
    bm_into(bm, target, Matrix.Translation((cx, cy, cz)))


# ---------------------------------------------------------------- helpers ruang
def room_at(x, y):
    for r in L.RUANG:
        if r[2] - 1e-6 <= x <= r[3] + 1e-6 and r[4] - 1e-6 <= y <= r[5] + 1e-6:
            return r
    return None


ROOM = {r[0]: r for r in L.RUANG}


def wall_bucket(kode):
    if kode == "KamarMandi":
        return bucket("SWAP_Dinding_KamarMandi", "Dinding_KamarMandi", "GRP_Struktur",
                      "Keramik_Dinding_KM", {"ruang": ROOM[kode][1], "bisa_diganti": "dinding"})
    return bucket(f"SWAP_Dinding_{kode}", f"Dinding_{kode}", "GRP_Struktur", "Cat_Dinding_Dalam",
                  {"ruang": ROOM[kode][1], "bisa_diganti": "dinding"})


B_LUAR = bucket("SWAP_Dinding_Luar", "Dinding_Luar", "GRP_Struktur", "Cat_Dinding_Luar",
                {"ruang": "Eksterior", "bisa_diganti": "cat fasad"})


def classify_wall(c, n):
    """tentukan sisi dinding masuk ke ruang mana (untuk material per ruang)"""
    if abs(n.z) > 0.5:
        return B_LUAR
    p = c + n * 0.12
    r = room_at(p.x, p.y)
    inside_building = L.BANGUNAN["y0"] + T * 0.5 < p.y < L.BANGUNAN["y1"] and 0 < p.x < 7
    if r and r[6] == "dalam" and inside_building and c.z < H + 0.01:
        return wall_bucket(r[0])
    return B_LUAR


# ---------------------------------------------------------------- 1. lantai
for r in L.RUANG:
    kode, nama, x0, x1, y0, y1, jenis = r
    props = {"ruang": nama, "luas_m2": L.luas(r), "jenis": jenis}
    if jenis == "dalam":
        mk = "Keramik20_Abu" if kode == "KamarMandi" else "Keramik40_Putih"
        b = bucket(f"SWAP_Lantai_{kode}", f"Lantai_{kode}", "GRP_Lantai", mk,
                   {**props, "bisa_diganti": "lantai"})
        box(x0, x1, y0, y1, 0, PEIL, b)
    elif kode == "TamanDalam":
        box(x0, x1, y0, y1, 0, 0.06, bucket("LUAR_TamanDalam_Rumput", "Rumput", "GRP_Luar", props=props))
    else:  # area cuci: lantai beton/keramik kasar
        box(x0, x1, y0, y1, 0, PEIL - 0.03, bucket("LUAR_AreaCuci_Lantai", "Beton", "GRP_Luar", props=props))

# ---------------------------------------------------------------- 2. dinding
B_KUSEN = bucket("KUSEN_Aluminium", "Kusen_Aluminium", "GRP_Bukaan")
B_KACA = bucket("KACA", "Kaca", "GRP_Bukaan")
B_TERALIS = bucket("TERALIS", "Besi_Hitam", "GRP_Bukaan")
DOORS = []  # (nama, hinge(x,y), lebar, tinggi, rot_tertutup, sudut_buka)


def wall_pieces(name, ori, pos, a0, a1, bukaan, top):
    """pecah dinding menjadi balok-balok di sekitar bukaan"""
    def put(s0, s1, z0, z1, target=classify_wall):
        if ori == "x":
            box(s0, s1, pos - T / 2, pos + T / 2, z0, z1, target)
        else:
            box(pos - T / 2, pos + T / 2, s0, s1, z0, z1, target)

    cur = a0
    for jenis, b0, b1, amb, kep in sorted(bukaan, key=lambda b: b[1]):
        put(cur, b0, 0, top)
        z_amb, z_kep = PEIL + amb, PEIL + kep
        if jenis in ("pintu_kayu", "pintu_geser_kaca", "bukaan"):
            pass  # lantai kedua ruang bertemu di as dinding, jadi ambang sudah tertutup lantai
        else:
            put(b0, b1, 0, z_amb)
        put(b0, b1, z_kep, top)
        isi_bukaan(name, ori, pos, jenis, b0, b1, z_amb, z_kep)
        cur = b1
    put(cur, a1, 0, top)


def frame_rect(ori, pos, b0, b1, z0, z1, depth=0.06, prof=0.045, offset=0.0, bottom=True):
    """kusen persegi di dalam lubang"""
    def bx(s0, s1, za, zb):
        if ori == "x":
            box(s0, s1, pos + offset - depth / 2, pos + offset + depth / 2, za, zb, B_KUSEN)
        else:
            box(pos + offset - depth / 2, pos + offset + depth / 2, s0, s1, za, zb, B_KUSEN)
    # potongan horizontal dipasang di antara tiang (tidak saling tumpang -> tanpa artefak z-fighting)
    bx(b0, b0 + prof, z0, z1)
    bx(b1 - prof, b1, z0, z1)
    bx(b0 + prof, b1 - prof, z1 - prof, z1)
    if bottom:
        bx(b0 + prof, b1 - prof, z0, z0 + prof)


def pane(ori, pos, s0, s1, z0, z1, offset=0.0, th=0.008, target=None):
    target = target or B_KACA
    if ori == "x":
        box(s0, s1, pos + offset - th / 2, pos + offset + th / 2, z0, z1, target)
    else:
        box(pos + offset - th / 2, pos + offset + th / 2, s0, s1, z0, z1, target)


def mullion(ori, pos, s, z0, z1, prof=0.04, depth=0.06, offset=0.0):
    if ori == "x":
        box(s - prof / 2, s + prof / 2, pos + offset - depth / 2, pos + offset + depth / 2, z0, z1, B_KUSEN)
    else:
        box(pos + offset - depth / 2, pos + offset + depth / 2, s - prof / 2, s + prof / 2, z0, z1, B_KUSEN)


def transom(ori, pos, b0, b1, z, prof=0.04, depth=0.06):
    if ori == "x":
        box(b0, b1, pos - depth / 2, pos + depth / 2, z - prof / 2, z + prof / 2, B_KUSEN)
    else:
        box(pos - depth / 2, pos + depth / 2, b0, b1, z - prof / 2, z + prof / 2, B_KUSEN)


def isi_bukaan(wname, ori, pos, jenis, b0, b1, z0, z1):
    w = b1 - b0
    if jenis in ("jendela", "partisi_kaca", "ventilasi"):
        frame_rect(ori, pos, b0, b1, z0, z1)
        pane(ori, pos, b0 + 0.04, b1 - 0.04, z0 + 0.04, z1 - 0.04)
        if jenis != "ventilasi":
            zt = z1 - 0.38  # boven / jendela atas seperti di foto
            transom(ori, pos, b0 + 0.045, b1 - 0.045, zt)
            n = max(1, round(w / 0.6))
            for i in range(1, n):
                mullion(ori, pos, b0 + w * i / n, z0 + 0.045, z1 - 0.045)
    elif jenis == "pintu_geser_kaca":
        frame_rect(ori, pos, b0, b1, z0, z1, bottom=True)
        half = w / 2
        # dua panel geser dengan offset kedalaman berbeda
        for i, off in enumerate((-0.018, 0.018)):
            s0 = b0 + 0.04 + i * (half - 0.04)
            s1 = s0 + half + 0.02 - (0.04 if i else 0)
            frame_rect(ori, pos, s0, s1, z0 + 0.04, z1 - 0.04, depth=0.03, prof=0.05, offset=off)
            pane(ori, pos, s0 + 0.05, s1 - 0.05, z0 + 0.09, z1 - 0.09, offset=off)
        if wname == "Depan":
            # teralis besi di sisi luar (sesuai foto)
            y_out = pos - T / 2 - 0.03
            s = b0 + 0.06
            while s < b1 - 0.05:
                box(s - 0.008, s + 0.008, y_out - 0.008, y_out + 0.008, z0, z1, B_TERALIS)
                s += 0.12
            for zz in (z0 + 0.05, (z0 + z1) / 2, z1 - 0.05):
                box(b0, b1, y_out - 0.01, y_out + 0.01, zz - 0.015, zz + 0.015, B_TERALIS)
    elif jenis == "pintu_kayu":
        frame_rect(ori, pos, b0, b1, z0, z1, depth=T + 0.01, prof=0.05, bottom=False)
        lw, lh = w - 0.1, (z1 - z0) - 0.06
        if ori == "x":
            ys = pos + T / 2 - 0.02  # sisi +Y (ruang di belakang dinding)
            hinge = (b0 + 0.05, ys)
            rot0 = 0.0
        else:
            xs = pos - T / 2 + 0.02  # sisi -X (pintu membuka ke kamar)
            hinge = (xs, b0 + 0.05)
            rot0 = math.pi / 2
        buka = 0.0 if wname == "Depan" else math.radians(80)
        DOORS.append((f"PINTU_{wname}_{len(DOORS) + 1}", hinge, lw, lh, z0, rot0, buka))
    elif jenis == "bukaan":
        pass


for name, ori, pos, a0, a1, bukaan in L.DINDING:
    top = L.TINGGI_PARAPET if name == "Depan" else H
    wall_pieces(name, ori, pos, a0, a1, bukaan, top)

# gevel (dinding segitiga) di dinding batas kiri/kanan sampai bawah atap
gable = [(L.BANGUNAN["y0"], H), (L.BANGUNAN["y1"], H), (Y_RIDGE, Z_RIDGE)]
B_GEVEL = bucket("ATAP_DindingGevel", "Dinding_Luar", "GRP_Atap")  # ikut disembunyikan di mode dollhouse
prism_x(gable, 0, T, B_GEVEL)
prism_x(gable, 7 - T, 7, B_GEVEL)

# dinding void taman dalam & area cuci naik sampai bawah atap (supaya tidak bolong ke loteng)
for kode in ("TamanDalam", "AreaCuci"):
    _, _, x0, x1, y0, y1, _ = ROOM[kode]
    # sisi depan & belakang (dinding arah X)
    for yy in (y0, y1):
        if yy >= L.BANGUNAN["y1"] - 1e-6:
            continue
        zt = z_atap(yy) + 0.05
        if zt > H:
            box(max(x0 - T / 2, T), min(x1 + T / 2, 7 - T), yy - T / 2, yy + T / 2, H, zt, B_GEVEL)
    # sisi samping (dinding arah Y) yang bukan dinding batas
    for xx in (x0, x1):
        if xx <= 1e-6 or xx >= 7 - 1e-6:
            continue
        ya, yb = y0, min(y1, L.BANGUNAN["y1"])
        poly = [(ya, H), (yb, H), (yb, z_atap(yb) + 0.05), (ya, z_atap(ya) + 0.05)]
        if ya < Y_RIDGE < yb:
            poly.insert(3, (Y_RIDGE, Z_RIDGE + 0.05))
        prism_x(poly, xx - T / 2, xx + T / 2, B_GEVEL)

# ---------------------------------------------------------------- 3. daun pintu (objek terpisah, origin di engsel)
for nama, (hx, hy), lw, lh, z0, rot0, buka in DOORS:
    b = Bucket(nama, "Kayu_Pintu", "GRP_Bukaan")
    box(0, lw, -0.02, 0.02, 0, lh, b)
    # gagang pintu
    hb = Bucket(nama + "_Gagang", "Stainless", "GRP_Bukaan")
    box(lw - 0.12, lw - 0.04, -0.05, 0.05, 1.0 - 0.01, 1.0 + 0.01, hb)
    BUCKETS[nama] = b
    BUCKETS[nama + "_Gagang"] = hb
    b.local = dict(loc=(hx, hy, z0), rot=rot0 + buka, props={"jenis": "pintu", "sudut_buka_deg": round(math.degrees(buka))})
    hb.local = dict(parent=nama)

# ---------------------------------------------------------------- 4. plafon (satu sisi, menghadap bawah)
for r in L.RUANG:
    kode, nama, x0, x1, y0, y1, jenis = r
    if jenis != "dalam":
        continue
    b = bucket(f"PLAFON_{kode}", "Plafon", "GRP_Plafon", props={"ruang": nama})
    b.add_face([(x0, y0, Z_PLAFON), (x0, y1, Z_PLAFON), (x1, y1, Z_PLAFON), (x1, y0, Z_PLAFON)])

# ---------------------------------------------------------------- 5. atap genteng (dengan lubang void)
B_GENTENG = bucket("ATAP_Genteng", "Genteng", "GRP_Atap")
TH_ATAP = 0.06
OVH = 0.5


def roof_piece(x0, x1, y0, y1):
    pts = []
    for (x, y) in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
        pts.append((x, y, z_atap(y)))
    top = [(x, y, z + TH_ATAP) for x, y, z in pts]
    hexa(pts + top, B_GENTENG)


yb0, yb1 = L.BANGUNAN["y0"] + T, L.BANGUNAN["y1"] + OVH
roof_piece(-0.0, 7.0, yb0, Y_RIDGE)                      # lereng depan
holes = []
for kode in ("TamanDalam", "AreaCuci"):
    _, _, x0, x1, y0, y1, _ = ROOM[kode]
    holes.append((max(x0 + T / 2, T), min(x1 - T / 2, 7 - T), y0 + T / 2, min(y1 - T / 2, L.BANGUNAN["y1"] - T)))
# pecah lereng belakang menjadi pita-pita Y di sekitar lubang
ys = sorted({Y_RIDGE, yb1} | {h[2] for h in holes} | {h[3] for h in holes})
for ya, yb in zip(ys[:-1], ys[1:]):
    if yb <= Y_RIDGE:
        continue
    ya = max(ya, Y_RIDGE)
    cuts = sorted([h for h in holes if h[2] <= ya + 1e-6 and h[3] >= yb - 1e-6], key=lambda h: h[0])
    xc = 0.0
    for h in cuts:
        roof_piece(xc, h[0], ya, yb)
        xc = h[1]
    roof_piece(xc, 7.0, ya, yb)
# bubungan (nok)
box(0, 7, Y_RIDGE - 0.12, Y_RIDGE + 0.12, Z_RIDGE + TH_ATAP - 0.02, Z_RIDGE + TH_ATAP + 0.1, B_GENTENG)

# ---------------------------------------------------------------- 6. fasad: louver kayu di atas teras
B_LOUVER = bucket("FASAD_Louver_Kayu", "Kayu_Louver", "GRP_Struktur",
                  props={"bisa_diganti": "material fasad"})
y_face = L.BANGUNAN["y0"]
z = 2.95
while z < L.TINGGI_PARAPET - 0.12:
    box(3.4, 6.6, y_face - 0.07, y_face - 0.01, z, z + 0.08, B_LOUVER)
    z += 0.12
for xx in (3.4, 6.55):
    box(xx, xx + 0.05, y_face - 0.09, y_face - 0.01, 2.9, L.TINGGI_PARAPET - 0.1, B_LOUVER)
# list atas parapet
box(-0.0, 7.0, y_face - 0.05, y_face + T + 0.05, L.TINGGI_PARAPET, L.TINGGI_PARAPET + 0.06, B_LUAR)

# ---------------------------------------------------------------- 7. area luar: carport, teras, taman
lu = {k: (x0, x1, y0, y1) for k, _, x0, x1, y0, y1 in L.LUAR}
x0, x1, y0, y1 = lu["Carport"]
box(x0, x1, y0, y1, 0, 0.03, bucket("LUAR_Carport_Paving", "Paving_Carport", "GRP_Luar", props={"ruang": "Carport", "luas_m2": 10.5}))
x0, x1, y0, y1 = lu["Teras"]
box(x0, x1, y0, y1 + 0.01, 0, PEIL, bucket("LUAR_Teras_Lantai", "Teras", "GRP_Luar", "Keramik40_Putih", {"ruang": "Teras", "luas_m2": 4.8}))
x0, x1, y0, y1 = lu["TamanDepan"]
box(x0, x1, y0, y1, 0, 0.05, bucket("LUAR_TamanDepan_Rumput", "Rumput", "GRP_Luar", props={"ruang": "Taman Depan"}))
# batu pijak dari jalan ke teras
B_BATU = bucket("LUAR_BatuPijak", "Beton", "GRP_Luar")
for i in range(4):
    yy = 0.25 + i * 0.52
    box(3.55, 4.15, yy, yy + 0.36, 0.05, 0.08, B_BATU)
# bak tanaman beton di depan
box(3.0, 7.0, 0.0, 0.12, 0, 0.3, B_BATU)
box(6.88, 7.0, 0.0, 2.3, 0, 0.3, B_BATU)

# kanopi teras & carport (atap metal + rangka besi)
B_METAL = bucket("ATAP_Kanopi", "Atap_Metal", "GRP_Atap")
B_BESI = bucket("STRUKTUR_Besi", "Besi_Hitam", "GRP_Struktur")


def kanopi(x0, x1, y_front, y_wall, z_front, z_wall):
    pts = [(x0, y_front, z_front), (x1, y_front, z_front), (x1, y_wall, z_wall), (x0, y_wall, z_wall)]
    hexa(pts + [(x, y, zz + 0.03) for x, y, zz in pts], B_METAL)
    # balok tepi depan
    box(x0, x1, y_front, y_front + 0.08, z_front - 0.12, z_front, B_BESI)


kanopi(3.0, 7.0, 2.25, L.BANGUNAN["y0"], 2.72, 2.88)
for xx in (3.08, 6.84):
    box(xx, xx + 0.08, 2.27, 2.35, 0.15, 2.72, B_BESI)
kanopi(0.0, 3.0, 0.35, L.BANGUNAN["y0"], 2.78, 2.95)
for xx in (0.05, 2.87):
    box(xx, xx + 0.08, 0.37, 0.45, 0.03, 2.78, B_BESI)

# ---------------------------------------------------------------- 8. tanaman
B_DAUN = bucket("LUAR_Tanaman_Daun", "Daun", "GRP_Luar")
B_DAUN2 = bucket("LUAR_Tanaman_Semak", "Daun_Tua", "GRP_Luar")
B_BATANG = bucket("LUAR_Tanaman_Batang", "Batang", "GRP_Luar")
# pohon kamboja di taman depan (seperti di foto)
cylinder(5.9, 1.1, 0.05, 2.6, 0.09, B_BATANG, r2=0.06)
blob(5.6, 1.0, 3.2, 1.3, 1.1, 0.7, B_DAUN, seed=1)
blob(6.3, 1.5, 3.0, 0.9, 0.8, 0.55, B_DAUN, seed=2)
for i, (sx, sy) in enumerate([(4.6, 0.5), (5.1, 1.7), (4.6, 1.95), (6.5, 0.45), (3.3, 0.5), (3.3, 1.6)]):
    blob(sx, sy, 0.3, 0.32, 0.3, 0.28, B_DAUN2, seed=10 + i, sub=1)
# taman dalam: pohon kecil + semak
cylinder(1.2, 10.5, 0.06, 1.7, 0.05, B_BATANG, r2=0.035)
blob(1.2, 10.5, 2.1, 0.7, 0.6, 0.55, B_DAUN, seed=5)
for i, (sx, sy) in enumerate([(0.45, 9.7), (2.5, 9.7), (0.45, 10.9), (2.5, 10.95)]):
    blob(sx, sy, 0.25, 0.28, 0.26, 0.24, B_DAUN2, seed=20 + i, sub=1)
for i in range(3):
    box(1.9, 2.4, 9.5 + i * 0.6, 9.85 + i * 0.6, 0.06, 0.09, B_BATU)

# ---------------------------------------------------------------- 9. fixture & furnitur dasar
G_FIX, G_FURN = "GRP_Fixture", "GRP_Furnitur"
# kitchen set di dinding kanan ruang makan & dapur
k_x1 = 7 - T
b_kab = bucket("FIX_KitchenSet_Kabinet", "Kabinet_HPL", G_FIX, props={"bisa_diganti": "warna kabinet"})
b_top = bucket("FIX_KitchenSet_Top", "Countertop_Granit", G_FIX)
b_ss = bucket("FIX_KitchenSet_Sink", "Stainless", G_FIX)
b_kh = bucket("FIX_KitchenSet_Kompor", "Kaca_Hitam", G_FIX)
ky0, ky1 = 10.75, 12.9
box(k_x1 - 0.6, k_x1, ky0, ky1, PEIL, PEIL + 0.82, b_kab)
box(k_x1 - 0.62, k_x1, ky0 - 0.02, ky1, PEIL + 0.82, PEIL + 0.86, b_top)
box(k_x1 - 0.5, k_x1 - 0.1, 12.1, 12.6, PEIL + 0.80, PEIL + 0.865, b_ss)
box(k_x1 - 0.5, k_x1 - 0.1, 11.0, 11.6, PEIL + 0.86, PEIL + 0.875, b_kh)
box(k_x1 - 0.35, k_x1, ky0, ky1, PEIL + 1.5, PEIL + 2.2, b_kab)
cylinder(k_x1 - 0.15, 12.35, PEIL + 0.86, PEIL + 1.15, 0.015, b_ss)

# meja makan + 4 kursi (seperti di foto)
b_meja = bucket("FURN_MejaMakan", "Meja_Kayu", G_FURN, "Kayu_Pintu")
mx, my = 4.75, 11.75
box(mx - 0.6, mx + 0.6, my - 0.4, my + 0.4, PEIL + 0.72, PEIL + 0.76, b_meja)
for dx in (-0.55, 0.51):
    for dy in (-0.35, 0.31):
        box(mx + dx, mx + dx + 0.04, my + dy, my + dy + 0.04, PEIL, PEIL + 0.72, b_meja)
b_kursi = bucket("FURN_KursiMakan", "Kursi_Kain", G_FURN, "Kain_Oranye")
b_kaki = bucket("FURN_KursiMakan_Kaki", "Meja_Kayu", G_FURN, "Kayu_Pintu")
for cx in (mx - 0.3, mx + 0.3):
    for side in (-1, 1):
        cy = my + side * 0.62
        box(cx - 0.21, cx + 0.21, cy - 0.21, cy + 0.21, PEIL + 0.44, PEIL + 0.5, b_kursi)
        by = cy + side * 0.19
        box(cx - 0.21, cx + 0.21, by - 0.03, by + 0.03, PEIL + 0.5, PEIL + 1.0, b_kursi)
        for ex in (-0.18, 0.15):
            for ey in (-0.18, 0.15):
                box(cx + ex, cx + ex + 0.03, cy + ey, cy + ey + 0.03, PEIL, PEIL + 0.44, b_kaki)

# kamar mandi: kloset duduk, wastafel, partisi shower
b_san = bucket("FIX_KamarMandi_Sanitair", "Sanitair_Putih", G_FIX)
box(3.15, 3.55, 14.3, 14.85, PEIL, PEIL + 0.4, b_san)             # kloset
box(3.15, 3.35, 14.45, 14.85, PEIL + 0.4, PEIL + 0.8, b_san)      # tangki
box(4.1, 4.525, 13.5, 13.95, PEIL + 0.78, PEIL + 0.88, b_san)     # wastafel
pane("x", 14.15, 3.9, 4.525, PEIL, PEIL + 1.9)                     # partisi kaca shower
b_log = bucket("FIX_Logam", "Stainless", G_FIX)
cylinder(4.3, 14.8, PEIL + 1.9, PEIL + 2.0, 0.08, b_log)          # kepala shower
# area cuci: mesin cuci
b_pl = bucket("FURN_MesinCuci", "Plastik_Putih", G_FURN)
box(4.75, 5.35, 14.2, 14.8, PEIL - 0.03, PEIL + 0.82, b_pl)
# AC split di kamar & ruang tamu
for kode, (ax0, ay0, ori) in {
    "KamarTidur2": (1.1, 3.5 + T, "x+"),
    "KamarKaca": (T, 7.6, "y+"),
    "KamarUtama": (1.0, 15 - T, "x-"),
    "RuangTamu": (7 - T, 5.0, "y-"),
}.items():
    bac = bucket(f"FIX_AC_{kode}", "Plastik_Putih", G_FIX)
    if ori[0] == "x":
        y0_ = ay0 if ori == "x+" else ay0 - 0.21
        box(ax0, ax0 + 0.8, y0_, y0_ + 0.21, Z_PLAFON - 0.45, Z_PLAFON - 0.17, bac)
    else:
        x0_ = ax0 if ori == "y+" else ax0 - 0.21
        box(x0_, x0_ + 0.21, ay0, ay0 + 0.8, Z_PLAFON - 0.45, Z_PLAFON - 0.17, bac)
# rak gudang
b_rak = bucket("FIX_Gudang_Rak", "Besi_Hitam", G_FIX)
for zz in (0.5, 1.0, 1.5, 2.0):
    box(5.95, 6.85, 14.4, 14.85, PEIL + zz, PEIL + zz + 0.03, b_rak)

# ---------------------------------------------------------------- 10. lingkungan (boleh disembunyikan)
G_ENV = "GRP_Lingkungan"
box(-14, 21, -8, 22, -0.05, 0.0, bucket("LINGKUNGAN_Tanah", "Beton", G_ENV))
box(-14, 21, -7.0, -0.45, 0.0, 0.01, bucket("LINGKUNGAN_Jalan", "Aspal", G_ENV))
box(-14, 21, -0.45, 0.0, 0.0, 0.15, B_BATU)
for side, xs in (("Kiri", (-7.0, 0.0)), ("Kanan", (7.0, 14.0))):
    bt = bucket(f"LINGKUNGAN_Tetangga_{side}", "Tetangga", G_ENV)
    box(xs[0] + 0.0, xs[1], L.BANGUNAN["y0"], L.BANGUNAN["y1"], 0, H, bt)
    box(xs[0], xs[1], L.BANGUNAN["y0"] - 0.05, L.BANGUNAN["y0"] + 0.15, H, L.TINGGI_PARAPET, bt)
    ba = bucket(f"LINGKUNGAN_Tetangga_{side}_Atap", "Atap_Tetangga", G_ENV)
    for y0_, y1_ in ((L.BANGUNAN["y0"] + T, Y_RIDGE), (Y_RIDGE, L.BANGUNAN["y1"] + OVH)):
        pts = [(xs[0], y0_, z_atap(y0_)), (xs[1], y0_, z_atap(y0_)), (xs[1], y1_, z_atap(y1_)), (xs[0], y1_, z_atap(y1_))]
        hexa(pts + [(x, y, zz + TH_ATAP) for x, y, zz in pts], ba)

# ---------------------------------------------------------------- 11. buat objek dari bucket
root = bpy.data.objects.new("RumahA", None)
scene.collection.objects.link(root)
root["proyek"] = "Victoria Dream Home"
root["rumah"] = "Rumah A"
root["lt_m2"] = 105
root["lb_m2"] = 80
root["kamar_tidur"] = "2+1 (kaca)"
root["kamar_mandi"] = 1
root["gudang"] = 1
root["sertifikat"] = "SHM"
root["listrik_watt"] = 2200
root["air"] = "PAM"
root["arah_fasad"] = "Utara (asumsi dummy). Di Three.js fasad menghadap +Z"
root["catatan"] = "Ukuran ruang, bukaan, dan material adalah DATA DUMMY berbasis foto & standar rumah deret."

GROUP_ORDER = ["GRP_Struktur", "GRP_Lantai", "GRP_Plafon", "GRP_Atap", "GRP_Bukaan", "GRP_Fixture",
               "GRP_Furnitur", "GRP_Luar", "GRP_Lingkungan", "GRP_Penanda"]
for g in GROUP_ORDER:
    col = bpy.data.collections.new(g.replace("GRP_", ""))
    scene.collection.children.link(col)
    e = bpy.data.objects.new(g, None)
    col.objects.link(e)
    e.parent = root
    GROUPS[g] = (e, col)

created = {}
for name, b in BUCKETS.items():
    if not b.faces:
        continue
    me = bpy.data.meshes.new(name)
    me.from_pydata(b.verts, [], b.faces)
    uv = me.uv_layers.new(name="UVMap")
    for i, loop in enumerate(me.loops):
        uv.data[i].uv = b.uvs[loop.vertex_index]
    me.materials.append(_mats[b.matname])
    me.validate(clean_customdata=False)
    ob = bpy.data.objects.new(name, me)
    gobj, gcol = GROUPS[b.group]
    gcol.objects.link(ob)
    ob.parent = gobj
    for k, v in b.props.items():
        ob[k] = v
    created[name] = ob

# transform daun pintu (origin di engsel -> mudah dianimasikan di Three.js: rotation.y)
for name, b in BUCKETS.items():
    loc = getattr(b, "local", None)
    if not loc or name not in created:
        continue
    ob = created[name]
    if "parent" in loc:
        ob.parent = created[loc["parent"]]
    else:
        ob.location = loc["loc"]
        ob.rotation_euler = (0, 0, loc["rot"])
        for k, v in loc["props"].items():
            ob[k] = v

# plafon: backface culling -> dari atas (mode dollhouse) plafon otomatis tak terlihat
_mats["Plafon"].use_backface_culling = True

# ---------------------------------------------------------------- 12. penanda: hotspot & kamera
gpen, gpcol = GROUPS["GRP_Penanda"]
DESKRIPSI = {
    "KamarTidur2": "Kamar menghadap carport, cukup untuk kasur queen + lemari.",
    "KamarKaca": "Kamar ketiga dengan partisi kaca. Cocok jadi ruang kerja atau kamar anak.",
    "TamanDalam": "Taman dalam terbuka (inner court): sumber cahaya & sirkulasi udara.",
    "KamarUtama": "Kamar terbesar, jendela menghadap taman dalam.",
    "RuangTamu": "Ruang tamu dengan pintu kayu dan pintu geser kaca berteralis.",
    "RuangKeluarga": "Ruang keluarga terbuka, menyatu dengan ruang makan & dapur.",
    "RuangMakanDapur": "Dapur bersih dengan kitchen set; meja makan 4 kursi.",
    "KamarMandi": "Kamar mandi dengan kloset duduk dan area shower kaca.",
    "AreaCuci": "Area cuci & jemur terbuka di belakang.",
    "Gudang": "Gudang penyimpanan dengan rak.",
    "Carport": "Carport untuk 1 mobil dengan kanopi.",
    "Teras": "Teras depan beratap kanopi.",
}


def empty(name, loc, size=0.25, etype="SPHERE", parent=gpen, props=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = etype
    e.empty_display_size = size
    e.location = loc
    gpcol.objects.link(e)
    e.parent = parent
    for k, v in (props or {}).items():
        e[k] = v
    return e


for r in L.RUANG:
    kode, nama, x0, x1, y0, y1, jenis = r
    empty(f"HOTSPOT_{kode}", ((x0 + x1) / 2, (y0 + y1) / 2, PEIL + 1.4),
          props={"judul": nama, "luas_m2": L.luas(r), "deskripsi": DESKRIPSI[kode]})
for kode, nama, x0, x1, y0, y1 in L.LUAR:
    if kode in DESKRIPSI:
        empty(f"HOTSPOT_{kode}", ((x0 + x1) / 2, (y0 + y1) / 2, 1.2),
              props={"judul": nama, "luas_m2": round((x1 - x0) * (y1 - y0), 1), "deskripsi": DESKRIPSI[kode]})

CAMS = {
    "Eksterior":     ((3.5, -8.5, 2.6), (3.5, 4.0, 2.4)),
    "Udara":         ((9.5, -3.5, 19.0), (3.5, 9.6, 0.0)),
    "RuangTamu":     ((6.5, 3.9, 1.6), (3.3, 9.5, 1.3)),
    "RuangKeluarga": ((6.4, 7.6, 1.6), (1.2, 10.3, 1.1)),
    "SpotSantai":    ((5.6, 10.7, 1.45), (1.2, 10.3, 1.0)),
    "Dapur":         ((3.6, 10.8, 1.65), (6.6, 12.2, 0.9)),
    "KamarUtama":    ((2.5, 14.6, 1.6), (0.7, 11.6, 1.2)),
    "KamarKaca":     ((6.2, 8.8, 1.6), (1.2, 7.7, 1.2)),
}
for n, (pos, tgt) in CAMS.items():
    c = empty(f"CAM_{n}", pos, 0.3, "ARROWS")
    empty(f"CAM_{n}_Target", tgt, 0.15, "PLAIN_AXES")

# ---------------------------------------------------------------- 13. simpan .blend & ekspor .glb
os.makedirs(OUT, exist_ok=True)
blend_path = os.path.join(OUT, "rumahA_v01.blend")
glb_path = os.path.join(OUT, "rumahA_v01.glb")

GLTF_ARGS = dict(filepath=glb_path, export_format="GLB", export_yup=True, export_apply=True,
                 export_extras=True, export_lights=False, export_cameras=False)
try:
    bpy.ops.export_scene.gltf(**GLTF_ARGS, export_image_format="JPEG")
except TypeError:
    bpy.ops.export_scene.gltf(**GLTF_ARGS)
print("GLB:", glb_path, os.path.getsize(glb_path) // 1024, "KB")

# lampu & langit hanya untuk pratinjau di Blender (tidak ikut GLB)
sun_data = bpy.data.lights.new("Matahari_Pratinjau", "SUN")
sun_data.energy = 4.0
sun_data.angle = math.radians(1.5)
sun = bpy.data.objects.new("Matahari_Pratinjau", sun_data)
sun.rotation_euler = (math.radians(50), 0, math.radians(200))
scene.collection.objects.link(sun)
world = bpy.data.worlds.new("Langit")
world.use_nodes = True
scene.world = world
bg = world.node_tree.nodes["Background"]
try:
    sky = world.node_tree.nodes.new("ShaderNodeTexSky")
    world.node_tree.links.new(sky.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.35
except Exception:
    bg.inputs["Color"].default_value = (0.6, 0.75, 0.95, 1)
    bg.inputs["Strength"].default_value = 1.0

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)
print("BLEND:", blend_path, os.path.getsize(blend_path) // 1024, "KB")
print("objek:", len(created), "| pintu:", len(DOORS))
