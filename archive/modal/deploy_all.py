import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

FILES = [
    os.path.join(ROOT, "F00_MASTER_OF_WATCH", "CODEBASE", "modal_bot_web.py"),
    os.path.join(ROOT, "F00_MASTER_OF_WATCH", "CODEBASE", "modal_files.py"),
    os.path.join(ROOT, "F01_CERVEAU", "CODEBASE", "f01_story.py"),
    os.path.join(ROOT, "F02_RESONANCE", "CODEBASE", "f02_voice.py"),
    os.path.join(ROOT, "F03_FULGUR", "CODEBASE", "f03_render.py"),
    os.path.join(ROOT, "F04_MACHINA", "CODEBASE", "f04_deliver.py"),
]

os.environ.setdefault("PYTHONIOENCODING", "utf-8")
os.environ.setdefault("PYTHONUTF8", "1")

for path in FILES:
    if not os.path.isfile(path):
        print("fichier absent : " + path, file=sys.stderr)
        raise SystemExit(1)
    result = subprocess.run([sys.executable, "-m", "modal", "deploy", path], cwd=os.path.dirname(path))
    if result.returncode != 0:
        print("déploiement échoué : " + path, file=sys.stderr)
        raise SystemExit(result.returncode)

result = subprocess.run(
    [
        sys.executable,
        "-m",
        "modal",
        "run",
        os.path.join(ROOT, "F00_MASTER_OF_WATCH", "CODEBASE", "modal_bot_web.py") + "::register_webhook",
    ],
    cwd=ROOT,
)
raise SystemExit(result.returncode)
