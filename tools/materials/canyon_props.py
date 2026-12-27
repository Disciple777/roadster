"""Rocks and cactus of the Canyon, volcanic rocks of Lake Atitlán (lava1-3): a sculpted high-poly version and a light in-game version of each, for TextureCraft to bake.
   blender -b -P tools/materials/canyon_props.py -- <out folder> [name ...]
Writes <name>_low.glb (metres, Y up, standing on 0), <name>_normal.png and <name>_ao.png baked from the sculpted one. Next: tools/materials/canyon_props.mjs."""
import bpy, math, os, random, sys
from mathutils import Vector, noise

args = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = args[0], args[1:]
os.makedirs(OUT, exist_ok=True)
V = Vector
def fbm(p, o=5, seed=0): return noise.fractal(p + V((seed * 13.1, seed * 7.7, seed * 3.3)), 1.0, 2.0, o)  # about -1..1
def smooth(a, b, x): t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def mesh(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

def beds(z, seed, n=1.0):
    """rock layers: how far each bed sticks out at this height, hard beds out and soft ones worn back"""
    r = 0
    for k, (thick, amp) in enumerate(((0.9, 1.0), (0.31, 0.45))):
        v = z / (thick * n) + 0.6 * noise.noise(V((z * 0.7, seed * 3.1 + k, 1.7))); i = math.floor(v); t = v - i
        random.seed(int(i * 131 + seed * 977 + k * 7)); h = random.random()
        r += amp * (h - 0.5) * smooth(0, 0.16, t) * smooth(0, 0.1, 1 - t) - amp * 0.25 * (1 - smooth(0, 0.12, min(t, 1 - t)))
    return r

def boulder(name, seed, layers=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=7, radius=1); ob = bpy.context.object; ob.name = name
    random.seed(seed); planes = []
    for _ in range(15):
        n = V((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 0.8))).normalized(); planes.append((n, 0.62 + random.random() * 0.36))
    planes.append((V((0, 0, -1)), 0.55))
    for v in ob.data.vertices:
        d = v.co.normalized(); w = d + 0.12 * V((fbm(d * 1.3, 3, seed), fbm(d * 1.3, 3, seed + 1), fbm(d * 1.3, 3, seed + 2)))
        rs = sorted(h / max(w.dot(n), 1e-3) for n, h in planes if w.dot(n) > 0.05); r = rs[0]
        if len(rs) > 1: e = smooth(0, 0.09, rs[1] - rs[0]); r -= 0.035 * (1 - e)          # worn edges between the broken faces
        p = d * min(r, 1.25)
        r2 = (0.05 * beds(p.z + 0.12 * p.x, seed, 0.42) if layers else 0.07 * fbm(p * 1.1, 4, seed + 8) - 0.045 * smooth(0.25, 0.6, fbm(p * 7.5, 3, seed + 6))) + 0.05 * fbm(p * 2.6, 6, seed) - 0.05 * smooth(0.55, 0.9, abs(fbm(p * 1.7, 4, seed + 5)))
        v.co = p + d * r2
    return ob

def tower(name, seed, H=10.0, R=1.75):
    A, B = 200, 460; verts, faces = [], []; random.seed(seed); lean = (random.random() - 0.5) * 0.9, (random.random() - 0.5) * 0.9
    for b in range(B + 1):
        t = b / B; z = -0.4 + t * (H + 0.4)
        prof = 1.35 - 0.62 * smooth(0, 0.7, t) + 0.35 * (1 - smooth(0, 0.12, t))
        cap = smooth(0.795, 0.83, t); prof = prof * (1 - cap) + (1.16 + 0.1 * math.sin(seed)) * cap                  # the hard cap stone
        neck = smooth(0.68, 0.79, t) * (1 - cap); prof -= 0.2 * neck
        prof *= math.sqrt(max(0, 1 - smooth(0.93, 1.0, t) ** 2 * 0.985))
        for a in range(A):
            th = a / A * math.tau; d = V((math.cos(th), math.sin(th), 0)); p = V((d.x * 1.4, d.y * 1.4, z * 0.55))
            r = R * prof * (1 + 0.2 * fbm(V((d.x * 0.8, d.y * 0.8, z * 0.16)), 3, seed))
            r += 0.24 * beds(z + 0.25 * fbm(p * 0.5, 2, seed + 3), seed, 1.15) * (1 - 0.4 * cap)
            r += 0.16 * fbm(p * 1.4, 6, seed) - 0.22 * smooth(0.25, 0.6, fbm(V((d.x * 2.6, d.y * 2.6, z * 0.12)), 4, seed + 9)) * (1 - cap)  # rain gullies
            r = max(r, 0.02); bend = t * t
            verts.append((d.x * r + lean[0] * bend, d.y * r * 0.88 + lean[1] * bend, z + (0.12 * fbm(p, 3, seed + 4) if 0.03 < t < 1 else 0)))
    for b in range(B):
        for a in range(A): q = (a + 1) % A; faces.append((b * A + a, b * A + q, (b + 1) * A + q, (b + 1) * A + a))
    faces.append(tuple(B * A + a for a in range(A)))
    return mesh(name, verts, faces)

def tube(path, rad, ribs, A, rib=0.1, seed=0):
    """a ribbed tube along a path with a round top"""
    verts, faces, n = [], [], len(path); side = V((0, 1, 0))
    for i, p in enumerate(path):
        t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized(); u = side.cross(t).normalized(); w = t.cross(u)
        for a in range(A):
            th = a / A * math.tau; r = rad[i] * (1 + rib * (abs(math.cos(th * ribs / 2)) * 2 - 1.2) + 0.03 * noise.noise(p * 1.3 + V((seed, a * 0.02, 0))))
            verts.append(p + u * (r * math.cos(th)) + w * (r * math.sin(th)))
    for i in range(n - 1):
        for a in range(A): q = (a + 1) % A; faces.append((i * A + a, i * A + q, (i + 1) * A + q, (i + 1) * A + a))
    faces.append(tuple((n - 1) * A + a for a in range(A))); faces.append(tuple(reversed(range(A)))); return verts, faces

def saguaro(name, detail):
    A, ribs, S = (168, 14, 5) if detail else (14, 14, 1); V_, F_ = [], []
    def add(pts, r, seed, steps):
        n = steps * S; path, rad = [], []; L = len(pts) - 1
        for i in range(n + 1):
            t = i / n * L; k = min(int(t), L - 1); f = t - k; p0, p1, p2, p3 = (V(pts[max(0, min(L, k + o))]) for o in (-1, 0, 1, 2))
            path.append(0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)); rad.append(r)
        top = path[-1]; up = (path[-1] - path[-2]).normalized(); c = 3 * S
        for i in range(1, c + 1): a = i / c * math.pi / 2; path.append(top + up * r * 1.1 * math.sin(a)); rad.append(max(r * math.cos(a), 0.012))
        rad[0] *= 0.92; v, f = tube(path, rad, ribs, A, 0.11 if detail else 0.0, seed); o = len(V_); V_.extend(v); F_.extend(tuple(i + o for i in q) for q in f)
    add([(0, 0, -0.3), (0.02, 0.01, 2), (0.0, 0.05, 4.2), (0.05, 0, 6.4)], 0.42, 1, 8)
    add([(0.2, 0, 2.5), (0.85, 0.03, 2.55), (1.22, 0.05, 3.0), (1.27, 0.03, 3.9), (1.25, 0, 4.9)], 0.27, 2, 10)
    add([(-0.2, 0, 3.3), (-0.8, -0.05, 3.32), (-1.12, -0.1, 3.75), (-1.15, -0.08, 5.1)], 0.25, 3, 9)
    return mesh(name, V_, F_)

def save(ob, path):
    # smooth normals first: the bake and the game must see the same ones
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.shade_smooth(); bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_materials='NONE', export_yup=True)

def lower(hi, name, tris):
    lo = hi.copy(); lo.data = hi.data.copy(); lo.name = name; bpy.context.collection.objects.link(lo)
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    n = sum(len(p.vertices) - 2 for p in lo.data.polygons); m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d'); return lo

def bake(hi, lo, path, size=1024):
    """the sculpted detail as a normal map and shadows in the cavities, in the light version's UVs"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; b = sc.render.bake
    mat = bpy.data.materials.new('bake'); mat.use_nodes = True; lo.data.materials.clear(); lo.data.materials.append(mat); tex = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = tex
    bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    b.use_selected_to_active = True; b.cage_extrusion = 0.12; b.max_ray_distance = 0.3; b.margin = 12
    for kind, samples in (('NORMAL', 4), ('AO', 48)):
        im = bpy.data.images.new(kind, size, size, is_data=True); tex.image = im; sc.cycles.samples = samples; bpy.ops.object.bake(type=kind)
        im.filepath_raw = path + '_' + kind.lower() + '.png'; im.file_format = 'PNG'; im.save()

def unwrap(ob, angle=62):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0.006); bpy.ops.object.mode_set(mode='OBJECT')

ALL = {'boulder1': (lambda: boulder('boulder1', 4), 520), 'boulder2': (lambda: boulder('boulder2', 11), 520), 'hoodoo1': (lambda: tower('hoodoo1', 2), 1500), 'hoodoo2': (lambda: tower('hoodoo2', 7, 10, 1.55), 1500), 'saguaro': (lambda: saguaro('saguaro', True), 0),
       # Lake Atitlán: volcanic rock, broken and pitted instead of layered
       'lava1': (lambda: boulder('lava1', 21, False), 520), 'lava2': (lambda: boulder('lava2', 34, False), 520), 'lava3': (lambda: boulder('lava3', 47, False), 520)}
for name, (make, tris) in ALL.items():
    if ONLY and name not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); hi = make(); lo = lower(hi, name + '_low', tris) if tris else saguaro(name + '_low', False)
    unwrap(lo); save(lo, os.path.join(OUT, name + '_low.glb')); bake(hi, lo, os.path.join(OUT, name))
    print('PROP', name, 'high', len(hi.data.polygons), 'low', sum(len(p.vertices) - 2 for p in lo.data.polygons))
