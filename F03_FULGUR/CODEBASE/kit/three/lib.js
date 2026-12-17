// shared helpers: deterministic random, materials, canvas textures, merged static geometry
// All world code works in BLENDER coordinates (x right, y along the street, z up);
// the WORLD group is rotated so three.js sees it Y-up.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const ROOT = "/";                       // server root = projects folder

// ---------------------------------------------------------------- random (seeded, repeatable)
export function rng(seed) {
  let s = seed >>> 0 || 1;
  const f = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (b - a) * ((s - 1) / 2147483646); };
  f.pick = (arr) => arr[Math.floor(f() * arr.length) % arr.length];
  return f;
}

// ---------------------------------------------------------------- loading
export const loadingManager = new THREE.LoadingManager();
const texLoader = new THREE.TextureLoader(loadingManager);
const texCache = {};
export function tex(url, { srgb = true, repeat = true } = {}) {
  const k = url + srgb;
  if (texCache[k]) return texCache[k];
  const t = texLoader.load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return (texCache[k] = t);
}

// ---------------------------------------------------------------- materials
const matCache = {};
export function M(hex, rough = 0.6, metal = 0, opts = {}) {
  const k = [hex, rough, metal, JSON.stringify(opts)].join("|");
  if (matCache[k]) return matCache[k];
  const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, ...opts });
  return (matCache[k] = m);
}
export function emissive(hex, strength = 1.5) {
  return M(hex, 0.5, 0, { emissive: new THREE.Color(hex), emissiveIntensity: strength });
}
export function canvasMat(canvas, scale, opts = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, ...opts });
  if (scale) m.userData.worldUV = scale;
  return m;
}
export function canvasTex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export function cnv(w, h, fn) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); fn(g, w, h); return c;
}

// ---------------------------------------------------------------- merged static geometry, per material
const ACC = new Map();
function worldUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (az >= ax && az >= ay) { u = p.getX(i); v = p.getY(i); }
    else if (ax >= ay) { u = p.getY(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getZ(i); }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
export function add(geo, mat) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(k)) geo.deleteAttribute(k);
  if (mat.userData.worldUV) worldUV(geo, mat.userData.worldUV);
  if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  if (!ACC.has(mat)) ACC.set(mat, []);
  ACC.get(mat).push(geo);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function place(geo, loc, rot = [0, 0, 0], scl = [1, 1, 1]) {
  _e.set(rot[0], rot[1], rot[2], "ZYX"); _q.setFromEuler(_e);
  _m.compose(_p.set(...loc), _q, _s.set(...scl));
  geo.applyMatrix4(_m); return geo;
}
export function box(size, loc, mat, bevel = 0, rot) {
  const g = bevel > 0 ? new RoundedBoxGeometry(size[0], size[1], size[2], 2, Math.min(bevel, Math.min(...size) / 2 - 1e-4))
    : new THREE.BoxGeometry(...size);
  add(place(g, loc, rot), mat);
}
export function cyl(r, h, loc, mat, segs = 16, rot = [0, 0, 0], r2) {
  const g = new THREE.CylinderGeometry(r2 ?? r, r, h, segs);
  g.rotateX(Math.PI / 2);                              // cylinder axis -> blender Z
  add(place(g, loc, rot), mat);
}
export function ball(r, loc, mat, scl = [1, 1, 1], ws = 16, hs = 12) {
  add(place(new THREE.SphereGeometry(r, ws, hs), loc, [0, 0, 0], scl), mat);
}
export function tri(a, b, c, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0.5, 1]), 2));
  g.computeVertexNormals(); add(g, mat);
}
// a textured quad (own mesh, not merged: used for signs with unique canvases)
export function quad(parent, w, h, loc, rot, map, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map, roughness: 0.55, transparent: !!opts.alpha, alphaTest: opts.alpha ? 0.5 : 0, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, ...opts.mat }));
  m.position.set(...loc); m.rotation.set(rot[0], rot[1], rot[2], "ZYX");
  m.castShadow = !!opts.cast; m.receiveShadow = true;
  parent.add(m); return m;
}
// plane standing upright facing direction (nx, ny) in the XY ground plane
export function uprightRot(nx, ny) { return [Math.PI / 2, 0, Math.atan2(nx, -ny)]; }

export function flush(parent, { cast = true, noShadow = new Set() } = {}) {
  for (const [mat, geos] of ACC) {
    const g = mergeGeometries(geos, false);
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = cast && !noShadow.has(mat); mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
  }
  ACC.clear();
}
// textured quad from 4 corners (a=bottom-left, b=bottom-right, c=top-right, d=top-left of the image)
export function quadPts(parent, a, b, c, d, map, opts = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.7, side: THREE.DoubleSide, ...opts.mat }));
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
