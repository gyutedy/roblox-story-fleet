import base64
import json
import math
import os
import subprocess
import sys
import threading
import time

import modal

HERE = os.path.dirname(os.path.abspath(__file__))
app = modal.App("roblox-f03")
stories = modal.Volume.from_name("roblox-stories", create_if_missing=True)
media = modal.Volume.from_name("roblox-media", create_if_missing=True)
assets_volume = modal.Volume.from_name("roblox-assets", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install(
        "nodejs", "npm", "libnspr4", "libnss3", "libatk1.0-0", "libatk-bridge2.0-0",
        "libcups2", "libdrm2", "libxkbcommon0", "libxcomposite1", "libxdamage1",
        "libxfixes3", "libxrandr2", "libgbm1", "libasound2", "libpango-1.0-0",
        "libcairo2", "libx11-6", "libxext6",
    )
    .pip_install("playwright", "pillow", "numpy")
    .run_commands("python -m playwright install --with-deps chromium")
    .add_local_file(os.path.join(HERE, "package.json"), "/app/package.json", copy=True)
    .add_local_file(os.path.join(HERE, "assets", "brookhaven_rp.glb"), "/app/web/brookhaven.glb", copy=True)
    .add_local_dir(os.path.join(HERE, "web"), "/app/web", copy=True)
    .add_local_dir(os.path.join(HERE, "kit"), "/app/roblox_shorts", copy=True)
    .run_commands("cd /app && npm i three@0.170.0")
    .run_commands("cd /app/roblox_shorts && python setup.py")
)


@app.function(image=image, volumes={"/stories": stories, "/media": media, "/assets": assets_volume}, timeout=3600)
def f03_render(sid, limit=60):
    from playwright.sync_api import sync_playwright

    shots_path = "/media/shots_" + sid + ".json"
    if not os.path.isfile(shots_path):
        return {"ok": False, "error": "plan de plans introuvable", "verdict": "REJECT"}
    with open(shots_path, "r", encoding="utf-8") as fh:
        shots = json.load(fh)

    web_dir = "/app/web"
    os.makedirs(web_dir, exist_ok=True)
    with open(os.path.join(web_dir, "shots.json"), "w", encoding="utf-8") as fh:
        json.dump(shots, fh, ensure_ascii=False)
    if not os.path.isfile("/assets/sets.json"):
        return {"ok": False, "error": "inventaire sets.json absent", "verdict": "REJECT"}
    with open("/assets/sets.json", "r", encoding="utf-8") as fh:
        inventory = fh.read()
    with open(os.path.join(web_dir, "sets.json"), "w", encoding="utf-8") as fh:
        fh.write(inventory)

    server = subprocess.Popen(
        [sys.executable, "-m", "http.server", "8099", "--bind", "127.0.0.1", "--directory", "/app"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(1)
    frames_dir = "/media/frames_" + sid
    os.makedirs(frames_dir, exist_ok=True)
    fps = shots.get("fps", 30)
    duration = shots.get("duration_s", 0)
    total = int(math.ceil(duration * fps))
    if limit and limit > 0:
        total = min(total, int(limit))
    errors = []
    written = 0
    browser = None
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                args=[
                    "--no-sandbox",
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-unsafe-swiftshader",
                    "--ignore-gpu-blocklist",
                ]
            )
            page = browser.new_page(viewport={"width": 1080, "height": 1920})
            page.goto("http://127.0.0.1:8099/web/kit.html?sid=" + sid, timeout=120000)
            page.wait_for_function("document.title === 'DONE'", timeout=180000)
            for frame in range(total):
                data = page.evaluate("(f) => window.renderFrame(f)", frame)
                if "," not in data:
                    errors.append("frame " + str(frame) + ": sortie vide")
                    continue
                payload = base64.b64decode(data.split(",", 1)[1])
                with open(os.path.join(frames_dir, "f_%04d.jpg" % frame), "wb") as fh:
                    fh.write(payload)
                written += 1
    except Exception as exc:
        errors.append(str(exc)[:4000])
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()

    report = {
        "schema_version": "roblox.render.v1",
        "id": sid,
        "frames": written,
        "expected_frames": total,
        "resolution": [1080, 1920],
        "engine": "roblox_kit_v7",
        "fps": fps,
        "verdict": "KEEP" if written == total and not errors else "REJECT",
        "gaps": errors[:20],
    }
    with open("/media/review_" + sid + ".json", "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    media.commit()
    return report
