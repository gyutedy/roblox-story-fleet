"""Turn the classic Roblox face pictures (Roblox Creator Hub docs: classic head renders, grey head on dark bg)
into transparent face stickers for our face_decal. Lifts the ink off the shaded grey head:
  bg   = smooth head shading (median of the head with ink removed, blurred)
  a    = how far a pixel is from bg  ->  alpha
  rgb  = un-mixed colour (so white teeth / red mouths / blue tears keep their colour)
Front view = left half of the 792x400 image. Head there spans ~x96..354, y75..298 (centre 225,187).
Writes <char>/tex/faces_rb/<name>.png for the 14 names the story uses."""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

SRC = os.path.join(os.path.dirname(__file__), "..", "downloads", "rb_faces")
MAP = {  # our expression name -> classic face file
    "smile": "Smile_144075659", "happy": "LaughingFun_226217449", "angry": "FuriousGeorge_277950647",
    "gritted": "NotAgain_28119051", "smug": "Skeptic_31117267", "nervous": "Nervous_23219981",
    "scared": "UhOh_7074944", "shocked": "Shocked_147144644", "sad": "Sad_7699177",
    "cry": "Crybaby_2620506513", "dizzy": "DizzyFace_10907551", "evil": "Stitchface_8329679",
    "silly": "FriendlyGrin_25321961", "sleepy": "DashUnderscoreDash_15637848",  # silly = the moms' creepy wide grin
}
HEAD_C = (225, 187)          # head centre in the front view (px)
HEAD_W = 258                 # head width in the front view (px)
SCALE = float(os.environ.get("FACE_SCALE", "0.9"))   # extra zoom of the features
DECAL_C = (512, 462)         # head centre on our 1024 sticker (decal sits 0.04 m below head centre)
OUR_W = 1024 * 0.98          # our head front width on the sticker (px)


def lift(path):
    im = Image.open(path).convert("RGB").crop((0, 0, 396, 400))
    a = np.asarray(im).astype(np.float32); lum = a.mean(2)
    yy, xx = np.mgrid[0:400, 0:396].astype(np.float32)
    cx, cy = HEAD_C
    head = (xx > 110) & (xx < 300) & (yy > 92) & (yy < 286)
    # soft edges so no faint rectangle shows
    soft = np.clip((xx - 110) / 12, 0, 1) * np.clip((300 - xx) / 12, 0, 1) * np.clip((yy - 92) / 10, 0, 1) * np.clip((286 - yy) / 12, 0, 1)
    # robust smooth fit of the grey head shading (quadratic in x,y), ink excluded iteratively
    X = np.stack([np.ones_like(xx), xx, yy, xx * xx, yy * yy, xx * yy], -1)
    use = head.copy()
    for _ in range(4):
        c, *_ = np.linalg.lstsq(X[use], lum[use], rcond=None)
        bgl = X @ c
        use = head & (np.abs(lum - bgl) < 10)
    bg = np.stack([bgl] * 3, 2)
    d = np.abs(a - bg).max(2)
    alpha = np.clip((d - 16) / 50, 0, 1) * soft
    al = np.maximum(alpha[..., None], 1e-3)
    col = np.clip((a - (1 - al) * bg) / al, 0, 255)
    rgba = Image.fromarray(np.dstack([col, alpha * 255]).astype(np.uint8), "RGBA")
    k = OUR_W / HEAD_W * SCALE
    big = rgba.resize((round(396 * k), round(400 * k)), Image.LANCZOS)
    out = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    # centre the features horizontally (the docs render is turned slightly)
    bx = big.getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox()
    fx = (bx[0] + bx[2]) / 2 if bx else cx * k
    out.alpha_composite(big, (int(DECAL_C[0] - fx), int(DECAL_C[1] - cy * k)))
    return out


if __name__ == "__main__":
    root = os.path.dirname(os.path.abspath(__file__))
    faces = {n: lift(os.path.join(SRC, f + ".png")) for n, f in MAP.items()}
    for ch in sys.argv[1:] or ["benny", "max"]:
        o = os.path.join(root, ch, "tex", "faces_rb"); os.makedirs(o, exist_ok=True)
        for n, im in faces.items(): im.save(os.path.join(o, n + ".png"))
    sheet = Image.new("RGB", (256 * 7, 256 * 2), (235, 205, 160))
    for i, (n, im) in enumerate(faces.items()):
        bg = Image.new("RGBA", (1024, 1024), (235, 205, 160, 255)); bg.alpha_composite(im)
        sheet.paste(bg.convert("RGB").resize((256, 256)), ((i % 7) * 256, (i // 7) * 256))
    sheet.save(os.path.join(root, "faces_rb_sheet.png")); print("ok")
