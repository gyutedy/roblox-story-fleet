import json
import os

import modal

app = modal.App("roblox-f04")
media = modal.Volume.from_name("roblox-media", create_if_missing=True)
image = modal.Image.debian_slim(python_version="3.12").apt_install("ffmpeg")


@app.function(image=image, volumes={"/media": media}, timeout=1800)
def f04_deliver(sid):
    review_path = "/media/review_" + sid + ".json"
    if not os.path.isfile(review_path):
        return {"ok": False, "error": "revue F03 introuvable", "verdict": "REJECT"}
    with open(review_path, "r", encoding="utf-8") as fh:
        review = json.load(fh)
    result = {
        "schema_version": "roblox.render.v1",
        "id": sid,
        "verdict": "REJECT",
        "gaps": list(review.get("gaps") or []) + ["render_engine_next_phase"],
        "url": "",
    }
    with open("/media/render_" + sid + ".json", "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=2)
    media.commit()
    return result
