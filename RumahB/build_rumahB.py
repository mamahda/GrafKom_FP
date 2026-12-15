"""Model Rumah 2, Kota Wisata Cibubur G33, based on listing photographs.

Run from any directory: blender -b -t 8 --python-exit-code 1 --python build_rumahB.py
Dimensions and plan are estimates. One unit is one metre. Origin is the
front-left lot corner. Blender facade faces -Y and exported glTF faces +Z.
"""
from math import ceil, cos, pi, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

OUT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene["status_model"] = "Rekonstruksi dari foto listing. Dimensi, denah, dan ruang tanpa foto adalah perkiraan."
scene["referensi"] = "public/images/rumah-2/01.jpeg sampai 08.jpeg"
scene["luas_tanah_listing_m2"] = 153
scene["luas_bangunan_listing_m2"] = 117

model = bpy.data.collections.new("Rumah B | G33")
stage = bpy.data.collections.new("Studio render")
scene.collection.children.link(model)
scene.collection.children.link(stage)
texture_scales = {}


def material(name, color, roughness=0.65, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return mat


def smooth_noise(rng, size, cells_x, cells_y):
    """Interpolate a periodic noise grid without visible seams in repeated UVs."""
    grid = rng.random((cells_y, cells_x), dtype=np.float32)
    x = np.arange(size) * cells_x / size
    y = np.arange(size)[:, None] * cells_y / size
    ix, iy = x.astype(int), y.astype(int)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    nx, ny = (ix + 1) % cells_x, (iy + 1) % cells_y
    return (1 - fy) * ((1 - fx) * grid[iy, ix] + fx * grid[iy, nx]) + fy * (
        (1 - fx) * grid[ny, ix] + fx * grid[ny, nx])


def packed_image(name, rgb, non_color=False):
    size = rgb.shape[0]
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    if non_color:
        image.colorspace_settings.name = "Non-Color"
    pixels = np.ones((size, size, 4), dtype=np.float32)
    pixels[:, :, :3] = rgb
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    return image


def apply_texture(mat, tone, scale, normal=None):
    texture_scales[mat.name] = scale
    shader = mat.node_tree.nodes.get("Principled BSDF")
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    linear = np.clip(tone, 0.02, 1)
    rgb = np.where(linear <= 0.0031308, 12.92 * linear, 1.055 * linear ** (1 / 2.4) - 0.055)
    albedo = nodes.new("ShaderNodeTexImage")
    albedo.image = packed_image(mat.name + " Albedo", rgb)
    links.new(albedo.outputs["Color"], shader.inputs["Base Color"])
    if normal is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = normal
        node = nodes.new("ShaderNodeNormalMap")
        node.inputs["Strength"].default_value = 0.45
        links.new(tex.outputs["Color"], node.inputs["Color"])
        links.new(node.outputs["Normal"], shader.inputs["Normal"])


plaster = material("Cat putih krem fasad", (0.81, 0.77, 0.66))
trim = material("Lis putih gading", (0.91, 0.88, 0.80))
grout = material("Nat batu", (0.39, 0.36, 0.30))
stones = [
    material("Batu kapur %02d" % i, color)
    for i, color in enumerate(
        [(0.64, 0.56, 0.42), (0.76, 0.69, 0.55), (0.61, 0.61, 0.54),
         (0.69, 0.66, 0.55), (0.53, 0.50, 0.42), (0.74, 0.62, 0.45)]
    )
]
metal = material("Besi coklat gelap", (0.061, 0.050, 0.043), 0.37, 0.5)
glazing = material("Kaca jendela dengan rona netral", (0.38, 0.45, 0.45), 0.20, 0.08)
glazing.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.39
glazing.diffuse_color[3] = 0.39
glazing.surface_render_method = "BLENDED"
recess = material("Ornamen pintu", (0.56, 0.50, 0.38))
roof = material("Genteng terakota tua", (0.29, 0.126, 0.077))
roof_shade = material("Genteng terakota selang", (0.34, 0.156, 0.096))
canopy = material("Panel kanopi warna tembaga", (0.36, 0.21, 0.137), 0.48)
canopy.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.57
canopy.diffuse_color[3] = 0.57
canopy.surface_render_method = "BLENDED"
step_mat = material("Keramik tangga", (0.60, 0.55, 0.46))
floor_mat = material("Keramik lantai", (0.74, 0.72, 0.65))
paving = material("Beton carport", (0.39, 0.37, 0.32))
paving_light = material("Batu pola carport", (0.60, 0.58, 0.51))
verge = material("Tanah berumput", (0.18, 0.24, 0.096))
leaf_a = material("Daun hijau", (0.17, 0.33, 0.059))
leaf_b = material("Daun hijau terang", (0.31, 0.42, 0.080))
backdrop = material("Latar pratinjau", (0.26, 0.28, 0.29))
interior_wall = material("Cat interior putih hangat", (0.81, 0.78, 0.70))
wood = material("Furnitur kayu cokelat", (0.29, 0.131, 0.064))
dark_wood = material("Lemari kayu gelap", (0.092, 0.054, 0.040))
fabric = material("Kain linen krem", (0.64, 0.57, 0.47))
curtain = material("Tirai kain warna pasir", (0.58, 0.41, 0.26))
upholstery = material("Kulit sofa hijau tua", (0.080, 0.112, 0.097))
porcelain = material("Porselen putih", (0.92, 0.91, 0.87), 0.27)
screen = material("Layar TV", (0.023, 0.031, 0.037), 0.31)
tile_joint = material("Nat keramik interior", (0.50, 0.47, 0.42))
stone_warm = material("Batu teras kuning kecokelatan", (0.49, 0.40, 0.29))
stone_pale = material("Batu teras krem", (0.66, 0.58, 0.45))
tile_border = material("Keramik terakota carport", (0.39, 0.17, 0.10))
linen = material("Katun putih kasur", (0.86, 0.84, 0.79))
patio_panel = material("Panel bening teras belakang", (0.64, 0.71, 0.72), 0.36)
patio_panel.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = 0.34
patio_panel.diffuse_color[3] = 0.34
patio_panel.surface_render_method = "BLENDED"

# Baked and embedded in the GLB for Blender and Three.js to use the same UV maps.
rng = np.random.default_rng(2026)
texture_size = 256
grain = smooth_noise(rng, texture_size, 64, 64) - 0.5
cloud = smooth_noise(rng, texture_size, 5, 7) - 0.5
mottle = smooth_noise(rng, texture_size, 17, 13) - 0.5
stone_height = 0.12 * grain + 0.25 * mottle + 0.20 * cloud
du = (np.roll(stone_height, 1, axis=1) - np.roll(stone_height, -1, axis=1)) * 1.3
dv = (np.roll(stone_height, 1, axis=0) - np.roll(stone_height, -1, axis=0)) * 1.3
vectors = np.stack((du, dv, np.ones_like(du)), axis=-1)
stone_normal = packed_image("Batu pahat Normal", vectors / np.linalg.norm(vectors, axis=-1, keepdims=True)
                             * 0.5 + 0.5, non_color=True)
streak = smooth_noise(rng, texture_size, 32, 3) - 0.5
for mat in (*stones, stone_warm, stone_pale):
    base = np.array(mat.diffuse_color[:3])
    variation = 1 + 0.42 * cloud + 0.19 * mottle + 0.10 * grain
    if mat in (stone_warm, stone_pale):
        variation += 0.23 * streak
    apply_texture(mat, variation[:, :, None] * base, (1.35, 1.1), stone_normal)

wood_grain = smooth_noise(rng, texture_size, 4, 58)
wood_fine = smooth_noise(rng, texture_size, 7, 107) - 0.5
wood_tone = 0.82 + 0.34 * wood_grain + 0.12 * wood_fine + 0.13 * cloud
apply_texture(wood, wood_tone[:, :, None] * np.array(wood.diffuse_color[:3]), (1.18, 0.52))

u, v = np.meshgrid(np.arange(texture_size) / texture_size, np.arange(texture_size) / texture_size)
quilt = np.cos(2 * pi * 9 * (u + v)) * np.cos(2 * pi * 9 * (u - v))
linen_tone = 1 + 0.065 * quilt + 0.06 * grain
apply_texture(linen, linen_tone[:, :, None] * np.array(linen.diffuse_color[:3]), (1.32, 1.32))
tile_tone = 1 + 0.09 * cloud + 0.07 * mottle + 0.06 * grain
apply_texture(floor_mat, tile_tone[:, :, None] * np.array(floor_mat.diffuse_color[:3]), (1.25, 1.25))

groups = {}
for name in ("GRP_Luar", "GRP_Lantai1", "GRP_Lantai2", "GRP_Atap"):
    collection = bpy.data.collections.new(name)
    model.children.link(collection)
    groups[name] = collection


def mesh(name, vertices, faces, mat, group, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    group.objects.link(obj)
    data.materials.append(mat)
    if bevel:
        edge = obj.modifiers.new("Bevel tepi", "BEVEL")
        edge.width = bevel
        edge.segments = 2
        obj.modifiers.new("Normal bidang", "WEIGHTED_NORMAL")
    return obj


def box(name, x0, x1, y0, y1, z0, z1, mat, group, bevel=0):
    x, y, z = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
    a, b, c = (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2
    vertices = [(-a, -b, -c), (a, -b, -c), (a, b, -c), (-a, b, -c),
                (-a, -b, c), (a, -b, c), (a, b, c), (-a, b, c)]
    obj = mesh(name, vertices, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
                               (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
               mat, group, bevel)
    obj.location = (x, y, z)
    if mat.name in texture_scales:
        uv = obj.data.uv_layers.new(name="UVMap")
        scale_u, scale_v = texture_scales[mat.name]
        axes = ((0, 1), (0, 1), (0, 2), (1, 2), (0, 2), (1, 2))
        for face, (axis_u, axis_v) in zip(obj.data.polygons, axes):
            for loop_index in face.loop_indices:
                point = Vector(vertices[obj.data.loops[loop_index].vertex_index]) + obj.location
                uv.data[loop_index].uv = (point[axis_u] / scale_u, point[axis_v] / scale_v)
    return obj


def beam(name, a, b, width, depth, mat, group):
    direction = Vector(b) - Vector(a)
    length = direction.length
    obj = box(name, -width / 2, width / 2, -depth / 2, depth / 2,
              -length / 2, length / 2, mat, group)
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    obj.location = (Vector(a) + Vector(b)) / 2
    return obj


def round_part(name, x, y, z, radius, depth, mat, group, vertical=False):
    ring = [(radius * cos(2 * pi * i / 28), radius * sin(2 * pi * i / 28)) for i in range(28)]
    vertices = [(x + u, y + v, z + offset) if vertical else (x + u, y + offset, z + v)
                for offset in (-depth / 2, depth / 2) for u, v in ring]
    faces = [tuple(reversed(range(28))), tuple(range(28, 56))]
    faces.extend((i, (i + 1) % 28, (i + 1) % 28 + 28, i + 28) for i in range(28))
    if not vertical:
        faces = [tuple(reversed(face)) for face in faces]
    return mesh(name, vertices, faces, mat, group, min(depth / 4, 0.008))


def front_prism(name, section, y0, y1, mat, group, bevel=0):
    """Extrude a counterclockwise XZ section away from the street."""
    n = len(section)
    vertices = [(x, y, z) for y in (y0, y1) for x, z in section]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    faces.extend((i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n))
    return mesh(name, vertices, faces, mat, group, bevel)


def arch_points(cx, spring, radius, count=24):
    return [(cx + radius * cos(pi * i / count), spring + radius * sin(pi * i / count))
            for i in range(count + 1)]


def arch_band(name, cx, spring, inside, outside, y0, y1, mat, group):
    inner = arch_points(cx, spring, inside)
    outer = arch_points(cx, spring, outside)
    vertices = [(x, y, z) for y in (y0, y1) for x, z in inner + outer]
    n = len(inner)
    faces = []
    for i in range(n - 1):
        faces.extend(((i, n + i, n + i + 1, i + 1),
                      (2*n + i, 2*n + i + 1, 3*n + i + 1, 3*n + i),
                      (i, i + 1, 2*n + i + 1, 2*n + i),
                      (n + i, 3*n + i, 3*n + i + 1, n + i + 1)))
    faces.extend(((0, 2*n, 3*n, n), (n-1, 2*n-1, 4*n-1, 3*n-1)))
    return mesh(name, vertices, faces, mat, group, 0.005)


def facade_wall(name, left, right, y0, bottom, top, openings, group):
    """Make window and door openings through the wall."""
    cursor = left
    for start, end, sill, head in sorted(openings):
        if start > cursor:
            box(name, cursor, start, y0, y0 + 0.18, bottom, top, plaster, group)
        if sill > bottom:
            box(name, start, end, y0, y0 + 0.18, bottom, sill, plaster, group)
        if head < top:
            box(name, start, end, y0, y0 + 0.18, head, top, plaster, group)
        cursor = end
    if cursor < right:
        box(name, cursor, right, y0, y0 + 0.18, bottom, top, plaster, group)


partition_thickness = 0.12


def partition(name, axis, fixed, start, end, base, top, group, doorway=None):
    """Build a wall along X or Y, with an optional clear doorway."""
    def section(suffix, a, b, z0, z1, mat):
        far_face = fixed + partition_thickness
        bounds = (a, b, fixed, far_face) if axis == "X" else (fixed, far_face, a, b)
        box(name + suffix, *bounds, z0, z1, mat, group)

    if doorway is None:
        section("", start, end, base, top, interior_wall)
        return

    opening_start, opening_end = doorway
    head = base + 2.10
    section("", start, opening_start, base, top, interior_wall)
    section("", opening_end, end, base, top, interior_wall)
    section("_Ambang", opening_start, opening_end, head, top, interior_wall)
    frame_head = head - 0.05
    section("_Kusen", opening_start, opening_start + 0.045, base, frame_head, trim)
    section("_Kusen", opening_end - 0.045, opening_end, base, frame_head, trim)
    section("_Kusen", opening_start, opening_end, frame_head, head, trim)


def window(name, x0, x1, y, z0, z1, cols, rows, group, surround=True):
    if surround:
        for left, right in ((x0 - 0.09, x0 + 0.01), (x1 - 0.01, x1 + 0.09)):
            box(name + "_Lis", left, right, y - 0.09, y + 0.02, z0 - 0.09, z1 + 0.09, trim, group, 0.009)
        for base, top in ((z0 - 0.09, z0 + 0.01), (z1 - 0.01, z1 + 0.09)):
            box(name + "_Lis", x0, x1, y - 0.09, y + 0.02, base, top, trim, group, 0.009)
    box(name + "_Kaca", x0, x1, y + 0.057, y + 0.08, z0, z1, glazing, group)
    mullion_half = 0.023
    frame_front = y - 0.008
    span = (x1 - x0) / cols
    for i in range(cols + 1):
        x = x0 + span * i
        box(name + "_Kusen", x - mullion_half, x + mullion_half,
            frame_front, y + 0.057, z0, z1, trim, group, 0.003)
    for i in range(rows + 1):
        z = z0 + (z1 - z0) * i / rows
        for column in range(cols):
            a, b = x0 + span * column + mullion_half, x0 + span * (column + 1) - mullion_half
            box(name + "_Kusen", a, b, frame_front, y + 0.057, z - mullion_half, z + mullion_half,
                trim, group, 0.003)


def balusters(name, x0, x1, y, bottom, top, count, mat, group, thickness):
    for z in (bottom, top):
        box(name + "_Palang", x0, x1, y - thickness, y + thickness,
            z - thickness, z + thickness, mat, group, 0.006)
    for i in range(count + 1):
        x = x0 + (x1 - x0) * i / count
        w = thickness if i in (0, count) else thickness * 0.44
        box(name + "_Jeruji", x - w, x + w, y - w, y + w,
            bottom, top, mat, group)


def sloped_roof(name, x0, x1, front, back, eave, ridge):
    roof_group = groups["GRP_Atap"]
    middle = (front + back) / 2
    box(name + "_Soffit", x0, x1, front, back, eave - 0.15, eave, trim, roof_group, 0.024)
    slope_vertices = [(x, y, z) for x in (x0, x1)
                      for y, z in ((front, eave), (middle, ridge), (back, eave))]
    mesh(name + "_Badan", slope_vertices,
         [(0, 3, 4, 1), (1, 4, 5, 2), (0, 1, 2), (5, 4, 3), (0, 2, 5, 3)], roof, roof_group)
    vertices, faces = [], []
    count = round((x1 - x0) / 0.20)
    for ya, yb, za, zb in ((front - 0.020, middle, eave, ridge),
                           (middle, back + 0.020, ridge, eave)):
        rows = ceil((yb - ya) / 0.35)
        for row in range(rows):
            for column in range(count):
                a = x0 + (x1 - x0) * column / count
                b = x0 + (x1 - x0) * (column + 1) / count
                start = len(vertices)
                samples = 5
                for fraction, lip in ((row / rows, 0.007), ((row + 1) / rows, 0.0)):
                    y, z = ya + (yb - ya) * fraction, za + (zb - za) * fraction + lip
                    for point in range(samples):
                        t = point / (samples - 1)
                        vertices.append((a + (b - a) * t, y, z + 0.015 + 0.045 * sin(pi * t)))
                for point in range(samples - 1):
                    j = start + point
                    faces.append((j, j + 1, j + samples + 1, j + samples))
    tiles = mesh(name + "_ProfilGenteng", vertices, faces, roof, roof_group)
    tiles.data.materials.append(roof_shade)
    for face in tiles.data.polygons:
        face.material_index = int(face.index // 4 % 17 in (2, 5, 12))
        face.use_smooth = True
    beam(name + "_Nok", (x0, middle, ridge + 0.066), (x1, middle, ridge + 0.066),
         0.15, 0.13, roof, roof_group)


outside, lower, upper = (groups[name] for name in ("GRP_Luar", "GRP_Lantai1", "GRP_Lantai2"))
left, right = 0.35, 8.65
front, back = 4.55, 13.25
ground, level, ceiling = 0.26, 3.35, 6.20

# Site: a 9 x 17 m working assumption for the listed 153 m².
box("LUAR_Kavling", 0, 9, 0, 17, -0.16, 0, verge, outside, 0.022)
box("LUAR_Carport", 5.79, 8.73, 0.12, front, 0, 0.075, paving, outside)
for x0, x1, y0, y1 in ((5.79, 5.93, 0.12, front), (8.59, 8.73, 0.12, front),
                       (5.93, 8.59, 0.12, 0.27)):
    box("LUAR_PolaCarport", x0, x1, y0, y1, 0.075, 0.080, tile_border, outside)
for row in range(7):
    for column in range(4):
        x, y = 6.26 + column * 0.67, 0.59 + row * 0.58
        d = 0.29
        mesh("LUAR_PolaCarport", [(x - d, y, 0.08), (x, y - d, 0.08),
             (x + d, y, 0.08), (x, y + d, 0.08)], [(0, 1, 2, 3)], paving_light, outside)
box("LUAR_Teras", 2.91, 5.60, 3.49, front, 0.0, ground, step_mat, outside, 0.012)
box("AMBANG_Teras", 3.25, 5.26, 3.25, 3.49, 0.0, 0.13, step_mat, outside, 0.012)
box("LUAR_JalurMasuk", 3.64, 4.94, 0.18, 3.25, 0.0, 0.06, paving_light, outside)
box("LUAR_Pagar_Dudukan", 0.04, 5.79, 0.07, 0.29, 0.0, 0.32, plaster, outside, 0.018)
balusters("LUAR_Pagar", 0.22, 5.75, 0.19, 0.37, 1.48, 47, metal, outside, 0.043)
for x0, x1 in ((5.84, 7.31), (7.36, 8.81)):
    balusters("LUAR_Gerbang", x0, x1, 0.16, 0.16, 1.49, 13, metal, outside, 0.045)
for x in (0.10, 5.78, 8.88):
    box("LUAR_PilarPagar", x - 0.10, x + 0.10, 0.07, 0.30, 0.0, 1.54, plaster, outside, 0.014)

# Foto 03 dan 07 memperlihatkan tembok batu dengan dinding plester di sisinya.
# Tinggi batas samping dan transisi menuju halaman belakang masih perkiraan.
side_wall_height = 1.75
rear_wall_height = 2.70
rear_wall_face = 16.82
wall_cap_height = 0.065
boundary_segments = (
    ("Kiri", 0.0, 0.18, 0.30, back, side_wall_height, plaster),
    ("Kanan", 8.82, 9.0, 0.30, back, side_wall_height, plaster),
    ("Kiri_HalamanBelakang", 0.0, 0.18, back, rear_wall_face, rear_wall_height, plaster),
    ("Kanan_HalamanBelakang", 8.82, 9.0, back, rear_wall_face, rear_wall_height, plaster),
    ("Belakang", 0.0, 9.0, rear_wall_face, 17.0, rear_wall_height, grout),
)
for side, x0, x1, y0, y1, height, wall_material in boundary_segments:
    box("LUAR_TembokBatas_" + side, x0, x1, y0, y1, 0.0,
        height - wall_cap_height, wall_material, outside)
    box("LUAR_TutupTembokBatas_" + side, x0, x1, y0, y1, height - wall_cap_height,
        height, trim, outside)

stone_width = 0.45
course_height = (rear_wall_height - wall_cap_height) / 12
for row in range(12):
    z = row * course_height
    offset = (row % 2) * stone_width / 2
    for column in range(ceil((8.82 - 0.18 + offset) / stone_width)):
        x = 0.18 + column * stone_width - offset
        x0, x1 = max(0.18, x), min(8.82, x + stone_width)
        if x1 - x0 > 0.012:
            stone = (stone_pale, stone_warm, stones[3], stone_pale, stones[0])[
                (column * 7 + row * 11 + column // 3) % 5]
            box("LUAR_BatuTembokBelakang", x0 + 0.004, x1 - 0.004,
                rear_wall_face - 0.018, rear_wall_face, z + 0.004,
                z + course_height - 0.004, stone, outside, 0.003)

# Fasad, windows and real openings. The two bays flank a projecting stone portal.
garage = (6.05, 8.31, ground, 2.56)
entry = (3.65, 5.26, ground, 2.62)
front_window = (0.86, 2.69, 0.69, 2.41)
facade_wall("Dinding_Depan_L1", left, right, front, ground, level, [front_window, entry, garage], lower)
window("Jendela_Depan_L1", *front_window[:2], front, *front_window[2:], 4, 2, lower)
for side, x0, x1, hinge_x in (("Kiri", 3.81, 4.447, 3.81), ("Kanan", 4.462, 5.10, 5.10)):
    hinge = bpy.data.objects.new("PINTU_Engsel_" + side, None)
    lower.objects.link(hinge)
    hinge.location = (hinge_x, front + 0.10, ground)
    pieces = [box("PINTU_Daun_" + side, x0, x1, front + 0.07, front + 0.13, ground, 2.27, trim, lower, 0.012)]
    for fraction in (0.26, 0.74):
        x = x0 + fraction * (x1 - x0)
        for z, height in ((0.48, 0.38), (0.96, 0.56), (1.63, 0.46)):
            pieces.append(box("PINTU_PanelDepan", x - 0.115, x + 0.115, front + 0.055, front + 0.075,
                              z, z + height, trim, lower, 0.014))
    for z in (0.55, 1.40):
        pieces.append(box("PINTU_PanelDalam", x0 + 0.05, x1 - 0.05, front + 0.127, front + 0.15,
                          z, z + 0.65, trim, lower, 0.016))
    handle_x = x1 - 0.07 if side == "Kiri" else x0 + 0.07
    for y0 in (front + 0.014, front + 0.121):
        pieces.append(box("PINTU_Gagang", handle_x - 0.025, handle_x + 0.025, y0, y0 + 0.059,
                          1.15, 1.35, metal, lower, 0.010))
    for part in pieces:
        part.parent = hinge
        part.location -= hinge.location
for x0, x1 in ((3.65, 3.81), (5.10, 5.26)):
    window("Kaca_SampingPintu", x0, x1, front, ground + 0.06, 2.27, 1, 4, lower, False)
window("Kaca_AtasPintu", 3.65, 5.26, front, 2.27, 2.62, 3, 1, lower, False)

x_center, spring = 4.44, 4.98
upper_windows = [(0.82, 1.68, 4.79, 5.42), (2.10, 2.96, 4.79, 5.42),
                 (6.04, 7.95, 3.83, 5.51)]
facade_wall("Dinding_Depan_L2", left, 3.44, front, level, ceiling, upper_windows[:2], upper)
facade_wall("Dinding_Depan_L2", 5.44, right, front, level, ceiling, upper_windows[2:], upper)
for i, (a, b, base, top) in enumerate(upper_windows):
    window("Jendela_Atas", a, b, front, base, top, 2 if i < 2 else 4, 2 if i < 2 else 3, upper)

door_radius, door_spring = 0.78, 4.88
door_left, door_right = x_center - door_radius, x_center + door_radius
for a, b in ((3.44, door_left), (door_right, 5.44)):
    box("Dinding_Balkon", a, b, front, front + 0.18, level, ceiling, plaster, upper)
door_curve = arch_points(x_center, door_spring, door_radius)
front_prism("Dinding_AtasBukaanBalkon", list(reversed(door_curve)) +
            [(door_right, ceiling), (door_left, ceiling)], front, front + 0.18, plaster, upper)
window("PintuKaca_Balkon", door_left, door_right, front, level, door_spring, 4, 2, upper, False)
front_prism("Kaca_KipasBalkon", door_curve, front + 0.06, front + 0.083, glazing, upper)
arch_band("Kusen_KipasBalkon", x_center, door_spring, door_radius - 0.028,
          door_radius + 0.074, front - 0.045, front + 0.061, trim, upper)
for i in range(1, 6):
    angle = pi * i / 6
    beam("Sirip_KacaKipas", (x_center, front + 0.028, door_spring),
         (x_center + door_radius * cos(angle), front + 0.028, door_spring + door_radius * sin(angle)),
         0.026, 0.028, trim, upper)

for x0, x1 in ((left, 3.17), (5.71, right)):
    for z, height, depth in ((3.27, 0.11, 0.21), (3.40, 0.12, 0.15), (5.91, 0.13, 0.21)):
        box("Lis_HorizontalFasad", x0, x1, front - depth, front + 0.025,
            z, z + height, trim, upper, 0.012)
for z in (0.90, 1.30, 1.70, 2.10, 2.50, 2.90):
    box("Nat_DindingDepan", left, 3.14, front - 0.006, front + 0.011,
        z, z + 0.012, recess, lower)
box("Luifel_Jendela", 0.69, 2.88, front - 0.43, front + 0.03, 2.52, 2.63, trim, lower, 0.015)
box("LUAR_AC_Unit", 0.92, 1.77, front - 0.36, front - 0.035, 2.71, 3.20, trim, outside, 0.027)
round_part("LUAR_AC_KisiBulat", 1.19, front - 0.37, 2.95, 0.19, 0.036, metal, outside)
for i in range(-5, 6):
    z = 2.95 + i * 0.029
    half = (0.18 ** 2 - (z - 2.95) ** 2) ** 0.5
    box("LUAR_AC_Kisi", 1.19 - half, 1.19 + half, front - 0.407, front - 0.388,
        z - 0.005, z + 0.005, trim, outside)
for x in (1.00, 1.65):
    beam("LUAR_AC_Dudukan", (x, front - 0.33, 2.69), (x, front - 0.04, 2.57), 0.041, 0.039, metal, outside)

# A solid cut-out portal, faced in individually coloured limestone courses.
portal_front = 3.86
arch_radius = 0.99
for x0, x1 in ((3.02, x_center - arch_radius), (x_center + arch_radius, 5.86)):
    for collection, z0, z1 in ((lower, ground, level), (upper, level, spring)):
        box("Pilar_Portal", x0, x1, portal_front, front + 0.01, z0, z1, grout, collection)
    for row in range(20):
        z0 = 0.27 + row * 0.23
        z1 = min(z0 + 0.221, spring - 0.10)
        if z1 <= z0:
            break
        joint = x0 + (x1 - x0) * (0.37 if row % 2 else 0.62)
        for i, (a, b) in enumerate(((x0, joint), (joint, x1))):
            # Split the course at the story boundary so visibility stays consistent.
            for collection, base, top in ((lower, z0, min(z1, level)), (upper, max(z0, level), z1)):
                if top > base:
                    box("Batu_Portal", a + 0.005, b - 0.005, portal_front - 0.024, portal_front + 0.014,
                        base, top, stones[(row*3 + i*2 + int(x0)) % len(stones)], collection, 0.004)
    box("Kapitel_Portal", x0 - 0.06, x1 + 0.055, portal_front - 0.08, front + 0.03,
        spring - 0.15, spring + 0.01, trim, upper, 0.012)
    x = (x0 + x1) / 2
    box("Lis_Tegak_Pilar", x - 0.032, x + 0.032, portal_front - 0.04, portal_front + 0.05,
        spring - 0.02, spring + 0.30, trim, upper)
portal_curve = arch_points(x_center, spring, arch_radius)
front_prism("Dinding_BukaanLengkung", [(3.02, spring)] + list(reversed(portal_curve)) +
            [(5.86, spring), (5.86, 6.58), (3.02, 6.58)], portal_front, front + 0.02, plaster, upper)
arch_band("Lis_Lengkung", x_center, spring, arch_radius - 0.023,
          arch_radius + 0.145, portal_front - 0.084, portal_front + 0.035, trim, upper)
arch_band("Profil_Lengkung", x_center, spring, arch_radius + 0.086,
          arch_radius + 0.12, portal_front - 0.105, portal_front - 0.077, trim, upper)
front_prism("BatuKunci_Lengkung", [(4.37, 6.02), (4.51, 6.02), (4.55, 6.24), (4.33, 6.24)],
            portal_front - 0.134, portal_front - 0.045, trim, upper, 0.01)
for z, width, depth in ((3.20, 1.89, 0.84), (3.32, 2.03, 0.95), (3.45, 2.13, 1.01)):
    box("LUAR_Balkon_Profil", x_center - width/2, x_center + width/2,
        front - depth, front + 0.04, z - 0.09, z + 0.035, trim, upper, 0.017)
box("LUAR_Balkon", 3.38, 5.50, 3.55, front + 0.05, level, 3.50, trim, upper)
balusters("LUAR_Balkon_Railing", 3.46, 5.42, 3.61, 3.52, 4.32, 17, trim, upper, 0.037)

# Two-story envelope with a real stairwell opening in the upper slab.
box("SWAP_Lantai_Lantai1", left, right, front, back, 0.06, ground, floor_mat, lower)
stair_x0, stair_x1, stair_y0, stair_y1 = 4.80, 5.84, 8.30, 11.94
inside_front, inside_back = front + 0.18, back - 0.18
upper_slabs = (
    (left + 0.18, stair_x0, inside_front, inside_back),
    (stair_x1, right - 0.18, inside_front, inside_back),
    (stair_x0, stair_x1, inside_front, stair_y0),
    (stair_x0, stair_x1, stair_y1, inside_back),
)
for x0, x1, y0, y1 in upper_slabs:
    box("SWAP_Lantai_Lantai2", x0, x1, y0, y1, level - 0.18, level, floor_mat, upper)
for collection, z0, z1 in ((lower, ground, level), (upper, level, ceiling)):
    for x0, x1 in ((left, left + 0.18), (right - 0.18, right)):
        box("Dinding_Samping", x0, x1, front + 0.18, back - 0.18, z0, z1, plaster, collection)
    box("Dinding_Belakang_Kanan", 7.70, right, back - 0.18, back, z0, z1, plaster, collection)
    if collection == lower:
        service_left, service_right = 6.04, 7.30
        facade_wall("Dinding_Belakang_L1", left, 7.70, inside_back, z0, z1,
                    [(service_left, service_right, ground, 2.48)], lower)
        for a, b in ((service_left, service_left + 0.045), (service_right - 0.045, service_right)):
            box("INT_KusenPintuServis", a, b, inside_back, back, ground, 2.48, trim, lower)
        window("INT_KacaAtasPintuServis", service_left, service_right, inside_back,
               2.18, 2.48, 2, 1, lower, False)
    else:
        facade_wall("Dinding_Belakang_Kiri", left, 5.90, back - 0.18, z0, z1,
                    [(1.20, 2.95, 4.22, 5.52)], upper)
        window("Jendela_KamarBelakang", 1.20, 2.95, back - 0.21, 4.22, 5.52, 3, 2, upper)
        box("Dinding_Belakang_L2", 5.90, 7.70, back - 0.18, back, z0, z1, plaster, collection)
step_count = 17
for i in range(step_count):
    y = stair_y0 + (stair_y1 - stair_y0) * i / step_count
    next_y = stair_y0 + (stair_y1 - stair_y0) * (i + 1) / step_count
    top = ground + (level - ground) * (i + 1) / step_count
    box("TANGGA_Anak_%02d" % (i + 1), stair_x0 + 0.10, stair_x1 - 0.10,
        y, next_y, top - 0.205, top, step_mat, lower, 0.008)
    if top - 0.20 > ground:
        box("TANGGA_Badan_%02d" % (i + 1), stair_x0 + 0.10, stair_x1 - 0.10, y, next_y,
            ground, top - 0.20, interior_wall, lower)
box("TANGGA_PenutupBelakang", stair_x0, stair_x1, stair_y1, stair_y1 + 0.025,
    ground, level, interior_wall, lower)
# Half-wall and dark cap alongside the straight stair in photo 04.
rail_height = 0.85
plaster_end = stair_y1 - (stair_y1 - stair_y0) * rail_height / (level - ground)
stair_wall = [(stair_x0, y, z) for y, z in (
    (stair_y0, ground), (stair_y1, ground), (stair_y1, level),
    (plaster_end, level), (stair_y0, ground + rail_height))]
mesh("TANGGA_DindingMiring", stair_wall + [(x + 0.10, y, z) for x, y, z in stair_wall],
     [(4, 3, 2, 1, 0), (5, 6, 7, 8, 9)] +
     [(i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)],
     interior_wall, lower)
beam("TANGGA_Pegangan", (stair_x0 + 0.05, stair_y0, ground + rail_height),
     (stair_x0 + 0.05, plaster_end, level), 0.12, 0.075, metal, lower)
# Keep the handrail usable on the final treads beside the landing guard.
beam("TANGGA_PeganganAtas", (stair_x0 + 0.09, plaster_end, level),
     (stair_x0 + 0.09, stair_y1, level + rail_height), 0.045, 0.045, metal, upper)
box("TANGGA_DindingKanan", stair_x1 - 0.10, stair_x1, stair_y0, stair_y1, ground, level,
    interior_wall, lower)
box("TANGGA_DindingKanan_L2", stair_x1 - 0.10, stair_x1, stair_y0, stair_y1, level, ceiling,
    interior_wall, upper)

# Guard the two exposed sides of the upper opening, leaving the top landing accessible.
guard_x, guard_y = stair_x0 - 0.03, stair_y0 - 0.03
guard_height = 0.98
for side, start, end in (
    ("Samping", (guard_x, guard_y), (guard_x, stair_y1)),
    ("Depan", (guard_x, guard_y), (stair_x1 - 0.04, guard_y)),
):
    for label, height in (("Pegangan", guard_height), ("PalangBawah", 0.09)):
        beam("TANGGA_Tralis_" + side + "_" + label,
             (*start, level + height), (*end, level + height), 0.055, 0.055, metal, upper)
    a, b = Vector(start), Vector(end)
    count = ceil((b - a).length / 0.112)
    for i in range(count + 1):
        if side == "Depan" and i == 0:
            continue
        x, y = a.lerp(b, i / count)
        half_width = 0.026 if i in (0, count) else 0.009
        box("TANGGA_Tralis_" + side + "_Jeruji", x - half_width, x + half_width,
            y - half_width, y + half_width, level, level + guard_height, metal, upper, 0.003)

# Partitions follow the listed three bedrooms and two bathrooms. Placement is estimated.
garage_back = 7.84
tv_wall_x = 5.93
stair_return_y = stair_y0 - partition_thickness
partition("INT_DindingGarasi", "Y", tv_wall_x, inside_front, stair_return_y,
          ground, level - 0.18, lower)
partition("INT_DindingBelakangGarasi", "X", garage_back, 6.05, right - 0.18, ground, level - 0.18, lower)
# Close the opening beside the TV while leaving the kitchen accessible behind the stair.
partition("INT_DindingSambunganTanggaTV", "X", stair_return_y, stair_x1 - 0.10,
          tv_wall_x + partition_thickness, ground, level - 0.18, lower)
lower_bath_front = 10.65
rear_bedroom_front = 9.52
upper_bath_front = 10.54
partition("INT_DindingMandiL1", "X", lower_bath_front, 0.53, 2.52, ground, level - 0.18, lower, (1.48, 2.28))
# Start the return walls at the far face of the cross walls so their visible faces never overlap.
partition("INT_DindingMandiL1", "Y", 2.40, lower_bath_front + partition_thickness,
          inside_back, ground, level - 0.18, lower)

for name, position, wall_start, wall_end, opening in (
    ("KamarDepanKiri", 8.14, 0.53, 3.48, (2.41, 3.31)),
    ("KamarDepanKanan", 8.14, 5.84, 8.47, (6.05, 6.95)),
    ("KamarBelakang", rear_bedroom_front, 0.53, 3.48, (2.48, 3.37)),
    ("MandiL2", upper_bath_front, 6.39, 8.47, (6.66, 7.48)),
):
    partition("INT_Dinding" + name, "X", position, wall_start, wall_end, level, ceiling, upper, opening)
for name, x, y0, y1 in (
    ("KamarDepanKiri", 3.36, inside_front, 8.14),
    ("KamarDepanKanan", 5.84, inside_front, 8.14),
    ("KamarBelakang", 3.36, rear_bedroom_front + partition_thickness, inside_back),
    ("MandiL2", 6.39, upper_bath_front + partition_thickness, inside_back),
):
    partition("INT_Dinding" + name, "Y", x, y0, y1, level, ceiling, upper)


def tile_joints(name, regions, z, group):
    vertices, faces = [], []
    pitch, half_joint = 0.55, 0.003

    def add_strip(x0, x1, y0, y1):
        start = len(vertices)
        vertices.extend((x, y, z + 0.001) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)))
        faces.append(tuple(range(start, start + 4)))

    for x0, x1, y0, y1 in regions:
        for column in range(ceil(x0 / pitch), ceil(x1 / pitch)):
            x = column * pitch
            add_strip(max(x0, x - half_joint), min(x1, x + half_joint), y0, y1)
        for row in range(ceil(y0 / pitch), ceil(y1 / pitch)):
            y = row * pitch
            add_strip(x0, x1, max(y0, y - half_joint), min(y1, y + half_joint))
    mesh(name, vertices, faces, tile_joint, group)


tile_joints("INT_NatLantai1", ((0.53, 5.93, inside_front, inside_back),
                              (5.93, 8.47, stair_y0, inside_back)), ground, lower)
tile_joints("INT_NatLantai2", upper_slabs, level, upper)


def furniture(name, group, x, y, floor, parts, across=False):
    for detail, offset_x, offset_y, z0, w, d, h, mat in parts:
        if across:
            offset_x, offset_y, w, d = offset_y, offset_x, d, w
        box(name + "_" + detail, x + offset_x, x + offset_x + w,
            y + offset_y, y + offset_y + d, floor + z0, floor + z0 + h, mat, group, 0.022)


def bed(name, x, y, width, across=False):
    depth = 2.02
    furniture(name, upper, x, y, level, [
        ("Rangka", 0, 0, 0.06, width, depth, 0.24, wood),
        ("Kasur", 0.035, 0.02, 0.29, width - 0.07, depth - 0.09, 0.26, linen),
        ("Sandaran", 0, depth - 0.07, 0.10, width, 0.10, 0.91, wood),
        *[("Bantal", width * offset, depth - 0.49, 0.54, width * 0.36, 0.36, 0.10, linen)
          for offset in (0.09, 0.55)],
        *[("Laci", 0.075, offset, 0.12, 0.025, 0.56, 0.13, dark_wood)
          for offset in (0.12, 0.72, 1.32)],
    ], across=across)


def curtains(name, x0, x1, y, sill, head, group):
    beam(name + "_Rel", (x0 - 0.08, y, head), (x1 + 0.08, y, head), 0.033, 0.032, dark_wood, group)
    for anchor, direction in ((x0, 1), (x1, -1)):
        vertices, faces = [], []
        columns = 33
        for row in range(13):
            t = row / 12
            width = 0.38 - 0.15 * sin(pi * t) ** 2
            for column in range(columns):
                s = column / (columns - 1)
                wave = cos(s * 8 * pi + 0.22 * sin(t * pi))
                vertices.append((anchor + direction * s * width,
                                 y + 0.024 * sin(pi * t) + 0.037 * wave,
                                 sill + (head - sill) * t + 0.011 * wave * (1 - t)))
        for row in range(12):
            for column in range(columns - 1):
                a = row * columns + column
                face = (a, a + 1, a + columns + 1, a + columns)
                faces.append(face if direction == 1 else face[::-1])
        drape = mesh(name + "_Lipatan", vertices, faces, curtain, group)
        for face in drape.data.polygons:
            face.use_smooth = True


# Living room, dining table, and service area.
curtains("INT_TiraiPintu", 3.48, 5.41, 4.83, 0.34, 2.62, lower)
curtains("INT_TiraiJendela", 0.78, 2.77, 4.83, 0.66, 2.52, lower)
furniture("INT_Sofa", lower, 0.69, 5.33, ground, [
    ("Dasar", 0, 0, 0.07, 0.86, 2.20, 0.31, upholstery),
    ("Sandaran", 0, 0, 0.28, 0.18, 2.20, 0.53, upholstery),
    *[("Bantalan", 0.17, y, 0.37, 0.65, 0.88, 0.14, upholstery) for y in (0.19, 1.12)],
    *[("Lengan", 0.10, y, 0.34, 0.76, 0.18, 0.27, upholstery) for y in (0, 2.02)],
])
box("INT_MejaKopi", 1.88, 2.54, 5.85, 7.00, ground + 0.37, ground + 0.44, wood, lower, 0.025)
box("INT_KakiMejaKopi", 2.02, 2.42, 6.06, 6.78, ground, ground + 0.38, dark_wood, lower, 0.024)
box("INT_KonsolTV", 5.41, 5.91, 5.58, 7.45, ground + 0.05, ground + 0.55, wood, lower, 0.016)
box("INT_KonsolTV_Atas", 5.37, 5.93, 5.53, 7.50, ground + 0.64, ground + 0.69, wood, lower, 0.018)
for y in (5.57, 6.20, 6.81, 7.45):
    box("INT_KonsolTV_Penyekat", 5.40, 5.90, y - 0.019, y + 0.019, ground + 0.55, ground + 0.65, wood, lower)
for y in (5.61, 6.07, 6.53, 6.99):
    box("INT_KonsolTV_Pintu", 5.37, 5.42, y, y + 0.44, ground + 0.09, ground + 0.54, wood, lower, 0.008)
box("INT_TV", 5.55, 5.64, 5.91, 7.13, ground + 0.70, ground + 1.40, screen, lower, 0.018)
box("INT_TV_Kaki", 5.47, 5.75, 6.27, 6.77, ground + 0.69, ground + 0.72, metal, lower, 0.012)
box("INT_MejaMakan", 1.00, 2.78, 8.10, 9.04, ground + 0.70, ground + 0.77, wood, lower, 0.030)
for x in (1.11, 2.56):
    for y in (8.19, 8.84):
        box("INT_KakiMejaMakan", x, x + 0.10, y, y + 0.10, ground, ground + 0.72, dark_wood, lower)
    for y, backrest in ((7.64, 7.64), (9.12, 9.49)):
        box("INT_KursiMakan", x - 0.10, x + 0.32, y, y + 0.44, ground + 0.42, ground + 0.47, fabric, lower)
        box("INT_SandaranKursi", x - 0.10, x + 0.32, backrest, backrest + 0.07,
            ground + 0.45, ground + 0.94, wood, lower)
        for leg_x in (x - 0.08, x + 0.25):
            for leg_y in (y + 0.02, y + 0.37):
                box("INT_KakiKursi", leg_x, leg_x + 0.045, leg_y, leg_y + 0.045,
                    ground, ground + 0.44, dark_wood, lower)
box("INT_KabinetDapur", 7.81, 8.46, 8.34, 11.30, ground, ground + 0.84, wood, lower, 0.018)
box("INT_BatuMejaDapur", 7.77, 8.47, 8.30, 11.36, ground + 0.84, ground + 0.91, paving_light, lower, 0.015)
box("INT_BakCuci", 7.95, 8.32, 10.38, 11.05, ground + 0.905, ground + 0.925, metal, lower, 0.015)
box("INT_KabinetAtasDapur", 8.07, 8.47, 8.44, 10.33, ground + 1.52, ground + 2.18, trim, lower, 0.016)

# Bedrooms in photos 02 and 06 anchor the furnishing palette.
bed("INT_KasurUtama", 6.35, 5.84, 1.54, across=True)
bed("INT_KasurDepan", 0.96, 5.47, 1.24)
bed("INT_KasurBelakang", 0.78, 10.36, 1.24)
curtains("INT_TiraiKamarUtama", 5.96, 8.03, 4.86, level + 0.38, 5.79, upper)
curtains("INT_TiraiKamarBelakang", 1.09, 3.06, 12.97, 4.13, 5.67, upper)
box("INT_AC_KamarUtama", 7.39, 8.30, 4.74, 4.99, 5.83, 6.11, trim, upper, 0.042)
box("INT_AC_KisiKamarUtama", 7.47, 8.22, 4.985, 5.013, 5.86, 5.90, screen, upper, 0.009)
for x, y in ((7.67, 7.51), (2.73, 5.05), (2.72, 11.39)):
    box("INT_Lemari", x, x + 0.60, y, y + 0.59, level, level + 2.12, dark_wood, upper, 0.019)
    box("INT_PeganganLemari", x + 0.28, x + 0.32, y - 0.026, y,
        level + 0.89, level + 1.22, metal, upper, 0.008)

for group, base, x, y in ((lower, ground, 0.78, 11.28), (upper, level, 7.32, 11.34)):
    box("INT_ToiletTangki", x, x + 0.46, y, y + 0.21, base + 0.32, base + 0.79, porcelain, group, 0.032)
    box("INT_ToiletDudukan", x + 0.035, x + 0.425, y + 0.15, y + 0.65, base + 0.11, base + 0.43,
        porcelain, group, 0.05)
    box("INT_Wastafel", x, x + 0.54, y + 1.00, y + 1.45, base + 0.74, base + 0.93,
        porcelain, group, 0.035)
    box("INT_PenyekatPancuran", x + 0.90, x + 0.94, y + 0.66, y + 1.62, base, base + 1.99,
        canopy, group)

# The tiled back patio and translucent canopy are visible in photos 03 and 07.
box("INT_LantaiTerasBelakang", 0.18, 8.82, back, rear_wall_face, 0.0, ground, grout, outside)
for row in range(6):
    for column in range(14):
        x, y = 0.18 + column * 8.64 / 14, back + row * (rear_wall_face - back) / 6
        box("INT_KeramikTerasBelakang", x + 0.003, x + 8.64 / 14 - 0.003, y + 0.003,
            y + (rear_wall_face - back) / 6 - 0.003, ground, ground + 0.015, floor_mat, outside)
for x in (0.29, 1.94, 3.59, 5.24, 6.89, 8.54):
    beam("INT_RangkaTerasBelakang", (x, back, 3.09), (x, rear_wall_face, 2.69), 0.08, 0.09, metal, outside)
for y in (back, 14.42, 15.61, rear_wall_face):
    z = 3.09 - 0.40 * (y - back) / (rear_wall_face - back)
    beam("INT_PalangTerasBelakang", (0.24, y, z), (8.59, y, z), 0.08, 0.09, metal, outside)
mesh("INT_PanelTerasBelakang", [(0.24, back, 3.14), (8.59, back, 3.14),
     (8.59, rear_wall_face, 2.74), (0.24, rear_wall_face, 2.74)], [(0, 1, 2, 3)], patio_panel, outside)
for x in (0.29, 3.59, 6.89):
    beam("INT_BresingTerasBelakang", (x, 14.42, 2.96), (x + 1.65, 15.61, 2.82), 0.07, 0.10, metal, outside)
box("INT_SoffitTerasBelakang", 7.52, 8.82, back, rear_wall_face, 2.60, 2.75, trim, outside, 0.012)
box("INT_BangkuTerasBelakang_Atas", 3.28, 5.15, 16.15, 16.59, ground + 0.51, ground + 0.57, wood, outside, 0.016)
for x in (3.29, 4.22, 5.08):
    box("INT_BangkuTerasBelakang_Rangka", x, x + 0.056, 16.18, 16.59,
        ground + 0.07, ground + 0.51, wood, outside, 0.011)
for z in (0.08, 0.26):
    box("INT_BangkuTerasBelakang_Rak", 3.34, 5.08, 16.18, 16.59,
        ground + z, ground + z + 0.049, wood, outside, 0.009)
box("INT_BangkuTerasBelakang_Pintu", 3.34, 4.20, 16.145, 16.18,
    ground + 0.12, ground + 0.49, wood, outside, 0.012)
box("INT_MesinCuci", 7.77, 8.41, 15.45, 16.15, ground, ground + 0.89, porcelain, outside, 0.027)
round_part("INT_MesinCuci_Bingkai", 8.09, 15.44, ground + 0.43, 0.225, 0.062, trim, outside)
round_part("INT_MesinCuci_Kaca", 8.09, 15.40, ground + 0.43, 0.171, 0.019, screen, outside)
round_part("INT_MesinCuci_Selektor", 7.93, 15.426, ground + 0.79, 0.039, 0.037, metal, outside)
round_part("INT_MejaTeras", 1.52, 15.28, ground + 0.73, 0.47, 0.05, dark_wood, outside, vertical=True)
for dx, dy in ((-0.29, -0.29), (-0.29, 0.29), (0.29, -0.29), (0.29, 0.29)):
    beam("INT_KakiMejaTeras", (1.52 + dx, 15.28 + dy, ground), (1.52 + dx * 0.75, 15.28 + dy * 0.75,
         ground + 0.71), 0.035, 0.035, metal, outside)
for y in (14.36, 15.96):
    box("INT_KursiTeras_Rangka", 1.28, 1.77, y, y + 0.41, ground + 0.40, ground + 0.46, metal, outside, 0.012)
    box("INT_KursiTeras_Bantal", 1.30, 1.75, y + 0.015, y + 0.39,
        ground + 0.46, ground + 0.51, fabric, outside, 0.02)
    backrest = y if y < 15.28 else y + 0.37
    box("INT_KursiTeras_Sandaran", 1.29, 1.76, backrest, backrest + 0.06,
        ground + 0.47, ground + 0.96, fabric, outside, 0.023)
    for x in (1.31, 1.72):
        for dy in (0.025, 0.35):
            box("INT_KakiKursiTeras", x, x + 0.032, y + dy, y + dy + 0.036,
                ground, ground + 0.44, metal, outside)

# Camera stops are empty nodes so Blender and the web viewer use the same positions.
for name, collection, eye, target in (
    ("TerasDepan", outside, (4.46, 3.62, ground + 1.53), (4.46, 5.46, ground + 1.41)),
    ("RuangTamu", lower, (4.60, 8.30, ground + 1.53), (2.99, 5.54, ground + 1.14)),
    ("RuangMakan", lower, (3.67, 9.85, ground + 1.52), (1.95, 8.60, ground + 0.82)),
    ("Tangga", lower, (5.35, 7.67, ground + 1.55), (5.35, 10.23, ground + 2.33)),
    ("Dapur", lower, (6.77, 11.72, ground + 1.53), (7.71, 9.48, ground + 1.05)),
    ("MandiBawah", lower, (1.86, 11.02, ground + 1.53), (1.13, 12.02, ground + 0.55)),
    ("KamarUtama", upper, (6.29, 7.78, level + 1.48), (7.73, 6.52, level + 0.96)),
    ("KamarDepan", upper, (2.93, 7.74, level + 1.49), (1.45, 5.85, level + 0.87)),
    ("KamarBelakang", upper, (2.94, 10.16, level + 1.50), (1.47, 11.64, level + 0.96)),
    ("MandiAtas", upper, (6.98, 10.94, level + 1.53), (7.61, 11.87, level + 0.58)),
    ("TerasBelakang", outside, (6.84, 13.65, ground + 1.53), (4.77, 16.26, ground + 1.26)),
):
    for suffix, point in (("Pos", eye), ("Target", target)):
        marker = bpy.data.objects.new(f"TUR_{name}_{suffix}", None)
        collection.objects.link(marker)
        marker.location = point
        marker.empty_display_size = 0.12

# Metal carport canopy with tinted sheeting.
def canopy_z(y):
    return 2.63 + (y - 0.30) * 0.166


for x in (5.83, 8.71):
    box("LUAR_TiangKanopi", x - 0.045, x + 0.045, 0.39, 0.49,
        0.07, canopy_z(0.44), metal, outside, 0.008)
for i in range(6):
    x = 5.76 + 3.04 * i / 5
    beam("LUAR_RangkaKanopi", (x, 0.31, canopy_z(0.31)), (x, front, canopy_z(front)),
         0.085, 0.12, metal, outside)
for i in range(7):
    y = 0.31 + (front - 0.31) * i / 6
    beam("LUAR_PalangKanopi", (5.74, y, canopy_z(y)), (8.81, y, canopy_z(y)),
         0.078, 0.13, metal, outside)
for i in range(11):
    x = 5.73 + 3.10 * i / 11
    y0, y1 = 0.29, front + 0.025
    w = 3.10 / 11
    columns = 13
    panel = [(x + w * col / (columns - 1), y, canopy_z(y) + 0.069 + 0.012 * cos(col * pi / 2))
             for y in (y0, y1) for col in range(columns)]
    faces = [(col, col + 1, col + columns + 1, col + columns) for col in range(columns - 1)]
    mesh("LUAR_PanelKanopi", panel, faces, canopy, outside)

sloped_roof("ATAP_Utama", 0.07, 8.93, 4.18, 13.43, 6.20, 7.08)
sloped_roof("ATAP_Portico", 2.77, 6.12, 3.52, 6.00, 6.67, 7.21)

def elephant_ears(x, y, base, scale, seed):
    root = Vector((x, y, base))
    for j in range(4):
        angle = seed * 1.3 + j * pi / 2
        out = Vector((cos(angle), sin(angle), 0))
        side = Vector((-sin(angle), cos(angle), 0))
        up = Vector((0, 0, 1))
        center = root + scale * (out * 0.32 + up * (0.83 + 0.13 * ((seed + j) % 4)))
        beam("LUAR_Tanaman_Batang", root, center, scale * 0.022, scale * 0.025, leaf_a, outside)
        outline = [(-0.15, 0), (-0.20, -0.15), (-0.08, -0.27), (0.14, -0.30), (0.34, -0.21),
                   (0.52, -0.10), (0.65, 0), (0.52, 0.10), (0.34, 0.21), (0.14, 0.30),
                   (-0.08, 0.27), (-0.20, 0.15)]
        vertices = [center] + [center + scale * (out * (long * 0.62) + side * wide
                    + up * (long * 0.76 - abs(wide) * 0.31)) for long, wide in outline]
        faces = [(0, i + 1, (i + 1) % len(outline) + 1) for i in range(len(outline))]
        blade = mesh("LUAR_Tanaman_Daun", vertices, faces, leaf_b if j % 2 else leaf_a, outside)
        for face in blade.data.polygons:
            face.use_smooth = True
        beam("LUAR_Tanaman_TulangDaun", center + up * 0.007, vertices[7] + up * 0.007,
             scale * 0.009, scale * 0.009, leaf_b, outside)


# Foto 01, 03: keladi di taman depan dan pot di depan tembok batu.
for i, (x, y, scale) in enumerate(((0.58, 1.04, 1.20), (1.32, 0.88, 0.96), (1.99, 1.15, 1.10),
                                  (2.68, 1.12, 1.02), (0.75, 2.20, 0.92), (2.54, 2.28, 0.81))):
    elephant_ears(x, y, 0.035, scale, i)
for i, (x, y, scale) in enumerate(((2.67, 16.37, 0.69), (2.20, 16.42, 0.52))):
    round_part("LUAR_Tanaman_Pot", x, y, ground + 0.15, 0.21, 0.30, paving, outside, vertical=True)
    elephant_ears(x, y, ground + 0.30, scale, i + 7)

# Save the editable model and export only the building/site geometry.
bpy.ops.object.select_all(action="DESELECT")
for obj in model.all_objects:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT / "rumahB_v01.glb"), export_format="GLB", use_selection=True)
bpy.ops.object.select_all(action="DESELECT")

# Studio objects stay out of the GLB.
box("Latar", -150, 150, -150, 150, -0.26, -0.17, backdrop, stage)
world = bpy.data.worlds.new("Langit")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.61, 0.71, 0.89, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.43
sun_data = bpy.data.lights.new("Matahari", "SUN")
sun_data.energy = 2.55
sun_data.angle = 0.16
sun = bpy.data.objects.new("Matahari", sun_data)
stage.objects.link(sun)
sun.rotation_euler = Vector((0.50, 0.72, -0.76)).to_track_quat("-Z", "Y").to_euler()

cam_data = bpy.data.cameras.new("Kamera Fasad")
cam_data.lens = 52
cam = bpy.data.objects.new("Kamera Fasad", cam_data)
stage.objects.link(cam)
cam.location = (5.62, -16.0, 3.12)
cam.rotation_euler = (Vector((4.49, 3.58, 3.38)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 1320, 980
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 93
scene.render.filepath = str(OUT / "fasad_rumahB.jpg")
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
scene.render.use_file_extension = True
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "rumahB_v01.blend"))
bpy.ops.render.render(write_still=True)
