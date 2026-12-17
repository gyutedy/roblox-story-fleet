"""Make clothing atlases + face stickers for blocky characters (PIL).
Each body part gets one atlas image with 6 cells (3 cols x 2 rows):
  row0: front, back, top     row1: left, right, bottom
build_char.py maps each cube face to its cell.
"""
import os, random, math, sys
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.environ.get("CHAR", "benny"), "tex")
os.makedirs(OUT, exist_ok=True)
C = 512  # cell px
random.seed(7)

SKIN = (236, 196, 156)
def _c(k, d):
    v = os.environ.get(k)
    return tuple(int(x) for x in v.split(",")) if v else d
HOOD = _c("HOOD", (240, 118, 38))
HOOD_D = _c("HOOD_D", (196, 82, 22))
DENIM = _c("DENIM", (58, 92, 150))
DENIM_D = _c("DENIM_D", (38, 64, 112))


def fabric(w, h, col, var=10, weave=True):
    im = Image.new("RGB", (w, h), col)
    px = im.load()
    for y in range(h):
        for x in range(w):
            n = random.randint(-var, var)
            if weave and ((x + y) % 6 < 2):
                n -= 6
            px[x, y] = tuple(max(0, min(255, c + n)) for c in col)
    return im.filter(ImageFilter.GaussianBlur(0.6))


def atlas(cells):
    """cells: dict name->Image(C x C) for front,back,top,left,right,bottom"""
    im = Image.new("RGB", (C * 3, C * 2))
    order = [["front", "back", "top"], ["left", "right", "bottom"]]
    for r, row in enumerate(order):
        for c, name in enumerate(row):
            im.paste(cells[name], (c * C, r * C))
    return im


def band(img, y0, y1, col, ribs=True):
    d = ImageDraw.Draw(img)
    d.rectangle([0, y0, img.width, y1], fill=col)
    if ribs:
        for x in range(0, img.width, 14):
            d.line([x, y0, x, y1], fill=tuple(max(0, c - 22) for c in col), width=4)


# ---------------- torso (hoodie) ----------------
def torso():
    cells = {k: fabric(C, C, HOOD) for k in ["front", "back", "left", "right", "top", "bottom"]}
    f = cells["front"]; d = ImageDraw.Draw(f)
    # hood collar V
    d.polygon([(150, 0), (362, 0), (256, 120)], fill=HOOD_D)
    d.polygon([(180, 0), (332, 0), (256, 88)], fill=(70, 52, 40))  # inner shadow / tee
    # drawstrings
    for x in (222, 290):
        d.line([x, 60, x - 4, 250], fill=(250, 250, 245), width=12)
        d.ellipse([x - 16, 240, x + 8, 270], fill=(235, 235, 230))
    # kangaroo pocket
    d.polygon([(110, 330), (402, 330), (452, 470), (60, 470)], fill=HOOD_D)
    d.polygon([(122, 342), (390, 342), (436, 470), (76, 470)], fill=tuple(c - 8 for c in HOOD))
    d.line([(110, 330), (60, 470)], fill=(150, 60, 15), width=6)
    d.line([(402, 330), (452, 470)], fill=(150, 60, 15), width=6)
    # chest badge: our own lightning-star logo
    d.ellipse([330, 150, 420, 240], fill=(255, 236, 120), outline=(120, 70, 10), width=6)
    d.polygon([(380, 160), (352, 200), (374, 200), (360, 232), (402, 186), (378, 186), (392, 160)], fill=(230, 70, 40))
    band(f, 478, 512, HOOD_D)
    b = cells["back"]; db = ImageDraw.Draw(b)
    db.ellipse([96, -120, 416, 170], fill=HOOD_D)        # hood lying on back
    db.ellipse([126, -100, 386, 140], fill=tuple(c - 14 for c in HOOD))
    band(b, 478, 512, HOOD_D)
    for s in ("left", "right"):
        band(cells[s], 478, 512, HOOD_D)
    return atlas(cells)


# ---------------- arm (sleeve + hand) ----------------
def arm():
    cells = {}
    for k in ["front", "back", "left", "right"]:
        im = fabric(C, C, HOOD)
        band(im, 360, 410, HOOD_D)              # cuff
        ImageDraw.Draw(im).rectangle([0, 410, C, C], fill=SKIN)  # hand
        cells[k] = im
    cells["top"] = fabric(C, C, HOOD)
    cells["bottom"] = Image.new("RGB", (C, C), SKIN)
    return atlas(cells)


# ---------------- leg (jeans + sneaker) ----------------
def leg():
    cells = {}
    for k in ["front", "back", "left", "right"]:
        im = fabric(C, C, DENIM, var=14)
        d = ImageDraw.Draw(im)
        if k in ("left", "right"):
            d.line([256, 0, 256, 400], fill=(200, 150, 70), width=4)   # side seam stitch
        if k == "front":
            d.line([60, 0, 60, 400], fill=DENIM_D, width=6)
            d.arc([-40, 150, 160, 330], 300, 60, fill=(200, 150, 70), width=4)  # knee wear
        if k == "back":
            d.rectangle([150, 30, 362, 170], outline=(200, 150, 70), width=5)  # back pocket
        d.rectangle([0, 370, C, 400], fill=DENIM_D)          # rolled cuff
        d.rectangle([0, 400, C, 470], fill=(246, 246, 246))  # sneaker upper
        d.rectangle([0, 470, C, C], fill=(60, 60, 66))       # sole
        if k == "front":
            d.rectangle([150, 410, 362, 440], fill=(230, 70, 40))  # stripe
        cells[k] = im
    cells["top"] = fabric(C, C, DENIM)
    cells["bottom"] = Image.new("RGB", (C, C), (60, 60, 66))
    return atlas(cells)


def head():
    cells = {k: Image.new("RGB", (C, C), SKIN) for k in ["front", "back", "left", "right", "top", "bottom"]}
    return atlas(cells)


# ---------------- faces (stickers) ----------------
S = 2048  # draw big, downsample => smooth lines
K = (22, 18, 18)


def eye(d, cx, cy, kind, side):
    r = 190
    if kind == "happy":           # ^ arcs
        d.arc([cx - r, cy - r * 0.6, cx + r, cy + r * 1.1], 200, 340, fill=K, width=66)
        return
    if kind == "closed":
        d.arc([cx - r, cy - r, cx + r, cy + r * 0.4], 20, 160, fill=K, width=58)
        return
    rx, ry = (r * 1.25, r * 1.35) if kind == "wide" else (r, r * 1.15)
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(255, 255, 255), outline=K, width=46)
    pr = 66 if kind == "wide" else 100
    ox = -30 * side if kind == "side" else 0
    if kind == "side":
        ox = 70
    d.ellipse([cx - pr + ox, cy - pr + 10, cx + pr + ox, cy + pr + 10], fill=K)
    d.ellipse([cx - 20 + ox + 22, cy - 34, cx + 4 + ox + 22, cy - 10], fill=(255, 255, 255))


def brow(d, cx, cy, kind, side):
    w = 150
    if kind == "angry":
        d.line([cx - w * side, cy - 70, cx + w * side * 0.9, cy + 30], fill=K, width=66)
    elif kind == "sad":
        d.line([cx - w * side, cy + 20, cx + w * side * 0.9, cy - 60], fill=K, width=58)
    elif kind == "up":
        d.arc([cx - w, cy - 120, cx + w, cy + 40], 205, 335, fill=K, width=58)
    elif kind == "smug":
        y = cy - (90 if side > 0 else 20)
        d.line([cx - w, y + 10, cx + w, y - 10], fill=K, width=58)
    else:
        d.arc([cx - w, cy - 80, cx + w, cy + 60], 215, 325, fill=K, width=56)


def mouth(d, kind):
    cx, cy = S // 2, 1480
    if kind == "smile":
        d.arc([cx - 280, cy - 300, cx + 280, cy + 90], 25, 155, fill=K, width=66)
    elif kind == "grin":
        d.chord([cx - 340, cy - 220, cx + 340, cy + 260], 0, 180, fill=K)
        d.rectangle([cx - 270, cy + 22, cx + 270, cy + 90], fill=(255, 255, 255))
        d.chord([cx - 200, cy + 110, cx + 200, cy + 250], 180, 360, fill=(232, 86, 96))
    elif kind == "frown":
        d.arc([cx - 230, cy - 20, cx + 230, cy + 300], 205, 335, fill=K, width=62)
    elif kind == "o":
        d.ellipse([cx - 120, cy - 100, cx + 120, cy + 170], fill=K)
        d.ellipse([cx - 70, cy + 60, cx + 70, cy + 150], fill=(232, 86, 96))
    elif kind == "scream":
        d.rounded_rectangle([cx - 300, cy - 130, cx + 300, cy + 230], 120, fill=K)
        d.rectangle([cx - 230, cy - 120, cx + 230, cy - 60], fill=(255, 255, 255))
        d.rectangle([cx - 230, cy + 160, cx + 230, cy + 220], fill=(255, 255, 255))
    elif kind == "smirk":
        d.arc([cx - 120, cy - 260, cx + 330, cy + 60], 30, 120, fill=K, width=62)
    elif kind == "wavy":
        pts = [(cx - 260 + i * 26, cy + 40 + 40 * math.sin(i * 0.9)) for i in range(21)]
        d.line(pts, fill=K, width=40, joint="curve")
    elif kind == "teeth":
        d.rounded_rectangle([cx - 300, cy - 60, cx + 300, cy + 150], 50, fill=(255, 255, 255), outline=K, width=36)
        for x in range(cx - 200, cx + 201, 100):
            d.line([x, cy - 50, x, cy + 140], fill=K, width=18)
        d.line([cx - 290, cy + 45, cx + 290, cy + 45], fill=K, width=18)


FACES = {
    #  name        eyes     brows    mouth   blush  tear  sweat
    "smile":     ("open",  "soft",  "smile",  True,  False, False),
    "happy":     ("happy", "up",    "grin",   True,  False, False),
    "shocked":   ("wide",  "up",    "o",      False, False, True),
    "scared":    ("wide",  "sad",   "scream", False, False, True),
    "angry":     ("open",  "angry", "teeth",  False, False, False),
    "sad":       ("open",  "sad",   "frown",  False, True,  False),
    "smug":      ("side",  "smug",  "smirk",  False, False, False),
    "nervous":   ("open",  "sad",   "wavy",   True,  False, True),
    "sleepy":    ("closed","soft",  "wavy",   False, False, False),
    "cry":       ("closed","sad",   "scream", False, True,  False),
}


def face(name, eyes, brows, mo, blush, tear, sweat):
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if blush:
        for cx in (560, S - 560):
            d.ellipse([cx - 170, 1250, cx + 170, 1360], fill=(255, 140, 140, 120))
    for side, cx in ((1, 650), (-1, S - 650)):
        eye(d, cx, 960, eyes, side)
        brow(d, cx, 660, brows, side)
    mouth(d, mo)
    if tear:
        for cx in (690, S - 690):
            d.polygon([(cx - 70, 1130), (cx + 70, 1130), (cx + 60, 1560), (cx - 60, 1560)], fill=(90, 170, 255, 230))
    if sweat:
        d.ellipse([1700, 500, 1840, 700], fill=(120, 200, 255, 230))
        d.polygon([(1770, 400), (1705, 560), (1835, 560)], fill=(120, 200, 255, 230))
    return im.resize((1024, 1024), Image.LANCZOS)


def main():
    torso().save(os.path.join(OUT, "torso.png"))
    arm().save(os.path.join(OUT, "arm.png"))
    leg().save(os.path.join(OUT, "leg.png"))
    head().save(os.path.join(OUT, "head.png"))
    fd = os.path.join(OUT, "faces"); os.makedirs(fd, exist_ok=True)
    tiles = []
    for n, p in FACES.items():
        im = face(n, *p)
        im.save(os.path.join(fd, f"{n}.png"))
        t = Image.new("RGBA", (256, 256), SKIN + (255,)); t.alpha_composite(im.resize((256, 256)))
        tiles.append(t)
    sheet = Image.new("RGB", (256 * 5, 256 * 2), (230, 230, 230))
    for i, t in enumerate(tiles):
        sheet.paste(t.convert("RGB"), ((i % 5) * 256, (i // 5) * 256))
    sheet.save(os.path.join(OUT, "faces_sheet.png"))
    print("ok", OUT)


if __name__ == "__main__":
    main()
