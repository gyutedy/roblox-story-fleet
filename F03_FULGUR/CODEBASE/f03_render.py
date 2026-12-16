import json
import os

import modal

app = modal.App("roblox-f03")
stories = modal.Volume.from_name("roblox-stories", create_if_missing=True)
media = modal.Volume.from_name("roblox-media", create_if_missing=True)
image = modal.Image.debian_slim(python_version="3.12")


@app.function(image=image, volumes={"/stories": stories, "/media": media}, timeout=3600)
def f03_render(sid):
    shots_path = "/media/shots_" + sid + ".json"
    if not os.path.isfile(shots_path):
        return {"ok": False, "error": "plan de plans introuvable", "verdict": "REJECT"}
    with open(shots_path, "r", encoding="utf-8") as fh:
        shots = json.load(fh)
    report = {
        "schema_version": "roblox.render.v1",
        "id": sid,
        "shot_count": len(shots.get("shots") or []),
        "verdict": "REJECT",
        "gaps": ["renderer_engine_next_phase"],
        "note": "Le moteur three.js est la phase suivante ; les contrats et la file d'attente sont en place.",
    }
    os.makedirs("/media", exist_ok=True)
    with open("/media/review_" + sid + ".json", "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    media.commit()
    return report
