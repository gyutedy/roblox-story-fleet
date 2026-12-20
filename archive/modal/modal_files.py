import modal

app = modal.App("roblox-files")
volume = modal.Volume.from_name("roblox-files", create_if_missing=True)
stories = modal.Volume.from_name("roblox-stories", create_if_missing=True)
media = modal.Volume.from_name("roblox-media", create_if_missing=True)
image = modal.Image.debian_slim(python_version="3.12").pip_install("fastapi[standard]")


@app.function(
    image=image,
    volumes={"/files": volume, "/stories": stories, "/media": media},
    timeout=600,
)
@modal.asgi_app()
def api():
    import os
    from fastapi import FastAPI, File, UploadFile
    from fastapi.responses import FileResponse

    web = FastAPI()

    @web.get("/")
    def root():
        return {"ok": True, "service": "roblox-files"}

    @web.post("/upload")
    async def upload(file: UploadFile = File(...)):
        os.makedirs("/files", exist_ok=True)
        name = os.path.basename(file.filename or "file.bin")
        dest = os.path.join("/files", name)
        with open(dest, "wb") as fh:
            fh.write(await file.read())
        volume.commit()
        return {"id": name, "size": os.path.getsize(dest)}

    @web.get("/dl/{name}")
    async def dl(name: str):
        clean = os.path.basename(name)
        for folder in ("/files", "/stories", "/media"):
            path = os.path.join(folder, clean)
            if os.path.isfile(path):
                return FileResponse(path, media_type="application/octet-stream", filename=clean)
        return {"error": "not found"}

    return web
