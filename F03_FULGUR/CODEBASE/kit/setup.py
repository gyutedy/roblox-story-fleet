"""One-time setup (no Blender needed). Run from this folder:  python setup.py
1. Builds every clothing / skin texture with textures.py (Benny, Max, 10 crowd outfits, the moms' pink robe).
2. Downloads the classic Roblox face pictures from Roblox's own Creator Hub docs and lifts them into face stickers.
Needs: Python 3 + Pillow + numpy  (pip install pillow numpy)
"""
import os, subprocess, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CH = os.path.join(HERE, "characters")
ENV = dict(os.environ)


def tex(char_dir, hood, hood_d, denim, denim_d, parts=("torso", "arm", "leg", "head")):
    env = dict(ENV, CHAR=char_dir, HOOD=hood, HOOD_D=hood_d, DENIM=denim, DENIM_D=denim_d)
    code = ("import textures as t, os\n"
            + "".join(f"t.{p}().save(os.path.join(t.OUT,'{p}.png'))\n" for p in parts))
    subprocess.run([sys.executable, "-c", code], cwd=CH, env=env, check=True)


print("textures: benny / max")
tex("benny", "240,118,38", "196,82,22", "58,92,150", "38,64,112")
tex("max", "28,150,140", "18,105,100", "62,62,72", "40,40,48")
print("textures: crowd c0..c9")
CROWD = [("220,40,50", "160,24,34", "40,40,48", "26,26,32"), ("40,110,220", "26,74,160", "58,92,150", "38,64,112"),
         ("250,200,40", "200,150,20", "62,62,72", "40,40,48"), ("120,60,200", "84,40,150", "58,92,150", "38,64,112"),
         ("40,170,90", "26,120,62", "200,190,160", "150,140,110"), ("245,245,240", "200,200,195", "40,40,48", "26,26,32"),
         ("30,30,34", "15,15,18", "58,92,150", "38,64,112"), ("255,120,170", "210,80,130", "62,62,72", "40,40,48"),
         ("90,200,230", "50,150,180", "40,40,48", "26,26,32"), ("160,100,60", "120,70,40", "58,92,150", "38,64,112")]
for i, c in enumerate(CROWD):
    tex(f"../three/assets/crowd/c{i}", *c, parts=("torso", "arm", "leg"))
print("textures: moms' pink robe")
tex("../three/assets/mom", "236,140,175", "196,100,140", "236,140,175", "196,100,140", parts=("torso", "arm", "leg"))
from PIL import Image, ImageDraw   # paint the robe front (crossover collar, belt + knot, pocket) over the hoodie front
p = os.path.join(HERE, "three", "assets", "mom", "tex", "torso.png")
im = Image.open(p).convert("RGB"); d = ImageDraw.Draw(im)
base = im.getpixel((700, 300)); dark = (196, 100, 140); lap = (250, 215, 228); belt = (222, 120, 160)
d.rectangle((0, 0, 511, 477), fill=base)
d.polygon([(110, 0), (200, 0), (300, 330), (255, 360)], fill=lap); d.polygon([(400, 0), (310, 0), (240, 250), (270, 300)], fill=lap)
d.line([(255, 360), (110, 0)], fill=dark, width=6); d.line([(300, 330), (200, 0)], fill=dark, width=4); d.line([(270, 300), (400, 0)], fill=dark, width=6)
d.polygon([(200, 0), (310, 0), (255, 170)], fill=(205, 170, 150))
d.rectangle((0, 330, 511, 372), fill=dark); d.rectangle((0, 336, 511, 366), fill=belt)
d.ellipse((300, 322, 350, 380), fill=dark); d.ellipse((306, 328, 344, 374), fill=belt)
d.polygon([(312, 370), (330, 370), (318, 470), (296, 466)], fill=belt, outline=dark); d.polygon([(330, 370), (346, 368), (362, 462), (342, 468)], fill=belt, outline=dark)
d.rectangle((60, 390, 170, 460), outline=dark, width=5)
d.rectangle((512, 0, 1023, 477), fill=base); d.rectangle((512, 330, 1023, 372), fill=dark); d.rectangle((512, 336, 1023, 366), fill=belt)
im.save(p)

print("faces: downloading classic Roblox faces from create.roblox.com docs")
DL = os.path.join(HERE, "downloads", "rb_faces"); os.makedirs(DL, exist_ok=True)
URL = "https://prod.docsiteassets.roblox.com/assets/art/avatar/classic-head/{}.png"
import importlib.util
spec = importlib.util.spec_from_file_location("ffd", os.path.join(CH, "faces_from_docs.py"))
names = set()
for line in open(os.path.join(CH, "faces_from_docs.py"), encoding="utf8"):
    for part in line.split('"'):
        if "_" in part and part.split("_")[-1].isdigit() and len(part) > 6: names.add(part)
for n in sorted(names):
    f = os.path.join(DL, n + ".png")
    if not os.path.exists(f):
        urllib.request.urlretrieve(URL.format(n), f)
subprocess.run([sys.executable, "faces_from_docs.py"], cwd=CH, check=True)
print("done. Start the preview server:  python three/server3.py   then open http://localhost:8766/roblox_shorts/three/index.html?app=studio")
