import json
import os
import struct

import modal

HERE = os.path.dirname(os.path.abspath(__file__))
app = modal.App("roblox-assets")
volume = modal.Volume.from_name("roblox-assets", create_if_missing=True)
image = modal.Image.debian_slim(python_version="3.12").add_local_file(
    os.path.join(HERE, "assets", "brookhaven_rp.glb"), "/app/brookhaven.glb", copy=True
)

CREDIT = (
    "Brookhaven_RP by austinmead06182012 "
    "(https://sketchfab.com/3d-models/brookhaven-rp-7bb93145f32c4d60a6d5a5c457ceccae) "
    "licensed CC-BY-4.0"
)


def parse_glb(path):
    with open(path, "rb") as fh:
        header = fh.read(20)
        magic, version, length = struct.unpack_from("<4sII", header, 0)
        if magic != b"glTF" or version != 2:
            raise RuntimeError("GLB invalide")
        chunk_length, chunk_type = struct.unpack_from("<I4s", header, 12)
        if chunk_type != b"JSON":
            raise RuntimeError("chunk JSON manquant")
        return json.loads(fh.read(chunk_length).decode("utf-8"))


def mesh_bounds(gltf, mesh_index):
    mesh = gltf["meshes"][mesh_index]
    mins = []
    maxs = []
    for primitive in mesh.get("primitives", []):
        accessor = gltf["accessors"][primitive["attributes"]["POSITION"]]
        if accessor.get("min") and accessor.get("max"):
            mins.append(accessor["min"])
            maxs.append(accessor["max"])
    if not mins:
        return [0, 0, 0], [0, 0, 0]
    return (
        [min(v[i] for v in mins) for i in range(3)],
        [max(v[i] for v in maxs) for i in range(3)],
    )


def zone_for(center, bounds):
    min_x, min_y, min_z = bounds["min"]
    max_x, max_y, max_z = bounds["max"]
    ix = min(2, max(0, int((center[0] - min_x) / max(1, (max_x - min_x)) * 3)))
    iz = min(2, max(0, int((center[2] - min_z) / max(1, (max_z - min_z)) * 3)))
    return "zone_%d_%d" % (ix, iz)


@app.function(image=image, volumes={"/assets": volume}, timeout=600)
def build_inventory():
    gltf = parse_glb("/app/brookhaven.glb")
    meshes = []
    all_mins = []
    all_maxs = []
    for node_index, node in enumerate(gltf.get("nodes", [])):
        if "mesh" not in node:
            continue
        mesh_index = node["mesh"]
        lo, hi = mesh_bounds(gltf, mesh_index)
        all_mins.append(lo)
        all_maxs.append(hi)
        meshes.append({
            "node": node_index,
            "mesh": mesh_index,
            "name": node.get("name") or gltf["meshes"][mesh_index].get("name") or "mesh_%d" % mesh_index,
            "min": lo,
            "max": hi,
        })

    if not all_mins:
        return {"ok": False, "error": "aucun mesh trouvé"}

    bounds = {
        "min": [min(v[i] for v in all_mins) for i in range(3)],
        "max": [max(v[i] for v in all_maxs) for i in range(3)],
    }
    for entry in meshes:
        center = [(entry["min"][i] + entry["max"][i]) / 2 for i in range(3)]
        entry["center"] = center
        entry["zone"] = zone_for(center, bounds)

    sets = {"ville_entiere": {"nodes": [entry["node"] for entry in meshes]}}
    for entry in meshes:
        sets.setdefault(entry["zone"], {"nodes": []})["nodes"].append(entry["node"])

    inventory = {
        "schema_version": "roblox.sets.v1",
        "source": "brookhaven_rp.glb",
        "credit": CREDIT,
        "bounds": bounds,
        "sets": sets,
        "meshes": meshes,
    }
    payload = json.dumps(inventory, ensure_ascii=False, indent=2)
    with open("/assets/sets.json", "w", encoding="utf-8") as fh:
        fh.write(payload)
    volume.commit()
    return payload
