"""static server (projects root) + POST /save?dir=frames&name=f_0001.png writes into roblox_shorts/three/<dir>/"""
import http.server, os, urllib.parse
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HERE = os.path.dirname(os.path.abspath(__file__))
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def log_message(self, *a): pass
    def do_POST(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        d = os.path.join(HERE, os.path.basename(q.get("dir", ["stills"])[0])); os.makedirs(d, exist_ok=True)
        name = os.path.basename(q.get("name", ["frame.png"])[0])
        data = self.rfile.read(int(self.headers["Content-Length"]))
        with open(os.path.join(d, name), "wb") as f: f.write(data)
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
port = int(os.environ.get("PORT", "8766")); print(f"serving http://localhost:{port}/roblox_shorts/three/index.html"); http.server.ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
