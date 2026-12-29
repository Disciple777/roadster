"""Turns what ArtCraft exported into the game's files: textures/<track>/{1k,2k}/<name>_c.webp and <name>_n.webp.
   python tools/materials/pack.py canyon
_c is the colour (cavity shading already in it). _n is packed: R, G = normal x, y (OpenGL, green up), B = roughness.
2k is for desktop, 1k for phones and low quality. Props also get their light mesh: textures/<track>/<name>.glb"""
import os, shutil, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

T = sys.argv[1]; HOME = os.path.expanduser('~/Documents/ArtCraft/Agents'); ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'textures', T)
def load(p):
    a = np.asarray(Image.open(p)); a = a.astype(np.float32) / (65535 if a.dtype != np.uint8 else 255); return a
def gray(a): return a if a.ndim == 2 else a[..., 0]
def pic(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def find(d, k): return next((os.path.join(d, f) for f in os.listdir(d) if k.lower() in f.lower()), None)
def write(im, name, big, q):
    for folder, size in (('2k', big), ('1k', min(1024, big // 2))):
        os.makedirs(os.path.join(OUT, folder), exist_ok=True); im.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, folder, name), quality=q, method=6)

GRITTY = ('aa',) # so rough all over that a full-size normal map is only noise, and a very big file
def surface(d, name):
    c, n, r = (load(find(d, k)) for k in ('baseColor', 'normal', 'roughness')); big = c.shape[0]
    write(pic(c[..., :3]), name + '_c.webp', big, 78); write(pic(np.dstack([n[..., 0], n[..., 1], gray(r)])), name + '_n.webp', min(big, 1024) if name in GRITTY else big, 82)
    lin = np.where(c[..., :3] <= 0.04045, c[..., :3] / 12.92, ((c[..., :3] + 0.055) / 1.055) ** 2.4).mean((0, 1))
    return f"{name}: mean colour (linear) {lin.round(3).tolist()}"

def plant(d, name):
    c, a = load(find(d, 'baseColor'))[..., :3], gray(load(find(d, 'opacity'))); im = pic(np.dstack([c, a])).resize((512, 512), Image.LANCZOS)
    for folder in ('2k', '1k'): os.makedirs(os.path.join(OUT, folder), exist_ok=True); im.save(os.path.join(OUT, folder, name + '.webp'), quality=82, exact=True, method=6)
    return name

def wear(d, name): return write(pic(np.dstack([gray(load(find(d, k))) for k in ('height', 'roughness', 'ambientOcclusion')])), name + '.webp', 1024, 80) or name

jobs = []
mc, tc = (os.path.join(HOME, a, T) for a in ('MaterialCraft', 'TextureCraft'))
with ThreadPoolExecutor(4) as ex:
    for name in sorted(os.listdir(mc)):
        d = os.path.join(mc, name)
        if os.path.isdir(d) and find(d, 'opacity'): jobs.append(ex.submit(plant, d, name))
        elif os.path.isdir(d) and find(d, 'roughness'): jobs.append(ex.submit(wear if name in ('wear', 'magma') else surface, d, name))
    out = os.path.join(tc, 'out')
    for name in sorted(os.listdir(out)) if os.path.isdir(out) else []:
        jobs.append(ex.submit(surface, os.path.join(out, name), name)); os.makedirs(OUT, exist_ok=True); shutil.copyfile(os.path.join(tc, name + '_low.glb'), os.path.join(OUT, name + '.glb'))
    for j in jobs: print(j.result())
for s in ('2k', '1k'): print(s, round(sum(os.path.getsize(os.path.join(OUT, s, f)) for f in os.listdir(os.path.join(OUT, s))) / 1e6, 2), 'MB')
