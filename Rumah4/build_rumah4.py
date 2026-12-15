"""
Victoria Dream Home — generator model 3D Rumah 4 (Blender / bpy).

Rumah 4 = rumah mewah 2½ lantai, kavling 12 x 20 m (Green Valley, Citra Gran Cibubur).
Denah dibaca dari SATU file data yang sama dengan viewer Three.js:
    public/models/rumah-4/denah.json      (DATA DUMMY — proyeksi dari foto & data listing)

Jalankan:
    blender --background --python Rumah4/build_rumah4.py -- <denah.json> <folder_output>
    (tanpa argumen: memakai ../public/models/rumah-4/denah.json dan menulis ke folder script)

Hasil:
    rumah4_v01.blend   (bisa dibuka & diedit di Blender)
    rumah4_v01.glb     (siap di-load Three.js GLTFLoader)

Konvensi tim (sama dengan Rumah A, lihat RumahA/README_RumahA.md):
    1 unit = 1 m, origin = pojok depan-kiri kavling. Di Blender fasad menghadap -Y; denah (x, d) -> Blender (x, d, tinggi).
    Setelah ekspor glTF (+Y up) fasad menghadap +Z dan rumah memanjang ke -Z (z = -d), sama dengan build Three.js.
    Penamaan: GRP_*, SWAP_Lantai_<Ruang>, SWAP_Dinding_<Ruang>, PLAFON_<Ruang>, PINTU_* (origin di engsel),
    KACA_*, KUSEN_*, HOTSPOT_<Ruang>, CAM_<Nama>(_Target), LUAR_*, TANGGA_*, AMBANG_*, ATAP_*.
    Lampu tidak diekspor (pencahayaan diatur di Three.js).

Cakupan: struktur (dinding ber-bukaan, lantai, plafon, tangga, atap perisai, fasad, pagar, teras/balkon),
penanda ruang & kamera. Perabot detail (sofa, dapur, sanitair) dibuat di viewer Three.js; di sini hanya
perabot massa utama (mobil, meja) agar model Blender bisa dipakai sebagai dasar modeling manual.
"""
import json
import math
import os
import sys

import bpy  # bpy harus di-import sebelum bmesh/mathutils
import bmesh
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
DENAH_PATH = os.path.abspath(argv[0] if len(argv) > 0 else os.path.join(HERE, "..", "public", "models", "rumah-4", "denah.json"))
OUT = os.path.abspath(argv[1] if len(argv) > 1 else HERE)
os.makedirs(OUT, exist_ok=True)
D = json.load(open(DENAH_PATH, encoding="utf-8"))

META = D["meta"]
LV = {int(k): v for k, v in D["lantai"].items()}
ROOMS, OPEN = D["ruang"], D["bukaan"]
T = META["tebal"]
h = T / 2
LB, DF, DB, D2 = META["lebar"], META["d_fasad"], META["d_belakang"], META["d_lantai2_belakang"]
Y1, Y2 = LV[1]["top"], LV[2]["top"]

# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0


def srgb(hx):
    hx = hx.lstrip("#")
    c = [int(hx[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c], 1.0)


# ---------------------------------------------------------------- material (warna, roughness, metallic, alpha)
MAT_DEF = {
    "Dinding_Luar": ("#ece3c4", 0.92, 0, 1), "Putih": ("#f3f2ee", 0.85, 0, 1), "Charcoal": ("#3d3e40", 0.8, 0, 1),
    "Travertine": ("#d8c39b", 0.75, 0, 1), "Beton_Halus": ("#bdbab3", 0.9, 0, 1), "Beton": ("#d8d5cf", 1, 0, 1),
    "Alu_Hitam": ("#1d1e20", 0.38, 0.55, 1), "Besi_Pagar": ("#2a2b2d", 0.55, 0.4, 1), "Kaca": ("#a7b9c0", 0.04, 0.1, 0.3),
    "Kaca_Buram": ("#dfe6e8", 0.5, 0, 0.75), "Krom": ("#c9cbce", 0.15, 1, 1), "Emas": ("#c9a24a", 0.28, 1, 1),
    "Dinding_Dalam": ("#f6f5f1", 0.95, 0, 1), "Dinding_Garasi": ("#e8e4da", 0.95, 0, 1), "Plafon": ("#fbfaf7", 0.95, 0, 1),
    "Plafon_Emas": ("#f1e7cc", 0.9, 0, 1), "Lantai_Marmer": ("#f0efec", 0.1, 0, 1), "Lantai_Garasi": ("#d6c4a8", 0.4, 0, 1),
    "Lantai_Onyx": ("#c4b49e", 0.1, 0, 1), "Keramik_Abu": ("#b9b9b6", 0.5, 0, 1), "Keramik_Dinding": ("#e4e2de", 0.4, 0, 1),
    "Dinding_Onyx": ("#7a7468", 0.15, 0.05, 1), "Kayu_Pintu": ("#6b3f26", 0.6, 0, 1), "Kayu_Pintu_Depan": ("#c98a6a", 0.6, 0, 1),
    "Kayu_Gerbang": ("#e0924f", 0.7, 0, 1), "Louver": ("#e2cba8", 0.6, 0, 1), "Kusen_Merah": ("#7a3b2a", 0.55, 0.2, 1),
    "Kabinet_Putih": ("#e9e6df", 0.45, 0, 1), "Pintu_Dalam": ("#efede8", 0.6, 0, 1), "Genteng_Atap": ("#8a4a3a", 1, 0, 1),
    "Atap_Membran": ("#8f8d88", 0.95, 0, 1), "Rumput": ("#6a9a3a", 1, 0, 1), "Paving": ("#8a6f5a", 1, 0, 1),
    "Roster": ("#e7e4dd", 0.9, 0, 1), "Lampu": ("#fffaf0", 0.4, 0, 1), "Kulit_Maroon": ("#3d1218", 0.42, 0, 1),
    "Mobil_Hijau": ("#7fc241", 0.3, 0.5, 1), "Plastik_Putih": ("#f0f0ee", 0.4, 0, 1),
}
_mats = {}


def mat(name, clone_as=None):
    key = clone_as or name
    if key in _mats:
        return _mats[key]
    c, r, m, a = MAT_DEF[name]
    mt = bpy.data.materials.new("MAT_" + key)
    mt.use_nodes = True
    b = mt.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(c)
    b.inputs["Roughness"].default_value = r
    b.inputs["Metallic"].default_value = m
    if a < 1:
        b.inputs["Alpha"].default_value = a
        mt.blend_method = "BLEND"
    mt.diffuse_color = srgb(c)   # warna di viewport Blender / render Workbench
    mt["sumber_tekstur"] = "warna"
    _mats[key] = mt
    return mt


# ---------------------------------------------------------------- koleksi & batch geometri
groups = {}
for n in ["Struktur", "Lantai", "Plafon", "Atap", "Bukaan", "Fixture", "Furnitur", "Luar", "Penanda"]:
    col = bpy.data.collections.new("GRP_" + n)
    scene.collection.children.link(col)
    groups[n] = col
batches = {}


def _bm(name, grp, matobj):
    k = (name, grp, matobj.name)
    if k not in batches:
        batches[k] = (bmesh.new(), matobj)
    return batches[k][0]


def box(name, grp, matname, x0, x1, y0, y1, d0, d1, clone_as=None):
    """kotak dari rentang denah: x, tinggi y, jarak d  ->  Blender (x, d, z=y)"""
    if x1 - x0 < 1e-5 or y1 - y0 < 1e-5 or d1 - d0 < 1e-5:
        return
    bm = _bm(name, grp, mat(matname, clone_as))
    c = Vector(((x0 + x1) / 2, (d0 + d1) / 2, (y0 + y1) / 2))
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(c) @ Matrix.Diagonal((x1 - x0, d1 - d0, y1 - y0, 1.0)))


def tri(name, grp, matname, a, b, c):
    bm = _bm(name, grp, mat(matname))
    bm.faces.new([bm.verts.new(p) for p in (a, b, c)])


def flush():
    for (name, grp, _), (bm, mt) in batches.items():
        bm.normal_update()
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mt)
        ob = bpy.data.objects.new(name, me)
        groups[grp].objects.link(ob)
        for p in me.polygons:
            p.use_smooth = False
    batches.clear()


def empty(name, grp, loc, **props):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = "PLAIN_AXES"
    ob.location = loc
    for k, v in props.items():
        ob[k] = v
    groups[grp].objects.link(ob)
    return ob


# ---------------------------------------------------------------- util celah dinding (port dari rumah.js)
def subtract(iv, a, b):
    out = []
    for p, q in iv:
        if b <= p or a >= q:
            out.append((p, q))
            continue
        if a > p:
            out.append((p, a))
        if b < q:
            out.append((b, q))
    return out


def strip(name, grp, matname, ax, a0, a1, s0, s1, y0, y1, holes, clone_as=None):
    cuts = [a0, a1]
    for o in holes:
        if o["a1"] > a0 and o["a0"] < a1:
            cuts += [max(a0, o["a0"]), min(a1, o["a1"])]
    xs = sorted(set(cuts))
    for i in range(len(xs) - 1):
        a, b = xs[i], xs[i + 1]
        if b - a < 1e-4:
            continue
        m = (a + b) / 2
        iv = [(y0, y1)]
        for o in holes:
            if o["a0"] < m < o["a1"]:
                iv = subtract(iv, o["y0"], o["y1"])
        for p, q in iv:
            if q - p > 1e-4:
                if ax == "x":
                    box(name, grp, matname, a, b, p, q, s0, s1, clone_as)
                else:
                    box(name, grp, matname, s0, s1, p, q, a, b, clone_as)


def holes_for(lt, ax, s0, s1):
    r = []
    for o in OPEN:
        if (lt == "all" or o["lt"] == lt) and o["ax"] == ax and s0 - 0.01 <= o["at"] <= s1 + 0.01:
            r.append(dict(a0=o["a"][0], a1=o["a"][1], y0=LV[o["lt"]]["y"] + o["y"][0] - (0.05 if o["y"][0] == 0 else 0), y1=LV[o["lt"]]["y"] + o["y"][1]))
    return r


FLOOR = {"marmer": "Lantai_Marmer", "garasi": "Lantai_Garasi", "onyx": "Lantai_Onyx", "keramik": "Keramik_Abu"}
WALL = {"keramik": "Keramik_Dinding", "onyx": "Dinding_Onyx", "luar_dalam": "Dinding_Garasi"}


def area(r):
    return sum((q[1] - q[0]) * (q[3] - q[2]) for q in r["rects"])


# ================================================================ ruang: lantai, dinding, plafon, hotspot
for r in ROOMS:
    L = LV[r["lt"]]
    U = LV[r.get("tinggi", r["lt"])]
    k = r["kode"]
    wm = WALL.get(r.get("dinding"), "Keramik_Dinding" if r.get("keramik") else "Dinding_Dalam")
    fm = FLOOR.get(r.get("lantai"), "Keramik_Abu" if r.get("keramik") else "Lantai_Marmer")
    mat(wm, "Dinding_" + k)
    mat(fm, "Lantai_" + k)
    for ri, (x0, x1, d0, d1) in enumerate(r["rects"]):
        box("SWAP_Lantai_" + k, "Lantai", fm, x0, x1, L["y"] - 0.04, L["y"], d0, d1, "Lantai_" + k)
        # plafon satu sisi (bidang tipis)
        box("PLAFON_" + k, "Plafon", "Plafon_Emas" if k == "KamarMandiUtama" else "Plafon", x0, x1, U["ceil"] - 0.01, U["ceil"], d0, d1)

        def open_of(e):
            return [o.get("a") or ([x0, x1] if e[0] == "d" else [d0, d1]) for o in r.get("open", []) if o["r"] == ri and o["e"] == e]

        def open_at(e, c):
            return any(p - 1e-3 <= c <= s + 1e-3 for p, s in open_of(e))

        E = {
            "d0": ("x", (d0 - h, d0), (x0, x1), ("x0", d0), ("x1", d0)),
            "d1": ("x", (d1, d1 + h), (x0, x1), ("x0", d1), ("x1", d1)),
            "x0": ("d", (x0 - h, x0), (d0, d1), ("d0", x0), ("d1", x0)),
            "x1": ("d", (x1, x1 + h), (d0, d1), ("d0", x1), ("d1", x1)),
        }
        for e, (ax, s, a, c0, c1) in E.items():
            a0 = a[0] - (0 if open_at(*c0) else h)
            a1 = a[1] + (0 if open_at(*c1) else h)
            hl = holes_for(r["lt"], ax, s[0], s[1])
            for p, q in open_of(e):
                hl.append(dict(a0=a0 - 1 if p <= a[0] + 1e-3 else p, a1=a1 + 1 if q >= a[1] - 1e-3 else q, y0=-1, y1=99))
                # tepi terbuka: lantai menerus melewati celah dinding
                if ax == "x":
                    box("SWAP_Lantai_" + k, "Lantai", fm, p, q, L["y"] - 0.04, L["y"], s[0], s[1], "Lantai_" + k)
                else:
                    box("SWAP_Lantai_" + k, "Lantai", fm, s[0], s[1], L["y"] - 0.04, L["y"], p, q, "Lantai_" + k)
            strip("SWAP_Dinding_" + k, "Struktur", wm, ax, a0, a1, s[0], s[1], L["y"] - 0.04, U["top"], hl, "Dinding_" + k)
    x0, x1, d0, d1 = r["rects"][0]
    px, pd = r.get("pusat", [(x0 + x1) / 2, (d0 + d1) / 2])
    empty("HOTSPOT_" + k, "Penanda", (px, pd, L["y"] + 1.4), judul=r["judul"], luas_m2=round(area(r), 1), deskripsi=r["desk"], lantai=r["lt"], ruang=r["judul"])

# ================================================================ cangkang luar
front = holes_for("all", "x", DF, DF + 0.075)
strip("SWAP_Dinding_Luar", "Struktur", "Dinding_Luar", "x", 0, LB, DF, DF + 0.075, 0, Y2, front)
strip("SWAP_Dinding_Luar", "Struktur", "Dinding_Luar", "x", 0, LB, D2 - 0.075, D2, LV[2]["y"] - 0.04, Y2, holes_for("all", "x", D2 - 0.075, D2))
strip("SWAP_Dinding_Luar", "Struktur", "Dinding_Luar", "x", 0, LB, DB - 0.075, DB, 0, Y1 + 0.35, holes_for("all", "x", DB - 0.075, DB))
for s0, s1 in [(0, 0.075), (LB - 0.075, LB)]:
    sh = holes_for("all", "d", s0, s1)
    strip("SWAP_Dinding_Luar", "Struktur", "Dinding_Luar", "d", DF, D2, s0, s1, 0, Y2, sh)
    strip("SWAP_Dinding_Luar", "Struktur", "Dinding_Luar", "d", D2, DB, s0, s1, 0, Y1 + 0.35, sh)
box("STRUKTUR_Pelat", "Struktur", "Beton_Halus", 0.075, LB - 0.075, 0, 0.16, DF + 0.075, DB - 0.075)
box("STRUKTUR_BalokVoid", "Struktur", "Dinding_Dalam", 5.6, 11.85, LV[0]["ceil"], LV[1]["y"], 10.0, 10.15)
box("STRUKTUR_BalokVoid", "Struktur", "Dinding_Dalam", 5.45, 5.6, LV[0]["ceil"], LV[1]["y"], 4.65, 10.15)

# ================================================================ tangga
for s in D["tangga"]:
    x0, x1 = s["x"]
    R = (s["y"][1] - s["y"][0]) / s["n"]
    sign = 1 if s["ke"] > s["dari"] else -1
    tr = abs(s["ke"] - s["dari"]) / (s["n"] - 1)
    for i in range(s["n"] - 1):
        dA, dB = s["dari"] + sign * i * tr, s["dari"] + sign * (i + 1) * tr
        top = s["y"][0] + (i + 1) * R
        box("TANGGA_Anak", "Fixture", "Lantai_Marmer", x0, x1, top - 0.04, top, min(dA, dB), max(dA, dB))
        box("TANGGA_Badan", "Fixture", "Dinding_Dalam", x0, x1, s["y"][0] - 0.04, top - 0.04, min(dA, dB), max(dA, dB))
    e0, e1 = s["dari"], s["ke"]
    box("TANGGA_Bordes", "Fixture", "Lantai_Marmer", x0, x1, s["y"][1] - 0.04, s["y"][1], min(e1, e1 + sign * 0.4), max(e1, e1 + sign * 0.4))
    box("TANGGA_Bordes", "Fixture", "Lantai_Marmer", x0, x1, s["y"][0] - 0.04, s["y"][0], min(e0, e0 - sign * 0.35), max(e0, e0 - sign * 0.35))

# ---- railing kaca
for p in D["pagar_kaca"]:
    y = LV[p["lt"]]["y"]
    a0, a1 = p["a"]
    c = p["at"]
    if p["ax"] == "x":
        box("KACA_Railing" + p["id"], "Bukaan", "Kaca", a0, a1, y + 0.1, y + p["h"], c - 0.01, c + 0.01)
        box("DETAIL_Pegangan", "Fixture", "Krom", a0, a1, y + p["h"], y + p["h"] + 0.04, c - 0.03, c + 0.03)
    else:
        box("KACA_Railing" + p["id"], "Bukaan", "Kaca", c - 0.01, c + 0.01, y + 0.1, y + p["h"], a0, a1)
        box("DETAIL_Pegangan", "Fixture", "Krom", c - 0.03, c + 0.03, y + p["h"], y + p["h"] + 0.04, a0, a1)

# ================================================================ bukaan: kusen, kaca, daun pintu
doors = []
for o in OPEN:
    L = LV[o["lt"]]
    y0, y1 = L["y"] + o["y"][0], L["y"] + o["y"][1]
    a0, a1 = o["a"]
    c = o["at"]
    k = o["k"]

    def along(p0, p1, q0, q1, yy0, yy1, name, matname):
        if o["ax"] == "x":
            box(name, "Bukaan", matname, p0, p1, yy0, yy1, q0, q1)
        else:
            box(name, "Bukaan", matname, q0, q1, yy0, yy1, p0, p1)

    if o["y"][0] == 0:
        along(a0, a1, c - h, c + h, L["y"] - 0.04, L["y"], "AMBANG_" + o["id"], "Travertine" if o.get("ext") else "Lantai_Marmer")
    if k == "bukaan":
        continue
    kus = "Kusen_Merah" if (o.get("merah") or k == "pintuDepan") else "Kabinet_Putih" if k == "pintu" else "Alu_Hitam"
    if k == "roster":
        x = a0
        while x < a1 - 0.01:
            y = y0
            while y < y1 - 0.01:
                along(x, x + 0.2, c - h, c + h, y, y + 0.025, "KUSEN_Roster", "Roster")
                along(x, x + 0.025, c - h, c + h, y, y + 0.2, "KUSEN_Roster", "Roster")
                y += 0.2
            x += 0.2
        continue
    fw, fd = 0.05, 0.08
    nm = "KUSEN_" + o["id"]
    along(a0, a0 + fw, c - fd / 2, c + fd / 2, y0, y1, nm, kus)
    along(a1 - fw, a1, c - fd / 2, c + fd / 2, y0, y1, nm, kus)
    along(a0, a1, c - fd / 2, c + fd / 2, y1 - fw, y1, nm, kus)
    if k in ("jendela", "geser"):
        along(a0, a1, c - fd / 2, c + fd / 2, y0, y0 + fw, nm, kus)
        for i in range(1, o.get("cols", 1)):
            x = a0 + (a1 - a0) * i / o.get("cols", 1)
            along(x - 0.025, x + 0.025, c - fd / 2, c + fd / 2, y0, y1, nm, kus)
        along(a0 + fw, a1 - fw, c - 0.005, c + 0.005, y0 + fw, y1 - fw, "KACA_" + o["id"], "Kaca_Buram" if o.get("buram") else "Kaca")
    if k in ("pintu", "pintuDepan"):
        w, H = a1 - a0 - 0.1, y1 - y0 - 0.06
        sw = o["sw"]
        if o["ax"] == "x":
            hx, hy = (a0 + 0.05 if sw > 0 else a1 - 0.05), c
            ang = 0 if sw > 0 else math.pi
        else:
            hx, hy = c, (a1 - 0.05 if sw > 0 else a0 + 0.05)
            ang = -math.pi / 2 if sw > 0 else math.pi / 2
        doors.append((o, hx, hy, y0 + 0.005, w, H, ang))

for o, hx, hy, hz, w, H, ang in doors:
    # daun pintu: origin di engsel, diekspor dalam posisi TERTUTUP (userData.sudut_buka_deg = sudut buka ke dalam rumah)
    me = bpy.data.meshes.new("PINTU_" + o["id"] + "_Daun")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((w / 2, 0, H / 2)) @ Matrix.Diagonal((w, 0.04, H, 1.0)))
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat("Kayu_Pintu_Depan" if o["k"] == "pintuDepan" else "Pintu_Dalam" if o.get("putih") else "Kayu_Pintu"))
    ob = bpy.data.objects.new("PINTU_" + o["id"], me)
    ob.location = (hx, hy, hz)
    ob.rotation_euler = (0, 0, ang)
    ob["sudut_buka_deg"] = 90
    groups["Bukaan"].objects.link(ob)

# ================================================================ fasad, halaman depan
WH = META["tembok_depan_tinggi"]
box("LUAR_BalkonTerasAtas", "Luar", "Lantai_Marmer", 0.075, 5.6, 2.77, LV[1]["y"], 0.1, DF)
box("LUAR_TerasTepi", "Luar", "Putih", 0.075, 5.6, 2.69, 2.77, 0.1, DF)
strip("SWAP_Dinding_Luar", "Struktur", "Dinding_Luar", "d", 0.1, DF, 0, 0.15, 0, 2.77, [])
strip("LUAR_PilarCarport", "Luar", "Travertine", "d", 0.25, DF, 5.45, 5.6, 0, 2.77, holes_for("all", "d", 5.45, 5.6))
box("LUAR_Carport", "Luar", "Lantai_Garasi", 0.15, 5.45, 0, 0.15, 0, DF)
box("LUAR_PilarGerbang", "Luar", "Travertine", 0, 0.2, 0, WH + 0.1, 0, 0.3)
box("LUAR_PilarGerbang", "Luar", "Travertine", 5.2, 6.4, 0, WH + 0.1, 0, 0.3)
box("LUAR_TembokDepan", "Luar", "Travertine", 6.4, LB, 0, WH, 0.02, 0.28)
box("LUAR_TembokDepan", "Luar", "Putih", 5.15, LB, WH, WH + 0.08, 0, 0.32)
box("LUAR_TamanDepan", "Luar", "Charcoal", 6.4, 11.9, 0, 0.1, 0.28, DF - 0.05)
box("LUAR_TamanDepan", "Luar", "Rumput", 6.5, 11.8, 0.1, 0.11, 0.38, 3.2)
box("LUAR_Teras", "Luar", "Lantai_Marmer", 5.6, 11.8, 0, 0.15, 3.2, DF)
box("LUAR_Teras", "Luar", "Lantai_Marmer", 5.6, 6.4, 0, 0.15, 0.28, 3.2)
box("LUAR_BalkonUtama", "Luar", "Putih", 6.2, 10.0, 5.62, LV[2]["y"], 3.45, DF)
y = 7.95
while y < 8.65:
    box("LUAR_Louver", "Luar", "Louver", 6.2, 10.0, y, y + 0.09, DF - 0.08, DF - 0.01)
    y += 0.14
box("LUAR_LouverBingkai", "Luar", "Charcoal", 6.15, 10.05, 7.88, 8.72, DF - 0.1, DF - 0.07)
box("LUAR_LisFasad", "Luar", "Putih", 0, LB, LV[1]["top"] - 0.1, LV[1]["top"] + 0.06, DF - 0.12, DF)
box("LUAR_LisFasad", "Luar", "Putih", 0, LB, LV[2]["top"] - 0.05, LV[2]["top"] + 0.1, DF - 0.2, DF)
# gerbang: dua daun (origin di engsel), rangka besi + kisi kayu, terbuka 80° (viewer: tombol "Pintu terbuka")
for nm, hx in (("PINTU_Gerbang_A", 0.2), ("PINTU_Gerbang_B", 2.7)):
    me = bpy.data.meshes.new(nm + "_Daun")
    bm = bmesh.new()
    wd, ht = 2.5, 2.3
    for (xa, xb, ya, yb) in [(0, wd, 0.05, 0.12), (0, wd, ht - 0.07, ht), (0, 0.06, 0.05, ht), (wd - 0.06, wd, 0.05, ht)]:
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(((xa + xb) / 2, 0, (ya + yb) / 2)) @ Matrix.Diagonal((xb - xa, 0.08, yb - ya, 1.0)))
    x = 0.13
    while x < wd - 0.1:
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((x + 0.04, 0, ht / 2)) @ Matrix.Diagonal((0.075, 0.03, ht - 0.2, 1.0)))
        x += 0.13
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat("Kayu_Gerbang"))
    ob = bpy.data.objects.new(nm, me)
    ob.location = (hx, 0.1, 0)
    ob.rotation_euler = (0, 0, 0)
    ob["sudut_buka_deg"] = 80
    groups["Bukaan"].objects.link(ob)

# ================================================================ atap perisai genteng (hip) + dak belakang
Ex0, Ex1, Ed0, Ed1, Ey, Er = -0.5, LB + 0.5, DF - 0.6, D2 + 0.65, Y2 + 0.12, Y2 + 1.75
mid, inset = (Ed0 + Ed1) / 2, (Ed1 - Ed0) / 2
rx0, rx1 = Ex0 + inset, Ex1 - inset
P = lambda x, d, y: (x, d, y)
roof = [
    (P(Ex0, Ed0, Ey), P(Ex1, Ed0, Ey), P(rx1, mid, Er)), (P(Ex0, Ed0, Ey), P(rx1, mid, Er), P(rx0, mid, Er)),
    (P(Ex1, Ed1, Ey), P(Ex0, Ed1, Ey), P(rx0, mid, Er)), (P(Ex1, Ed1, Ey), P(rx0, mid, Er), P(rx1, mid, Er)),
    (P(Ex0, Ed1, Ey), P(Ex0, Ed0, Ey), P(rx0, mid, Er)), (P(Ex1, Ed0, Ey), P(Ex1, Ed1, Ey), P(rx1, mid, Er)),
]
for a, b, c in roof:
    # (x, y, z=-d) -> (x, d, y) adalah rotasi murni, jadi urutan sudut sama dengan rumah.js (normal menghadap keluar)
    tri("ATAP_Genteng", "Atap", "Genteng_Atap", a, b, c)
box("ATAP_Soffit", "Atap", "Putih", Ex0, Ex1, Y2, Y2 + 0.12, Ed0, Ed1)
box("ATAP_Pelat", "Atap", "Beton_Halus", 0, 7.075, Y1, Y1 + 0.2, D2, DB)
box("ATAP_Pelat", "Atap", "Beton_Halus", 8.625, LB, Y1, Y1 + 0.2, D2, DB)
box("ATAP_Pelat", "Atap", "Beton_Halus", 7.075, 8.625, Y1, Y1 + 0.2, 14.575, DB)
box("ATAP_PelatMenara", "Atap", "Beton_Halus", 7.0, 8.7, Y2, Y2 + 0.2, 10.0, 14.65)
# dinding belakang menara tangga di atas dak: poros tangga tertutup
box("SWAP_Dinding_Luar", "Struktur", "Dinding_Luar", 7.0, 8.7, Y1, Y2, 14.5, 14.65)
box("ATAP_Parapet", "Atap", "Dinding_Luar", 0, LB, Y1 + 0.2, Y1 + 0.35, DB - 0.075, DB)
box("ATAP_Parapet", "Atap", "Dinding_Luar", 0, 0.075, Y1 + 0.2, Y1 + 0.35, D2, DB)
box("ATAP_Parapet", "Atap", "Dinding_Luar", LB - 0.075, LB, Y1 + 0.2, Y1 + 0.35, D2, DB)

# ================================================================ perabot massa utama (dasar modeling manual)
box("FURN_Mobil", "Furnitur", "Mobil_Hijau", 1.78, 3.42, 0.5, 1.12, 6.7, 10.6)
box("FURN_Mobil", "Furnitur", "Mobil_Hijau", 1.85, 3.35, 1.12, 1.62, 7.0, 8.9)
box("FURN_MejaMakan", "Furnitur", "Kayu_Pintu", 8.6, 10.4, 0.92, 0.96, 10.95, 11.85, None)
box("FURN_Sofa", "Furnitur", "Kulit_Maroon", 10.95, 11.8, 0.34, 0.9, 6.35, 8.25)
box("FURN_Sofa", "Furnitur", "Kulit_Maroon", 11.55, 11.8, 0.9, 1.5, 6.35, 8.25)

# ================================================================ penanda kamera
for n, (pos, tgt) in D["kamera"].items():
    # denah JSON memakai koordinat Three.js (x, y, z=-d); di Blender (x, d, tinggi)
    empty("CAM_" + n, "Penanda", (pos[0], -pos[2], pos[1]))
    empty("CAM_" + n + "_Target", "Penanda", (tgt[0], -tgt[2], tgt[1]))

flush()

# ================================================================ metadata & ekspor
scene["judul"] = META["judul"]
scene["catatan"] = "DATA DUMMY — proyeksi dari foto & listing; sumber: public/models/rumah-4/denah.json"
blend = os.path.join(OUT, "rumah4_v01.blend")
glb = os.path.join(OUT, "rumah4_v01.glb")
bpy.ops.wm.save_as_mainfile(filepath=blend)
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_extras=True, export_yup=True, export_apply=True,
                          use_selection=False, export_lights=False)
n_obj = len(bpy.data.objects)
print(f"[rumah4] {n_obj} objek, ruang={len(ROOMS)}, bukaan={len(OPEN)} -> {blend}, {glb}")
