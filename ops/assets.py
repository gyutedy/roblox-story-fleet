"""Inventaire des décors à partir du GLB Brookhaven (sans Modal).

Usage :
    python ops/assets.py --glb F03_FULGUR/CODEBASE/assets/brookhaven_rp.glb --out F03_FULGUR/CODEBASE/sets.json

Le décor de rendu reste `kit/examples/suburb.js` (100 % code). Brookhaven sert de
référence spatiale : 9 zones, meshes étiquetés, sol exclu. Aucune app distante.
"""
import argparse
import json
import math
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

CREDIT = (
    "Brookhaven_RP by austinmead06182012 "
    "(https://sketchfab.com/3d-models/brookhaven-rp-7bb93145f32c4d60a6d5a5c457ceccae) "
    "licensed CC-BY-4.0"
)
IDENTITY = [[1.0, 0.0, 0.0, 0.0], [0.0, 1.0, 0.0, 0.0], [0.0, 0.0, 1.0, 0.0], [0.0, 0.0, 0.0, 1.0]]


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


def mat_mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def mat_from_node(node):
    if node.get("matrix"):
        m = node["matrix"]
        return [
            [m[0], m[4], m[8], m[12]],
            [m[1], m[5], m[9], m[13]],
            [m[2], m[6], m[10], m[14]],
            [m[3], m[7], m[11], m[15]],
        ]
    t = node.get("translation", [0.0, 0.0, 0.0])
    s = node.get("scale", [1.0, 1.0, 1.0])
    q = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
    x, y, z, w = q
    r = [
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0.0],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0.0],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]
    trs = [
        [s[0], 0.0, 0.0, t[0]],
        [0.0, s[1], 0.0, t[1]],
        [0.0, 0.0, s[2], t[2]],
        [0.0, 0.0, 0.0, 1.0],
    ]
    return mat_mul(trs, r)


def mat_apply(m, point):
    x, y, z = point
    return [
        m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3],
        m[1][0] * x + m[1][1] * y + m[1][2] * z + m[1][3],
        m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3],
    ]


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
        return [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]
    return (
        [min(v[i] for v in mins) for i in range(3)],
        [max(v[i] for v in maxs) for i in range(3)],
    )


def world_matrix(gltf, node_index):
    nodes = gltf.get("nodes", [])
    parent = {}
    for index, node in enumerate(nodes):
        for child in node.get("children", []):
            parent[child] = index
    chain = []
    current = node_index
    while current is not None:
        chain.append(current)
        current = parent.get(current)
    chain.reverse()
    matrix = IDENTITY
    for index in chain:
        matrix = mat_mul(matrix, mat_from_node(nodes[index]))
    return matrix


def quantile_cuts(values):
    ordered = sorted(values)
    if len(ordered) < 3:
        return [0.0, 0.0]
    return [ordered[int(len(ordered) / 3)], ordered[int(len(ordered) * 2 / 3)]]


def bin_index(value, cuts):
    if value <= cuts[0]:
        return 0
    if value <= cuts[1]:
        return 1
    return 2


def zone_for(center, cuts_x, cuts_z):
    return "zone_%d_%d" % (bin_index(center[0], cuts_x), bin_index(center[2], cuts_z))


def build(glb_path):
    gltf = parse_glb(glb_path)
    meshes = []
    all_mins = []
    all_maxs = []
    for node_index, node in enumerate(gltf.get("nodes", [])):
        if "mesh" not in node:
            continue
        mesh_index = node["mesh"]
        local_min, local_max = mesh_bounds(gltf, mesh_index)
        matrix = world_matrix(gltf, node_index)
        corners = [
            [local_min[0], local_min[1], local_min[2]],
            [local_max[0], local_min[1], local_min[2]],
            [local_min[0], local_max[1], local_min[2]],
            [local_max[0], local_max[1], local_min[2]],
            [local_min[0], local_min[1], local_max[2]],
            [local_max[0], local_min[1], local_max[2]],
            [local_min[0], local_max[1], local_max[2]],
            [local_max[0], local_max[1], local_max[2]],
        ]
        world_points = [mat_apply(matrix, corner) for corner in corners]
        lo = [min(p[i] for p in world_points) for i in range(3)]
        hi = [max(p[i] for p in world_points) for i in range(3)]
        size = [hi[i] - lo[i] for i in range(3)]
        ground = max(size[0], size[2]) > 12 * max(size[1], 1.0)
        if not ground:
            all_mins.append(lo)
            all_maxs.append(hi)
        meshes.append({
            "node": node_index,
            "mesh": mesh_index,
            "name": node.get("name") or gltf["meshes"][mesh_index].get("name") or "mesh_%d" % mesh_index,
            "min": lo,
            "max": hi,
            "role": "ground" if ground else "decor",
        })

    if not all_mins:
        return {"ok": False, "error": "aucun mesh trouvé"}

    bounds = {
        "min": [min(v[i] for v in all_mins) for i in range(3)],
        "max": [max(v[i] for v in all_maxs) for i in range(3)],
    }
    for entry in meshes:
        entry["center"] = [(entry["min"][i] + entry["max"][i]) / 2 for i in range(3)]
    decor = [entry for entry in meshes if entry["role"] == "decor"]
    cuts_x = quantile_cuts([entry["center"][0] for entry in decor])
    cuts_z = quantile_cuts([entry["center"][2] for entry in decor])
    for entry in decor:
        entry["zone"] = zone_for(entry["center"], cuts_x, cuts_z)

    sets = {"ville_entiere": {"nodes": [entry["node"] for entry in decor]}}
    for entry in decor:
        sets.setdefault(entry["zone"], {"nodes": []})["nodes"].append(entry["node"])

    # Couleur dominante par mesh : distingue l'herbe des bâtiments.
    material_of = {}
    for index, node in enumerate(gltf.get("nodes", [])):
        if "mesh" in node:
            primitive = gltf["meshes"][node["mesh"]]["primitives"][0]
            material_of[index] = primitive.get("material")
    def colour_of(node_index):
        material_index = material_of.get(node_index)
        if material_index is None:
            return None
        factor = gltf["materials"][material_index].get("pbrMetallicRoughness", {}).get("baseColorFactor")
        return factor[:3] if factor else None

    # Dalles plates (sols praticables) : support des ancres de tournage.
    flat_slabs = []
    for entry in meshes:
        width = entry["max"][0] - entry["min"][0]
        depth = entry["max"][2] - entry["min"][2]
        height = entry["max"][1] - entry["min"][1]
        if height <= 3 and width > 4 and depth > 4:
            flat_slabs.append({
                "node": entry["node"], "width": width, "depth": depth,
                "center": entry["center"], "top": entry["max"][1],
                "area": width * depth,
            })

    # Socles et terrains plus grands que la ville : ils écrasent l'échelle et remplissent l'image.
    scale_x = max(1e-6, bounds["max"][0] - bounds["min"][0])
    scale_z = max(1e-6, bounds["max"][2] - bounds["min"][2])
    decor_area = scale_x * scale_z
    hidden = []
    for entry in meshes:
        width = entry["max"][0] - entry["min"][0]
        depth = entry["max"][2] - entry["min"][2]
        if width * depth > 1.2 * decor_area:
            hidden.append(entry["node"])

    # Niveau de la rue : le dessus des dalles plates à l'échelle de la ville (hors socle géant).
    # C'est là que le personnage doit poser les pieds, pas sur le bas des façades.
    import statistics
    tops = []
    for entry in meshes:
        if entry["role"] != "ground" or entry["node"] in hidden:
            continue
        width = entry["max"][0] - entry["min"][0]
        depth = entry["max"][2] - entry["min"][2]
        ratio = (width * depth) / decor_area
        if 0.1 <= ratio <= 1.2:
            tops.append(entry["max"][1])
    street_y = round(statistics.median(tops), 2) if tops else round(bounds["min"][1], 2)

    # Ancres de tournage : un point extérieur sûr (plus grande dalle plate) et des points
    # intérieurs décalés, exprimés dans les coordonnées du GLB (le rendu convertit).
    anchors = {}
    if flat_slabs:
        # priorité aux dalles au niveau de la rue (un toit fait 5 à 10 unités plus haut)
        street_like = [item for item in flat_slabs if abs(item["top"] - street_y) <= 2.5 and item["area"] > 200]
        main = max(street_like or flat_slabs, key=lambda item: item["area"])
        anchors["outdoor"] = {
            "name": "devant la maison",
            "pos": [round(main["center"][0], 2), round(main["top"], 2), round(main["center"][2], 2)],
            "slab": main["node"],
        }
        anchors["bedroom"] = {
            "name": "chambre",
            "pos": [round(main["center"][0] + main["width"] * 0.18, 2), round(main["top"], 2),
                    round(main["center"][2], 2)],
        }
        anchors["living"] = {
            "name": "salon",
            "pos": [round(main["center"][0] - main["width"] * 0.18, 2), round(main["top"], 2),
                    round(main["center"][2], 2)],
        }
        anchors["bed"] = {
            "name": "au lit",
            "pos": [round(main["center"][0] + main["width"] * 0.18, 2), round(main["top"], 2),
                    round(main["center"][2] + main["width"] * 0.10, 2)],
        }

    # Espace vert : la plus grande dalle plate verte (herbe), et le bâtiment le plus proche.
    grass = None
    for entry in flat_slabs:
        colour = colour_of(entry["node"])
        if not colour:
            continue
        r, g, b = colour
        if g > 0.18 and g > r * 1.25 and g > b * 1.25 and entry["area"] > decor_area * 0.2:
            if grass is None or entry["area"] > grass["area"]:
                grass = dict(entry, colour=colour)
    tall = []
    for entry in meshes:
        height = entry["max"][1] - entry["min"][1]
        width = entry["max"][0] - entry["min"][0]
        depth = entry["max"][2] - entry["min"][2]
        colour = colour_of(entry["node"])
        if height > 18 and 40 < width < 220 and 40 < depth < 220 and colour:
            r, g, b = colour
            if not (g > r * 1.25 and g > b * 1.25):
                tall.append(entry)
    if grass:
        import math
        gx, gz = grass["center"][0], grass["center"][2]
        nearest = min(tall, key=lambda m: (m["center"][0] - gx) ** 2 + (m["center"][2] - gz) ** 2) if tall else None
        if nearest:
            dx, dz = nearest["center"][0] - gx, nearest["center"][2] - gz
            length = math.hypot(dx, dz) or 1.0
            step = min(length * 0.45, 45)
            anchors["house_front"] = {
                "name": "devant la maison",
                "pos": [round(gx + dx / length * step, 2), round(grass["top"], 2), round(gz + dz / length * step, 2)],
                "facing": [round(dx / length, 3), round(dz / length, 3)],
                "building": nearest["node"],
            }
        tree = None
        for entry in meshes:
            colour = colour_of(entry["node"])
            if not colour:
                continue
            r, g, b = colour
            if g > 0.5 and g > r * 1.5 and g > b * 1.5:
                distance = (entry["center"][0] - gx) ** 2 + (entry["center"][2] - gz) ** 2
                if tree is None or distance < tree[0]:
                    tree = (distance, entry)
        dx, dz = (tree[1]["center"][0] - gx, tree[1]["center"][2] - gz) if tree else (1.0, 0.0)
        length = (dx * dx + dz * dz) ** 0.5 or 1.0
        anchors["green"] = {
            "name": "espace vert",
            "pos": [round(gx - dx / length * 12, 2), round(grass["top"], 2), round(gz - dz / length * 12, 2)],
            "facing": [round(dx / length, 3), round(dz / length, 3)],
            "slab": grass["node"],
        }

    inventory = {
        "schema_version": "roblox.sets.v3",
        "anchors": anchors,
        "decor_size": [round(scale_x, 1), round(bounds["max"][1] - bounds["min"][1], 1), round(scale_z, 1)],
        "street_y": street_y,
        "ground_slabs": len(tops),
        "hidden_nodes": hidden,
        "version": "v3-no-ground",
        "source": "brookhaven_rp.glb",
        "credit": CREDIT,
        "bounds": bounds,
        "ground_nodes": [entry["node"] for entry in meshes if entry["role"] == "ground"],
        "zone_cuts": {"x": cuts_x, "z": cuts_z},
        "sets": sets,
        "meshes": meshes,
    }
    return inventory


def write_inventory(glb_path, out_path):
    inventory = build(glb_path)
    payload = json.dumps(inventory, ensure_ascii=False, indent=2)
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write(payload)
    return {
        "ok": True,
        "out": out_path,
        "meshes": len(inventory["meshes"]),
        "sets": list(inventory["sets"].keys()),
        "bytes": len(payload),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--glb", default=os.path.join(ROOT, "F03_FULGUR", "CODEBASE", "assets", "brookhaven_rp.glb"))
    parser.add_argument("--out", default=os.path.join(ROOT, "F03_FULGUR", "CODEBASE", "sets.json"))
    args = parser.parse_args()
    print(json.dumps(write_inventory(args.glb, args.out), ensure_ascii=False))


if __name__ == "__main__":
    main()
