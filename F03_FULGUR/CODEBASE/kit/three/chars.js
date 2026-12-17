// Benny + Max built in CODE (rounded-box body + saved classic Roblox head mesh), rigged as a 6-joint rig
// that takes the SAME bone rotations as race_scene2.py. The crowd uses the same character with other outfits.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { loadingManager, canvasTex } from "./lib.js";
import * as T from "./textures.js";
import { buildHair } from "./hair.js";

const CH = "/roblox_shorts/characters/";
const AS = "/roblox_shorts/three/assets/";
const FACE_SET = new URLSearchParams(location.search).get("faceset") || "faces_rb";  // classic Roblox-style faces (user ref: R6 Roblox shorts)
const FACES = ["angry", "cry", "dizzy", "evil", "gritted", "happy", "nervous", "sad", "scared", "shocked", "silly", "sleepy", "smile", "smug"];
const tl = new THREE.TextureLoader(loadingManager);
function gltfTex(url) { const t = tl.load(url); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// joints (blender rest positions) + parent + bone direction (up / down)
const JOINTS = {
  hips: { p: [0, 0, 1], parent: null, dir: "up" }, torso: { p: [0, 0, 1], parent: "hips", dir: "up" },
  head: { p: [0, 0, 2], parent: "torso", dir: "up" },
  arm_L: { p: [0.75, 0, 1.9], parent: "torso", dir: "down" }, arm_R: { p: [-0.75, 0, 1.9], parent: "torso", dir: "down" },
  leg_L: { p: [0.25, 0, 1], parent: "hips", dir: "down" }, leg_R: { p: [-0.25, 0, 1], parent: "hips", dir: "down" },
};
const MESH_JOINT = { leg_L: "leg_L", leg_R: "leg_R", arm_L: "arm_L", arm_R: "arm_R", torso: "torso", head: "head", hair: "head", face_decal: "head" };
const BASIS = {
  up: new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)),
  down: new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)),
};
const _r = new THREE.Matrix4(), _e = new THREE.Euler(), _bi = new THREE.Matrix4();
// blender pose-bone XYZ euler (degrees, bone-local) -> quaternion in the (unrotated) parent frame
function boneQuat(dir, deg, out) {
  _e.set(deg[0] * Math.PI / 180, deg[1] * Math.PI / 180, deg[2] * Math.PI / 180, "ZYX");
  _r.makeRotationFromEuler(_e);
  const B = BASIS[dir]; _bi.copy(B).transpose();
  out.setFromRotationMatrix(new THREE.Matrix4().multiplyMatrices(B, _r).multiply(_bi));
  return out;
}

export const TEMPLATES = {};
// ---------------------------------------------------------------- characters built in CODE (no Blender, no GLB)
// Body = 5 rounded boxes with per-face UVs into the 3x2 clothing atlases (textures.py: row0 front/back/top, row1 left/right/bottom).
// Head = the classic Roblox head mesh saved once as data (assets/roblox_head.json). Hair = hair.js. Face sticker = grid projected onto the head.
const CELL = { front: [0, 0], back: [1, 0], top: [2, 0], left: [0, 1], right: [1, 1], bottom: [2, 1] };
function block(size, center, bevel) {
  const [sx, sy, sz] = size.map((v) => v / 2);
  const g = new RoundedBoxGeometry(size[0], size[1], size[2], 4, bevel);
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(x) / sx, ay = Math.abs(y) / sy, az = Math.abs(z) / sz;      // which flat face this vertex belongs to
    let cell, a, c;
    if (ay >= ax && ay >= az) { if (y < 0) { cell = "front"; a = x / sx; } else { cell = "back"; a = -x / sx; } c = z / sz; }
    else if (ax >= az) { if (x > 0) { cell = "left"; a = y / sy; } else { cell = "right"; a = -y / sy; } c = z / sz; }
    else { cell = "top"; a = x / sx; c = y / sy; if (z < 0) { cell = "bottom"; c = -y / sy; } }
    a = 0.004 + (Math.max(-1, Math.min(1, a)) + 1) / 2 * 0.992; c = 0.004 + (Math.max(-1, Math.min(1, c)) + 1) / 2 * 0.992;
    const [cx, cy] = CELL[cell];
    uv[i * 2] = (cx + a) / 3; uv[i * 2 + 1] = 1 - ((1 - cy) * 0.5 + c / 2);        // glTF-style v (textures load with flipY=false)
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.translate(...center);
  return g;
}
let HEAD_GEO = null;
async function headGeo() {
  if (HEAD_GEO) return HEAD_GEO;
  const d = await (await fetch(AS + "roblox_head.json")).json();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(d.position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(d.normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(d.uv, 2));
  g.setIndex(d.index); return (HEAD_GEO = g);
}
function faceDecalGeo(head) {   // 0.6 x 0.6 grid in front of the face, columns |x|>0.235 removed, projected onto the head (+1.5 mm)
  const mesh = new THREE.Mesh(head, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster();
  const N = 32, zc = 2.27, pos = [], uv = [], idx = [], id = {};
  for (let i = 0; i <= N; i++) for (let k = 0; k <= N; k++) {
    const x = -0.3 + 0.6 * i / N, z = zc - 0.3 + 0.6 * k / N;
    if (Math.abs(x) > 0.24) continue;
    rc.set(new THREE.Vector3(x, -2, z), new THREE.Vector3(0, 1, 0));
    const h = rc.intersectObject(mesh, false)[0];
    id[i + "," + k] = pos.length / 3;
    pos.push(x, h ? h.point.y - 0.0015 : -0.35, z); uv.push(i / N, 1 - k / N);
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
    const a = id[i + "," + k], b = id[i + 1 + "," + k], c = id[i + 1 + "," + (k + 1)], e = id[i + "," + (k + 1)];
    if ([a, b, c, e].some((v) => v === undefined)) continue;
    idx.push(a, b, c, a, c, e);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const BODY = {   // exact sizes of the approved characters (Blender units, feet at z=0, neck at z=2)
  torso: [[1.0, 0.5, 1.0], [0, 0, 1.5], 0.03], arm_L: [[0.5, 0.5, 1.0], [0.755, 0, 1.5], 0.04], arm_R: [[0.5, 0.5, 1.0], [-0.755, 0, 1.5], 0.04],
  leg_L: [[0.496, 0.5, 1.0], [0.25, 0, 0.5], 0.03], leg_R: [[0.496, 0.5, 1.0], [-0.25, 0, 0.5], 0.03],
};
export async function loadTemplates() {
  const head = await headGeo(), decal = faceDecalGeo(head), I = new THREE.Matrix4();
  for (const name of ["benny", "max"]) {
    const tx = (n) => gltfTex(`${CH}${name}/tex/${n}.png`);
    const cloth = (n, r) => new THREE.MeshPhysicalMaterial({ map: tx(n), roughness: r, sheen: 1, sheenColor: new THREE.Color(0.3, 0.3, 0.3), sheenRoughness: 0.5 });
    const mats = { torso: cloth("torso", 0.8), arm: cloth("arm", 0.8), leg: cloth("leg", 0.75) };
    const parts = Object.entries(BODY).map(([k, [sz, c, bv]]) => ({ key: k, joint: k, geo: block(sz, c, bv), mat: mats[k.startsWith("arm") ? "arm" : k.startsWith("leg") ? "leg" : "torso"], mw: I }));
    parts.push({ key: "head", joint: "head", geo: head, mat: new THREE.MeshStandardMaterial({ map: tx("head"), roughness: 0.45 }), mw: I });
    parts.push({ key: "hair", joint: "head", geo: null, mat: null, mw: I });
    const faces = {};
    for (const f of FACES) faces[f] = gltfTex(`${CH}${name}/tex/${FACE_SET}/${f}.png`);
    parts.push({ key: "face_decal", joint: "head", geo: decal, mat: new THREE.MeshLambertMaterial({ map: faces.smile }), mw: I });
    TEMPLATES[name] = { parts, faces };
  }
  TEMPLATES.benny.hair = [[0.32, 0.13, 0.025], [0.62, 0.32, 0.06]];
  TEMPLATES.max.hair = [[0.03, 0.025, 0.03], [0.11, 0.09, 0.1]];
}
// Ken Perlin improved noise (same family Blender's Noise Texture uses)
const PERM = (() => { const p = []; for (let i = 0; i < 256; i++) p[i] = i; let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.concat(p); })();
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
function grad(h, x, y, z) { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
function perlin(x, y, z) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255; x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z), P = PERM;
  const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
  return lerp(lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
function fbm(x, y, z) { let a = 1, f = 1, s = 0, n = 0; for (let o = 0; o < 3; o++) { s += a * perlin(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2; } return 0.5 + 0.5 * s / n; }
function hairGeo(geo, mw, c0, c1) {
  const g = geo.clone(); const p = g.attributes.position; const v = new THREE.Vector3();
  const box = new THREE.Box3(); const pts = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mw); pts.push(v.clone()); box.expandByPoint(v); }
  const sz = box.getSize(new THREE.Vector3()); const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const q = pts[i]; const t = THREE.MathUtils.clamp(fbm(6 * (q.x - box.min.x) / sz.x + 3.1, 6 * (q.y - box.min.y) / sz.y + 1.7, 6 * (q.z - box.min.z) / sz.z + 0.3), 0, 1);
    for (let k = 0; k < 3; k++) col[i * 3 + k] = (c0[k] + (c1[k] - c0[k]) * t) * [1.06, 0.9, 0.72][k];
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); return g;
}
const hairCache = new Map();
// Roblox look = matte painted plastic (tutorial frames). Shiny skin + shiny hair made Benny/Max read as Lego minifigs.
const _Q = new URLSearchParams(location.search);
export const MATTE = { skinR: +(_Q.get("skinR") || 0.78), hairR: +(_Q.get("hairR") || 0.68) };
// Blender path tracing bounces the hoodie colour up onto the chin/cheeks and gives the skin a warm soft look (subsurface).
// three.js has no GI, so add that bounce: light from below tinted by the hoodie, plus a warm wrap in the shadow side.
const BOUNCE = { benny: [1.0, 0.45, 0.14], max: [0.5, 0.7, 0.6] };  // max: teal mixed with warm, pure teal turned his face green
function addBounce(mat, col, k) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBounce = { value: new THREE.Vector3(...col).multiplyScalar(k) };
    sh.fragmentShader = "uniform vec3 uBounce;" + String.fromCharCode(10) + sh.fragmentShader.replace("#include <opaque_fragment>",
      `{ vec3 wN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
         float down = smoothstep(0.35, -0.9, wN.y);
         outgoingLight += diffuseColor.rgb * uBounce * down;
         outgoingLight *= mix(vec3(1.0), vec3(1.04, 0.97, 0.9), 1.0 - smoothstep(0.0, 0.6, dot(outgoingLight, vec3(0.333)))); }
       #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "bounce" + col.join(",") + k;
}

/** build a character: { root, j (joint groups), setFace(name), pose(rots), mats } */
export function makeChar(tplName, o = {}) {
  const tpl = TEMPLATES[tplName];
  const root = new THREE.Group(); root.name = o.name || tplName;
  const j = {};
  for (const [n, J] of Object.entries(JOINTS)) {
    const g = new THREE.Group(); g.name = n; j[n] = g;
    const pp = J.parent ? JOINTS[J.parent].p : [0, 0, 0];
    g.position.set(J.p[0] - pp[0], J.p[1] - pp[1], J.p[2] - pp[2]);
    (J.parent ? j[J.parent] : root).add(g);
  }
  let faceMat = null;
  const hairCols = o.hair || tpl.hair;
  for (const part of tpl.parts) {
    if (part.key === "hair" && o.noHair) continue;
    let mat = part.mat, geo = part.geo, partMw = part.mw;
    if (part.key === "face_decal") { // matte sticker (diffuse only): a glossy decal catches the camera key light and turns the black ink lines brown/faded
      mat = new THREE.MeshLambertMaterial({ map: part.mat.map, transparent: true, alphaTest: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -2, side: THREE.DoubleSide }); faceMat = mat; }
    else if (part.key === "hair") {
      const style = o.hairStyle || tplName;
      const k = tplName + style + hairCols.flat().join(",");
      if (!hairCache.has(k)) { const hp = tpl.parts.find((q) => q.key === "head"); hairCache.set(k, buildHair(hp.geo, hp.mw, hairCols, style)); }
      geo = hairCache.get(k); partMw = new THREE.Matrix4();
      mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: +(MATTE.hairR), metalness: 0, specularIntensity: 0.35, envMapIntensity: 0.3, side: THREE.DoubleSide });  // matte like real Roblox hair (glossy hair = Lego hair piece)
    } else if (o.outfit && ["torso", "arm_L", "arm_R", "leg_L", "leg_R"].includes(part.key)) {
      mat = o.outfit[part.key.startsWith("torso") ? "torso" : part.key.startsWith("arm") ? "arm" : "leg"];
    } else if (mat.sheen !== undefined && mat.sheen > 0) {
      mat = mat.clone(); mat.sheen = 1; mat.sheenColor = new THREE.Color(0.3, 0.3, 0.3); mat.sheenRoughness = 0.5;
    }
    if (part.key === "head") { mat = mat.clone(); mat.roughness = MATTE.skinR; if (mat.specularIntensity !== undefined) mat.specularIntensity = 0.4; if (o.skin) mat.color = new THREE.Color(o.skin); addBounce(mat, o.bounce || BOUNCE[tplName], o.bounceK ?? 0.9); }
    const m = new THREE.Mesh(geo, mat);
    const pivot = new THREE.Matrix4().makeTranslation(...JOINTS[part.joint].p);
    m.applyMatrix4(pivot.invert().multiply(partMw));
    m.castShadow = !["hair", "face_decal"].includes(part.key); m.receiveShadow = true;
    if (part.key === "face_decal") { m.renderOrder = 2; m.userData.decal = true; }
    j[part.joint].add(m);
  }
  if (o.bib) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ map: canvasTex(T.bib(o.bib[0], o.bib[1])), roughness: 0.7 }));
    pl.rotation.x = Math.PI / 2;  // plane normal +z -> -y (faces forward)
    pl.position.set(0, -0.268, 1.36 - 1.0); pl.castShadow = false; pl.receiveShadow = true;
    j.torso.add(pl);
  }
  if (o.cap) {
    const cm = new THREE.MeshStandardMaterial({ color: o.cap, roughness: 0.6 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.335, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), cm);
    dome.rotation.x = Math.PI / 2; dome.scale.set(1, 0.78, 1); dome.position.set(0, 0.01, 0.4);
    const bg = new THREE.CylinderGeometry(0.34, 0.34, 0.035, 24, 1, false, -Math.PI / 2, Math.PI); bg.rotateX(Math.PI / 2);
    const b2 = new THREE.Mesh(bg, cm); b2.position.set(0, -0.12, 0.43); b2.scale.set(1, 1.15, 1);
    [dome, b2].forEach((m) => { m.castShadow = true; j.head.add(m); });
  }
  const pose = (rots) => {
    for (const n of Object.keys(JOINTS)) boneQuat(JOINTS[n].dir, rots[n] || [0, 0, 0], j[n].quaternion);
  };
  const setFace = (f) => { if (faceMat && (o.faces || tpl.faces)[f]) { faceMat.map = (o.faces || tpl.faces)[f]; faceMat.needsUpdate = false; } };
  if (o.scale) root.scale.setScalar(o.scale);
  return { root, j, pose, setFace };
}

// crowd outfits (made by textures.py with other hoodie/jeans colours)
export function crowdOutfits() {
  const out = [];
  for (let i = 0; i < 10; i++) {
    const d = `${AS}crowd/c${i}/tex/`;
    const mk = (n) => new THREE.MeshPhysicalMaterial({ map: gltfTex(d + n + ".png"), roughness: n === "leg" ? 0.75 : 0.8, sheen: 1, sheenColor: new THREE.Color(0.3, 0.3, 0.3), sheenRoughness: 0.5 });
    out.push({ torso: mk("torso"), arm: mk("arm"), leg: mk("leg") });
  }
  return out;
}

// the moms' pink bathrobe (textures.py + painted robe front)
export function momOutfit() {
  const d = `${AS}mom/tex/`;
  const mk = (n) => new THREE.MeshPhysicalMaterial({ map: gltfTex(d + n + ".png"), roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0.35, 0.3, 0.32), sheenRoughness: 0.6 });
  return { torso: mk("torso"), arm: mk("arm"), leg: mk("leg") };
}
