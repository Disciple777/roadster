"""Before/after pictures of a track, for the record and for posts.
   python tools/materials/compare.py <before folder> <after folder> <out folder> [--post 01-start,04-arch-side]
Writes before/ and after/ (JPG, full size) and, for the --post views, post/<name>.jpg: one 16:9 picture, before on the left, after on the right."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
B, A, O = sys.argv[1:4]; post = sys.argv[sys.argv.index('--post') + 1].split(',') if '--post' in sys.argv else []
FONT = next((f for f in ('C:/Windows/Fonts/segoeuib.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf') if os.path.exists(f)), None)
def tag(d, text, x, y, right, s):
    f = ImageFont.truetype(FONT, s) if FONT else ImageFont.load_default(); w = d.textlength(text, font=f); x0 = x - w - s * 1.4 if right else x
    d.rounded_rectangle([x0, y, x0 + w + s * 1.4, y + s * 1.7], s * 0.35, fill=(12, 14, 20)); d.text((x0 + s * 0.7, y + s * 0.14), text, font=f, fill=(255, 255, 255))
for f in ('before', 'after', 'post'): os.makedirs(os.path.join(O, f), exist_ok=True)
for n in sorted(os.listdir(A)):
    if not n.endswith('.png') or not os.path.exists(os.path.join(B, n)): continue
    b, a = (Image.open(os.path.join(d, n)).convert('RGB') for d in (B, A)); name = n[:-4]
    b.save(os.path.join(O, 'before', name + '.jpg'), quality=86); a.save(os.path.join(O, 'after', name + '.jpg'), quality=86)
    if name in post: # the same view, cut down the middle
        w, h = a.size; im = b.copy(); im.paste(a.crop((w // 2, 0, w, h)), (w // 2, 0)); d = ImageDraw.Draw(im); d.rectangle([w // 2 - 2, 0, w // 2 + 2, h], fill='white')
        tag(d, 'BEFORE', 40, 40, False, 40); tag(d, 'AFTER', w - 40, 40, True, 40); im.save(os.path.join(O, 'post', name + '.jpg'), quality=92)
