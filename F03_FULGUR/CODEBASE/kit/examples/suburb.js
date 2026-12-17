// "6:66" town: a dawn suburb street + Benny's house with REAL rooms (the living-room window looks onto the real street).
// Blender coords: x across the street (+x = east), y along it, z up. Characters are ~2.65 tall, so rooms are Roblox-sized.
import * as THREE from "three";
import { rng, M, emissive, canvasMat, canvasTex, cnv, box, cyl, ball, tri, quad, flush, uprightRot } from "../three/lib.js";
import * as T from "../three/textures.js";

export const WALL_H = 4.6;        // ceiling height inside
const WT = 0.22;                  // wall thickness

// ---------------------------------------------------------------- canvas textures
const siding = (col) => cnv(512, 512, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) { g.fillStyle = "rgba(0,0,0,0.16)"; g.fillRect(0, y + 28, w, 4); g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(0, y, w, 3); }
});
const woodFloor = () => cnv(1024, 1024, (g, w, h) => {
  const R = rng(5);
  for (let x = 0; x < w; x += 64) for (let y = -R(0, 300); y < h; y += 300) {
    const c = 120 + R(-14, 14); g.fillStyle = `rgb(${c + 40},${c},${c - 45})`; g.fillRect(x, y, 62, 298);
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x + 62, y, 2, 300); g.fillRect(x, y + 298, 64, 2);
  }
});
const rugTex = (a, b) => cnv(512, 512, (g, w, h) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; g.lineWidth = 22; g.strokeRect(30, 30, w - 60, h - 60);
  g.lineWidth = 8; g.strokeRect(70, 70, w - 140, h - 140);
  g.fillStyle = b; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(w / 2, h / 2, 30 + i * 30, 0, 7); g.lineWidth = 6; g.stroke(); }
});
const stripes = (a, b, n = 10) => cnv(512, 512, (g, w, h) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(0, (i * h) / n, w, h / n + 1); } });
const tiles = (a, b) => cnv(512, 512, (g, w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * 64, j * 64, 64, 64); } });
const frameArt = (seed) => cnv(256, 320, (g, w, h) => {
  const R = rng(seed); g.fillStyle = "#3b2a1c"; g.fillRect(0, 0, w, h); g.fillStyle = "#f3ead8"; g.fillRect(16, 16, w - 32, h - 32);
  g.fillStyle = `hsl(${R(0, 360)},45%,62%)`; g.fillRect(28, 28, w - 56, h - 56);
  g.fillStyle = "#f4d9b8"; g.beginPath(); g.arc(w / 2 - 30, h / 2, 34, 0, 7); g.fill(); g.beginPath(); g.arc(w / 2 + 34, h / 2 + 8, 28, 0, 7); g.fill();
  g.fillStyle = "#222"; [[-42, -6], [-18, -6], [24, 2], [44, 2]].forEach(([x, y]) => { g.beginPath(); g.arc(w / 2 + x, h / 2 + y, 4, 0, 7); g.fill(); });
});
const posterTex = (t, bg, fg) => cnv(384, 512, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = "bold 64px Arial Black, Arial"; g.textAlign = "center";
  t.split("\n").forEach((l, i) => g.fillText(l, w / 2, 120 + i * 80));
  g.beginPath(); g.arc(w / 2, 380, 70, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(w / 2, 380, 40, 0, 7); g.fill();
});
// digital clock display (red 7-seg look); redrawn when the time changes
export function clockCanvas() { const c = document.createElement("canvas"); c.width = 512; c.height = 224; return c; }
export function drawClock(c, text, on = true) {
  const g = c.getContext("2d"); g.fillStyle = "#0b0505"; g.fillRect(0, 0, c.width, c.height);
  g.font = "bold 170px 'Courier New', monospace"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "rgba(255,40,30,0.10)"; g.fillText("8:88", c.width / 2 + 10, c.height / 2 + 10);
  if (on) { g.shadowColor = "#ff2a1a"; g.shadowBlur = 24; g.fillStyle = "#ff3a26"; g.fillText(text, c.width / 2 + 10, c.height / 2 + 10); g.shadowBlur = 0; }
  g.font = "bold 34px Arial"; g.fillStyle = on ? "#ff3a26" : "#401010"; g.fillText("AM", c.width - 50, 40);
}
function bankSign(text) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 640;
  const g = c.getContext("2d"); g.fillStyle = "#1d2a4a"; g.fillRect(0, 0, 1024, 640); g.fillStyle = "#f2c94c"; g.fillRect(0, 0, 1024, 170);
  g.fillStyle = "#1d2a4a"; g.font = "bold 120px Arial Black, Arial"; g.textAlign = "center"; g.fillText("TOWN BANK", 512, 132);
  g.fillStyle = "#050505"; g.fillRect(60, 210, 904, 380);
  g.font = "bold 300px 'Courier New', monospace"; g.textBaseline = "middle"; g.shadowColor = "#ff2a1a"; g.shadowBlur = 40; g.fillStyle = "#ff3a26"; g.fillText(text, 512, 410);
  return c;
}

// ---------------------------------------------------------------- walls with holes (doors / windows)
// wall in a plane: axis "x" = wall runs along x at y=c ; axis "y" = runs along y at x=c
function wall(axis, c, a0, a1, mat, holes = [], z0 = 0, z1 = WALL_H, t = WT) {
  const seg = (s0, s1, h0, h1) => {
    if (s1 - s0 < 1e-3 || h1 - h0 < 1e-3) return;
    const m = (s0 + s1) / 2, zm = (h0 + h1) / 2;
    if (axis === "x") box([s1 - s0, t, h1 - h0], [m, c, zm], mat); else box([t, s1 - s0, h1 - h0], [c, m, zm], mat);
  };
  const hs = [...holes].sort((p, q) => p.a0 - q.a0); let s = a0;
  for (const h of hs) { seg(s, h.a0, z0, z1); seg(h.a0, h.a1, z0, h.z0); seg(h.a0, h.a1, h.z1, z1); s = h.a1; }
  seg(s, a1, z0, z1);
}
function glass(axis, c, a0, a1, z0, z1, tint = "#9fc4e8", lit = 0) {
  const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.05, metalness: 0, transmission: 0, transparent: true, opacity: 0.22,
    emissive: new THREE.Color(lit ? "#ffcf8a" : "#000"), emissiveIntensity: lit, depthWrite: false });
  const g = new THREE.PlaneGeometry(a1 - a0, z1 - z0); const me = new THREE.Mesh(g, m);
  if (axis === "x") { me.position.set((a0 + a1) / 2, c, (z0 + z1) / 2); me.rotation.set(Math.PI / 2, 0, 0, "ZYX"); }
  else { me.position.set(c, (a0 + a1) / 2, (z0 + z1) / 2); me.rotation.set(Math.PI / 2, 0, Math.PI / 2, "ZYX"); }
  me.renderOrder = 3; return me;
}
// window frame + mullions + sill around a hole
function winFrame(axis, c, a0, a1, z0, z1, mat, out = 1, mull = true) {
  const f = 0.12, d = 0.32;
  const B = (len, loc, vert) => axis === "x" ? box(vert ? [f, d, len] : [len, d, f], loc, mat) : box(vert ? [d, f, len] : [d, len, f], loc, mat);
  const P = (a, z) => axis === "x" ? [a, c, z] : [c, a, z];
  B(a1 - a0 + f * 2, P((a0 + a1) / 2, z0 - f / 2), false); B(a1 - a0 + f * 2, P((a0 + a1) / 2, z1 + f / 2), false);
  B(z1 - z0, P(a0 - f / 2, (z0 + z1) / 2), true); B(z1 - z0, P(a1 + f / 2, (z0 + z1) / 2), true);
  if (mull) { B(z1 - z0, P((a0 + a1) / 2, (z0 + z1) / 2), true); B(a1 - a0, P((a0 + a1) / 2, (z0 + z1) / 2), false); }
  // sill sticking out
  if (axis === "x") box([a1 - a0 + 0.5, 0.5, 0.12], [(a0 + a1) / 2, c + out * 0.25, z0 - 0.12], mat);
  else box([0.5, a1 - a0 + 0.5, 0.12], [c + out * 0.25, (a0 + a1) / 2, z0 - 0.12], mat);
}

// ---------------------------------------------------------------- props
function tree(x, y, s, R) {
  const trunk = M("#6b4527", 0.9), leaf = M(R.pick(["#3f8f3a", "#4b9c3e", "#357f35", "#5aa845"]), 0.85);
  cyl(0.35 * s, 3.4 * s, [x, y, 1.7 * s], trunk, 10);
  for (let i = 0; i < 6; i++) ball(R(1.4, 2.1) * s, [x + R(-1.2, 1.2) * s, y + R(-1.2, 1.2) * s, (4.2 + R(0, 2.2)) * s], leaf, [1, 1, 0.9], 12, 9);
}
function bush(x, y, R) { const m = M(R.pick(["#3d8a3c", "#4f9a3f", "#2f7a35"]), 0.9); for (let i = 0; i < 3; i++) ball(R(0.6, 0.9), [x + R(-0.5, 0.5), y + R(-0.5, 0.5), 0.5], m, [1, 1, 0.8], 10, 8); }
function flowers(x0, x1, y, R) {
  box([x1 - x0, 0.9, 0.22], [(x0 + x1) / 2, y, 0.11], M("#5b3a24", 1));
  for (let x = x0 + 0.2; x < x1; x += 0.36) { cyl(0.03, 0.5, [x, y + R(-0.2, 0.2), 0.45], M("#3b7a2e", 0.9), 5); ball(0.13, [x, y + R(-0.2, 0.2), 0.72], M(R.pick(["#ff5e7e", "#ffd23f", "#ff8c3a", "#c86bff", "#ffffff"]), 0.6), [1, 1, 1], 8, 6); }
}
function mailbox(x, y, col) { cyl(0.07, 1.3, [x, y, 0.65], M("#3a3a3a", 0.6), 6); box([0.5, 0.9, 0.5], [x, y, 1.45], M(col, 0.5), 0.12); box([0.06, 0.08, 0.35], [x + 0.28, y + 0.2, 1.6], M("#e8322f", 0.5)); }
function fence(x, y0, y1, R) {
  const w = M("#f4f1ea", 0.7);
  for (let y = y0; y <= y1; y += 0.55) { box([0.12, 0.14, 1.3], [x, y, 0.65], w); tri([x - 0.06, y - 0.07, 1.3], [x - 0.06, y + 0.07, 1.3], [x - 0.06, y, 1.45], w); }
  box([0.08, y1 - y0, 0.12], [x + 0.04, (y0 + y1) / 2, 0.45], w); box([0.08, y1 - y0, 0.12], [x + 0.04, (y0 + y1) / 2, 1.05], w);
}
function lampPost(x, y) {
  cyl(0.12, 6.2, [x, y, 3.1], M("#2b2f36", 0.5, 0.4), 10); box([1.2, 0.14, 0.14], [x + Math.sign(-x) * 0.5, y, 6.1], M("#2b2f36", 0.5, 0.4));
  ball(0.3, [x + Math.sign(-x) * 1.0, y, 5.9], emissive("#ffd9a0", 2.2), [1, 1, 0.7], 10, 8);
}
function car(x, y, col, rot = 0) {
  const g = new THREE.Group(); g.position.set(x, y, 0); g.rotation.z = rot;
  const body = M(col, 0.35, 0.2), dark = M("#1d2128", 0.4), glassM = M("#24384f", 0.1, 0.3), tire = M("#151515", 0.8);
  const add = (geo, m, p) => { const me = new THREE.Mesh(geo, m); me.position.set(...p); me.castShadow = me.receiveShadow = true; g.add(me); };
  add(new THREE.BoxGeometry(2.1, 4.4, 0.9), body, [0, 0, 0.85]); add(new THREE.BoxGeometry(1.9, 2.4, 0.75), body, [0, 0.2, 1.65]);
  add(new THREE.BoxGeometry(1.95, 2.2, 0.62), glassM, [0, 0.2, 1.66]);
  for (const sx of [-1, 1]) for (const sy of [-1.35, 1.35]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), tire); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.0, sy, 0.42); w.castShadow = true; g.add(w); }
  add(new THREE.BoxGeometry(0.5, 0.06, 0.18), emissive("#fff4d6", 0.4), [-0.6, -2.21, 0.95]); add(new THREE.BoxGeometry(0.5, 0.06, 0.18), emissive("#fff4d6", 0.4), [0.6, -2.21, 0.95]);
  add(new THREE.BoxGeometry(2.12, 0.1, 0.2), dark, [0, 0, 0.42]);
  return g;
}

// ---------------------------------------------------------------- a neighbour house (front faces the street)
// side s = +1 east (facade at x=+10 facing -x) or -1 west. kitchen=true -> front-left window is a lit kitchen with a stove spot.
function house(W, s, yc, cols, R, kitchen) {
  const fx = s * 10, back = s * 22, wallM = canvasMat(siding(cols.wall), 2.0, { roughness: 0.85 }), trim = M("#f7f4ee", 0.6), dark = M("#2d2420", 0.8);
  const y0 = yc - 6, y1 = yc + 6;
  // front wall with holes: kitchen window (left as seen from street), door, right window
  const ky = yc - s * 3.4, dy = yc + s * 0.6, ry = yc + s * 4.0;
  const holes = [{ a0: ky - 1.3, a1: ky + 1.3, z0: 1.6, z1: 3.6 }, { a0: dy - 0.9, a1: dy + 0.9, z0: 0.2, z1: 3.5 }, { a0: ry - 1.1, a1: ry + 1.1, z0: 1.6, z1: 3.6 }];
  wall("y", fx, y0, y1, wallM, holes, 0, 5.2, 0.3);
  // other walls (solid box shell)
  box([Math.abs(back - fx), 0.3, 5.2], [(fx + back) / 2, y0, 2.6], wallM); box([Math.abs(back - fx), 0.3, 5.2], [(fx + back) / 2, y1, 2.6], wallM);
  box([0.3, 12, 5.2], [back, yc, 2.6], wallM);
  box([Math.abs(back - fx), 12, 0.2], [(fx + back) / 2, yc, 5.2], M("#e9e2d6", 0.9));          // ceiling
  box([Math.abs(back - fx) + 0.6, 12.6, 0.4], [(fx + back) / 2, yc, 0.0], M("#b9b2a6", 0.9));   // foundation
  // gable roof (ridge along x, slopes toward +y/-y)
  const roofM = canvasMat(T.roofTiles(cols.roof), 2.5, { roughness: 0.8 }), rz = 5.2, rt = 8.4, ex = 0.8;
  const xa = fx + s * ex, xb = back - s * ex;
  tri([xa, y0 - ex, rz], [xb, y0 - ex, rz], [xb, yc, rt], roofM); tri([xa, y0 - ex, rz], [xb, yc, rt], [xa, yc, rt], roofM);
  tri([xa, y1 + ex, rz], [xa, yc, rt], [xb, yc, rt], roofM); tri([xa, y1 + ex, rz], [xb, yc, rt], [xb, y1 + ex, rz], roofM);
  tri([fx, y0, rz], [fx, yc, rt], [fx, y1, rz], wallM); tri([back, y0, rz], [back, y1, rz], [back, yc, rt], wallM);
  box([0.3, 12.8, 0.25], [fx + s * 0.05, yc, rz], trim);                                   // fascia
  box([1.0, 1.0, 2.6], [fx + s * 6, yc + 3, 8.2], M("#8a4a36", 0.9));                     // chimney
  // windows: frames + glass + backing rooms
  for (const [a, lit] of [[ky, kitchen], [ry, false]]) {
    winFrame("y", fx - s * 0.16, a - 1.3 + (a === ry ? 0.2 : 0), a + 1.3 - (a === ry ? 0.2 : 0), 1.6, 3.6, trim, -s, !(lit && a === ky));
    W.add(glass("y", fx, a - 1.3, a + 1.3, 1.6, 3.6, "#a8c8e8", 0));
    // shutters
    box([0.1, 0.6, 2.2], [fx - s * 0.2, a - 1.75, 2.6], M(cols.shutter, 0.6)); box([0.1, 0.6, 2.2], [fx - s * 0.2, a + 1.75, 2.6], M(cols.shutter, 0.6));
  }
  // door + porch
  box([0.12, 1.8, 3.3], [fx - s * 0.1, dy, 1.85], M(cols.door, 0.5)); ball(0.08, [fx - s * 0.2, dy + s * 0.55, 1.9], M("#d6b45a", 0.3, 0.8), [1, 1, 1], 8, 6);
  box([0.2, 2.3, 0.18], [fx - s * 0.18, dy, 3.6], trim);
  box([2.2, 3.4, 0.25], [fx - s * 1.1, dy, 0.12], M("#cfc8bb", 0.9)); box([1.0, 3.0, 0.25], [fx - s * 2.5, dy, 0.0], M("#cfc8bb", 0.9));
  ball(0.2, [fx - s * 0.25, dy - 1.3, 3.2], emissive("#ffd9a0", 1.6), [1, 1, 1.3], 8, 6);  // porch light
  // inside (kitchen window shows a lit kitchen; the other a dim room with curtains)
    if (kitchen) {   // interior is on the +s side of the facade; mom stands behind a counter that sits right under the window
    const I = (d) => fx + s * d, cm = M("#f4e3c3", 0.8);
    box([0.2, 3.4, 4.6], [I(3.6), ky, 2.6], cm); box([3.4, 0.2, 4.6], [I(1.9), ky - 1.7, 2.6], cm); box([3.4, 0.2, 4.6], [I(1.9), ky + 1.7, 2.6], cm);
    box([0.9, 3.2, 1.5], [I(0.75), ky, 0.75], M("#ffffff", 0.5)); box([0.95, 1.2, 0.06], [I(0.75), ky, 1.53], M("#222", 0.4));
    box([0.7, 3.2, 1.0], [I(3.2), ky, 3.6], M(cols.cab, 0.6)); box([0.7, 3.2, 1.4], [I(3.2), ky, 0.7], M(cols.cab, 0.6));
    ball(0.25, [I(1.9), ky, 4.3], emissive("#ffe2b0", 3.0), [1, 1, 0.7], 10, 8);
    const L = new THREE.PointLight("#ffd9a8", 7, 7, 2); L.position.set(I(1.6), ky, 4.0); W.add(L);
  } else {
    box([0.2, 3.0, 2.6], [fx + s * 1.2, ky, 2.6], M("#3a3b45", 1));
  }
  box([0.2, 2.8, 2.6], [fx + s * 1.2, ry, 2.6], M("#3a3b45", 1));
  quad(W, 1.1, 2.0, [fx + s * 0.25, ry - 0.7, 2.6], uprightRot(-s, 0), canvasTex(T.curtain(cols.curtain)), { double: true });
  quad(W, 1.1, 2.0, [fx + s * 0.25, ry + 0.7, 2.6], uprightRot(-s, 0), canvasTex(T.curtain(cols.curtain)), { double: true });
  // yard: driveway, path, lawn bits, flowers, bushes, mailbox, tree, fence
  box([5.4, 3.2, 0.06], [s * 7.5, ry, 0.03], M("#9a968e", 0.95));   // driveway
  box([4.2, 1.2, 0.05], [s * 7.6, dy, 0.03], M("#c9c2b4", 0.9));
  flowers(Math.min(fx - s * 0.4, fx - s * 1.3), Math.max(fx - s * 0.4, fx - s * 1.3), ky, R);
  bush(fx - s * 0.9, ry + 2.0, R); bush(fx - s * 0.9, y0 + 0.8, R);
  mailbox(s * 5.9, dy + s * 1.8, cols.door);
  if (!kitchen) tree(s * 8.0, yc + 5.0, R(0.8, 1.0), R);
  fence(s * 9.6 + s * 0.0, y1 + 0.2, y1 + 1.8, R);
  return { kitchen: kitchen ? { x: fx + s * 1.95, y: ky, face: -s } : null, lawn: { x: s * 7.2, y: yc - s * 1.0 }, door: { x: fx, y: dy } };
}

// ---------------------------------------------------------------- Benny's house: real rooms
// front zone F x[-15,-10] (living room + kitchen), wall x=-15 with arch y[4.6,6.6], hallway x[-17,-15], wall x=-17 with
// doors (Benny y 3.05, Mom y -4.05), Benny room x[-24,-17] y[0.2,7], Mom room x[-24,-17] y[-7,-0.2].
export const BH = {
  win: { y0: -1.2, y1: 2.8, z0: 1.3, z1: 3.9 }, frontDoorY: 5.4, arch: [4.6, 6.6], bennyDoor: 3.05, momDoor: -4.05,
  bed: { x0: -23.8, x1: -20.2, y: 5.25, top: 1.15 }, night: { x: -23.4, y: 3.35 }, stove: { x: -12.6, y: -6.2 },
  couch: { x: -13.6, y: 2.6 }, tv: { x: -10.5, y: 6.0 },
};
function bennyHouse(W, R) {
  const ext = canvasMat(siding("#b8d6e8"), 2.0, { roughness: 0.85 }), trim = M("#f7f4ee", 0.6);
  const wallp = canvasMat(T.wallpaper("#f3e6cc", "#e8d6b3"), 2.4, { roughness: 0.9 });
  const bedWall = canvasMat(stripes("#9cc9e8", "#b7d9f0", 12), 3.0, { roughness: 0.9 });
  const momWall = canvasMat(T.wallpaper("#f0d7df", "#e6c2cf"), 2.4, { roughness: 0.9 });
  const hallWall = canvasMat(T.wallpaper("#e9e1cf", "#dccfb4"), 2.4, { roughness: 0.9 });
  const floor = canvasMat(woodFloor(), 4.0, { roughness: 0.6 });
  // floors / ceilings
  box([14.2, 14.4, 0.2], [-17, 0, -0.1], floor);
  box([5.0, 4.0, 0.06], [-12.4, -5.0, 0.03], canvasMat(tiles("#f4f1ea", "#d9d3c6"), 2.0, { roughness: 0.5 }));  // kitchen tiles
  box([14.2, 14.4, 0.2], [-17, 0, WALL_H + 0.1], M("#f2eee6", 0.95));
  // exterior shell (front wall has holes for the big window + front door)
  wall("y", -10, -7.1, 7.1, ext, [{ a0: BH.win.y0, a1: BH.win.y1, z0: BH.win.z0, z1: BH.win.z1 }, { a0: 4.5, a1: 6.3, z0: 0.0, z1: 3.5 }], 0, 5.2, 0.3);
  // inner skin of the front wall (wallpaper) with the same holes
  wall("y", -10.2, -7, 7, wallp, [{ a0: BH.win.y0, a1: BH.win.y1, z0: BH.win.z0, z1: BH.win.z1 }, { a0: 4.5, a1: 6.3, z0: 0.0, z1: 3.5 }], 0, WALL_H, 0.06);
  // side walls: kitchen side (y=-7) solid, other side (y=+7) has Benny's bedroom window
  wall("x", -7.1, -24.2, -10, ext, [], 0, 5.2, 0.3);
  wall("x", 7.1, -24.2, -10, ext, [{ a0: -22.2, a1: -19.6, z0: 1.6, z1: 3.6 }], 0, 5.2, 0.3);
  wall("y", -24.1, -7.1, 7.1, ext, [], 0, 5.2, 0.3);
  // interior walls
  wall("x", -6.9, -15, -10.2, wallp, [], 0, WALL_H, 0.06);
  wall("x", 6.9, -15, -10.2, wallp, [], 0, WALL_H, 0.06);
  wall("y", -15, -7, 7, wallp, [{ a0: BH.arch[0], a1: BH.arch[1], z0: 0, z1: 3.7 }]);                      // front zone | hallway
  wall("y", -15.25, -7, 7, hallWall, [{ a0: BH.arch[0], a1: BH.arch[1], z0: 0, z1: 3.7 }], 0, WALL_H, 0.04);
  wall("y", -17, -7, 7, hallWall, [{ a0: BH.bennyDoor - 0.9, a1: BH.bennyDoor + 0.9, z0: 0, z1: 3.5 }, { a0: BH.momDoor - 0.9, a1: BH.momDoor + 0.9, z0: 0, z1: 3.5 }]);
  wall("x", 0, -24, -17, bedWall); wall("x", 0.13, -24, -17, bedWall, [], 0, WALL_H, 0.04);          // between bedrooms
  wall("x", 6.88, -24, -17, bedWall, [{ a0: -22.2, a1: -19.6, z0: 1.6, z1: 3.6 }], 0, WALL_H, 0.06);
  wall("y", -23.9, 0.2, 7, bedWall, [], 0, WALL_H, 0.06); wall("y", -17.2, 0.2, 7, bedWall, [{ a0: BH.bennyDoor - 0.9, a1: BH.bennyDoor + 0.9, z0: 0, z1: 3.5 }], 0, WALL_H, 0.06);
  wall("y", -23.9, -7, -0.2, momWall, [], 0, WALL_H, 0.06); wall("y", -17.2, -7, -0.2, momWall, [{ a0: BH.momDoor - 0.9, a1: BH.momDoor + 0.9, z0: 0, z1: 3.5 }], 0, WALL_H, 0.06);
  wall("y", -15, -7.1, 7.1, hallWall, [], 0, 0, 0.1);
  // baseboards
  for (const [ax, c, a0, a1] of [["y", -15.32, -7, 7], ["y", -16.93, -7, 7], ["y", -10.28, -7, 7], ["y", -17.28, 0.2, 7], ["y", -23.82, 0.2, 7]])
    wall(ax, c, a0, a1, trim, [], 0, 0.3, 0.05);
  // roof
  const roofM = canvasMat(T.roofTiles("#5b4a7a"), 2.5, { roughness: 0.8 });
  const xa = -9.2, xb = -24.9, y0 = -7.9, y1 = 7.9, rz = 5.2, rt = 9.0;
  tri([xa, y0, rz], [xb, y0, rz], [xb, 0, rt], roofM); tri([xa, y0, rz], [xb, 0, rt], [xa, 0, rt], roofM);
  tri([xa, y1, rz], [xa, 0, rt], [xb, 0, rt], roofM); tri([xa, y1, rz], [xb, 0, rt], [xb, y1, rz], roofM);
  tri([-10, -7.1, rz], [-10, 0, rt], [-10, 7.1, rz], ext); tri([-24.1, -7.1, rz], [-24.1, 7.1, rz], [-24.1, 0, rt], ext);
  box([0.3, 15.8, 0.25], [-9.95, 0, rz], trim);
  // front facade details
  winFrame("y", -9.84, BH.win.y0, BH.win.y1, BH.win.z0, BH.win.z1, trim, 1, false);
  W.add(glass("y", -9.95, BH.win.y0, BH.win.y1, BH.win.z0, BH.win.z1, "#a8c8e8", 0));
  box([0.12, 1.8, 3.4], [-9.95, 5.4, 1.75], M("#c23a3a", 0.5)); box([0.25, 2.4, 0.2], [-9.85, 5.4, 3.6], trim);
  box([2.6, 3.6, 0.3], [-8.6, 5.4, 0.12], M("#cfc8bb", 0.9)); flowers(-9.7, -8.8, -3.0, R); bush(-9.0, 3.4, R);
  // bedroom window glass + frame (side wall y=7)
  winFrame("x", 7.24, -22.2, -19.6, 1.6, 3.6, trim, 1); W.add(glass("x", 7.1, -22.2, -19.6, 1.6, 3.6));

  // hallway end walls (were showing the outside siding = "garage door"): wallpaper, a small window at the far end, a picture at the arch end
  wall("x", -6.88, -17, -15, hallWall, [], 0, WALL_H, 0.06);
  quad(W, 1.2, 1.5, [-16.0, -6.84, 2.6], uprightRot(0, 1), canvasTex(frameArt(33)));
  box([0.9, 0.5, 1.2], [-16.0, -6.6, 0.6], M("#8b5a2b", 0.7)); cyl(0.14, 0.4, [-16.0, -6.6, 1.4], M("#e8b04b", 0.4), 10);
  wall("x", 6.88, -17, -15, hallWall, [], 0, WALL_H, 0.06);
  quad(W, 1.1, 1.4, [-16.0, 6.84, 2.6], uprightRot(0, -1), canvasTex(frameArt(21)));
  // living-room window from inside: deep trim, inner sill, curtains + rod
  for (const [a, b] of [[BH.win.y0 - 0.1, BH.win.y0 + 0.05], [BH.win.y1 - 0.05, BH.win.y1 + 0.1]]) box([0.32, b - a, BH.win.z1 - BH.win.z0], [-10.3, (a + b) / 2, (BH.win.z0 + BH.win.z1) / 2], trim);
  box([0.32, BH.win.y1 - BH.win.y0 + 0.2, 0.12], [-10.3, (BH.win.y0 + BH.win.y1) / 2, BH.win.z1 + 0.06], trim);
  box([0.55, BH.win.y1 - BH.win.y0 + 0.5, 0.1], [-10.45, (BH.win.y0 + BH.win.y1) / 2, BH.win.z0 - 0.05], trim);
  cyl(0.04, BH.win.y1 - BH.win.y0 + 2.2, [-10.5, (BH.win.y0 + BH.win.y1) / 2, 4.2], M("#3a3a3a", 0.4, 0.6), 8, [Math.PI / 2, 0, 0]);
  for (const y of [BH.win.y0 - 0.55, BH.win.y1 + 0.55]) quad(W, 1.0, 4.0, [-10.55, y, 2.2], uprightRot(1, 0), canvasTex(T.curtain("#7a3b5a")), { double: true });
  // ---------- living room + kitchen
  const couchM = M("#5d7fa8", 0.9), wood = M("#8b5a2b", 0.7), white = M("#f7f5f0", 0.5), steel = M("#c9ccd1", 0.3, 0.6);
  box([1.6, 4.4, 0.9], [BH.couch.x - 0.2, BH.couch.y, 0.45], couchM, 0.15); box([0.6, 4.4, 1.0], [BH.couch.x - 0.8, BH.couch.y, 1.3], couchM, 0.15);
  box([1.6, 0.5, 1.2], [BH.couch.x - 0.2, BH.couch.y - 2.4, 0.6], couchM, 0.15); box([1.6, 0.5, 1.2], [BH.couch.x - 0.2, BH.couch.y + 2.4, 0.6], couchM, 0.15);
  for (const yy of [1.6, 3.6]) box([0.9, 1.6, 0.35], [BH.couch.x - 0.15, yy, 1.05], M(yy < 2 ? "#f2c94c" : "#e8322f", 0.9), 0.15);   // cushions
  box([1.4, 2.6, 0.12], [-11.9, 2.6, 0.95], wood); for (const [dx, dy] of [[-0.6, -1.2], [0.6, -1.2], [-0.6, 1.2], [0.6, 1.2]]) box([0.12, 0.12, 0.9], [-11.9 + dx, 2.6 + dy, 0.45], wood);
  box([0.5, 3.4, 1.2], [-10.6, 6.0, 0.6], wood); box([0.15, 3.0, 1.7], [-10.6, 6.0, 2.1], M("#111", 0.3));   // TV
  quad(W, 2.8, 1.5, [-10.68, 6.0, 2.1], uprightRot(-1, 0), canvasTex(cnv(512, 280, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#1b3a6b"); gr.addColorStop(1, "#4a1d5c"); g.fillStyle = gr; g.fillRect(0, 0, w, h); })), { mat: { emissive: new THREE.Color("#2a3a8a"), emissiveIntensity: 0.4 } });
  box([4.0, 3.6, 0.04], [-12.6, 2.4, 0.03], canvasMat(rugTex("#c0504d", "#f2d39b"), 3.6, { roughness: 0.95 }));
  // kitchen along y=-7 wall
  box([4.4, 1.3, 1.6], [-12.6, -6.3, 0.8], white); box([4.5, 1.4, 0.12], [-12.6, -6.3, 1.66], M("#d9d4cc", 0.3));
  box([1.5, 1.2, 0.05], [BH.stove.x, -6.3, 1.73], M("#1c1c1c", 0.3)); for (const [dx, dy] of [[-0.35, -0.25], [0.35, -0.25], [-0.35, 0.25], [0.35, 0.25]]) cyl(0.22, 0.02, [BH.stove.x + dx, -6.3 + dy, 1.77], M("#333", 0.5), 16);
  box([4.4, 0.8, 1.2], [-12.6, -6.7, 3.6], M("#e6d2a8", 0.6)); box([1.6, 0.9, 0.5], [BH.stove.x, -6.5, 3.0], steel);   // cabinets + hood
  box([1.2, 1.2, 3.6], [-14.3, -6.2, 1.8], steel, 0.08);                                                  // fridge
  for (let i = 0; i < 5; i++) box([0.5, 0.04, 0.5], [-14.1 + (i % 3) * 0.2, -5.555, 2.4 + i * 0.25], M(["#ff5e7e", "#3fa9f5", "#ffd23f", "#7ac74f", "#ff8c3a"][i], 0.6));  // fridge magnets/drawings
  box([1.4, 1.4, 0.1], [-11.2, -3.8, 1.0], wood); cyl(0.08, 1.0, [-11.2, -3.8, 0.5], wood, 8);             // small table
  for (const dy of [-1.2, 1.2]) { box([0.8, 0.8, 0.1], [-11.2, -3.8 + dy, 0.75], wood); box([0.1, 0.8, 0.9], [-11.2, -3.8 + dy * 1.25, 1.2], wood); }
  ball(0.35, [-12.6, -4.5, 4.1], emissive("#ffe2b0", 2.6), [1, 1, 0.6], 12, 8);                                 // kitchen pendant
  quad(W, 1.0, 1.25, [-14.97, -1.0, 2.6], uprightRot(1, 0), canvasTex(frameArt(3)));
  quad(W, 1.0, 1.25, [-14.97, 1.4, 2.8], uprightRot(1, 0), canvasTex(frameArt(9)));
  // ---------- hallway: runner rug, frames, ceiling lamp
  box([1.4, 12.4, 0.04], [-16, 0, 0.03], canvasMat(stripes("#7a3b3b", "#a85a4a", 16), 3.0, { roughness: 0.95 }));
  for (const [y, sd] of [[-5.8, 11], [-1.5, 12], [0.8, 14], [5.2, 16]]) quad(W, 0.9, 1.1, [-15.33, y, 2.7], uprightRot(-1, 0), canvasTex(frameArt(sd)));
  for (const y of [-5.2, 0.4, 5.6]) ball(0.28, [-16, y, 4.45], emissive("#fff0d0", 2.0), [1, 1, 0.5], 10, 6);
  // door frames
  for (const y of [BH.bennyDoor, BH.momDoor]) { box([0.32, 0.14, 3.6], [-17, y - 0.95, 1.8], trim); box([0.32, 0.14, 3.6], [-17, y + 0.95, 1.8], trim); box([0.32, 2.0, 0.16], [-17, y, 3.55], trim); }
  box([0.32, 0.14, 3.8], [-15, BH.arch[0] - 0.05, 1.9], trim); box([0.32, 0.14, 3.8], [-15, BH.arch[1] + 0.05, 1.9], trim); box([0.32, 2.2, 0.16], [-15, 5.6, 3.75], trim);
  // ---------- Benny's room
  const bedFrame = M("#3b6ea8", 0.6), sheet = M("#f2f4f8", 0.8), blanket = canvasMat(stripes("#ff8c3a", "#ffb15e", 8), 1.2, { roughness: 0.9 });
  const b = BH.bed;
  box([b.x1 - b.x0, 2.3, 0.6], [(b.x0 + b.x1) / 2, b.y, 0.5], bedFrame, 0.08); box([b.x1 - b.x0 - 0.1, 2.2, 0.35], [(b.x0 + b.x1) / 2, b.y, 0.97], sheet, 0.12);
  box([0.2, 2.4, 2.2], [b.x0 - 0.05, b.y, 1.1], bedFrame, 0.08); box([0.2, 2.4, 1.2], [b.x1 + 0.05, b.y, 0.6], bedFrame, 0.08);
  box([1.4, 2.4, 0.06], [-17.9, 4.6, 0.03], canvasMat(rugTex("#3f7ec4", "#ffd23f"), 2.4, { roughness: 0.95 }));
  box([0.9, 0.9, 1.1], [BH.night.x, BH.night.y, 0.55], wood); box([0.95, 0.95, 0.08], [BH.night.x, BH.night.y, 1.13], M("#a06a35", 0.6));
  cyl(0.18, 0.06, [BH.night.x + 0.15, BH.night.y + 0.25, 1.2], M("#e8322f", 0.5), 12); cyl(0.04, 0.6, [BH.night.x + 0.15, BH.night.y + 0.25, 1.5], M("#e8322f", 0.5), 6);
  cyl(0.28, 0.35, [BH.night.x + 0.15, BH.night.y + 0.25, 1.9], M("#fff3d6", 0.6, 0, { emissive: new THREE.Color("#ffcf8a"), emissiveIntensity: 0.25 }), 14, [0, 0, 0], 0.16);
  // desk + chair + toys
  box([2.4, 1.1, 0.1], [-20.4, 1.0, 1.4], wood); box([0.1, 1.0, 1.4], [-21.5, 1.0, 0.7], wood); box([0.1, 1.0, 1.4], [-19.3, 1.0, 0.7], wood);
  box([0.9, 0.7, 0.7], [-20.7, 1.0, 1.8], M("#222", 0.4)); quad(W, 0.8, 0.55, [-20.7, 1.37, 1.82], [Math.PI / 2, 0, 0], canvasTex(cnv(256, 180, (g) => { g.fillStyle = "#1a2a4a"; g.fillRect(0, 0, 256, 180); g.fillStyle = "#4fe36a"; g.fillRect(20, 120, 60, 40); g.fillRect(100, 90, 60, 70); g.fillRect(180, 60, 60, 100); })));
  box([0.9, 0.9, 0.1], [-20.4, 2.1, 0.9], M("#e8322f", 0.6)); box([0.9, 0.1, 1.0], [-20.4, 2.55, 1.4], M("#e8322f", 0.6));
  ball(0.35, [-18.2, 6.3, 0.35], M("#ff5e7e", 0.5), [1, 1, 1], 14, 10); box([0.6, 0.6, 0.6], [-18.0, 1.0, 0.3], M("#ffd23f", 0.7), 0.06); box([0.5, 0.5, 0.5], [-18.1, 1.1, 0.85], M("#3fa9f5", 0.7), 0.06);
  quad(W, 1.2, 1.6, [-23.82, 2.0, 2.9], uprightRot(1, 0), canvasTex(posterTex("RACE\nDAY", "#ff8c3a", "#ffffff")));
  quad(W, 1.2, 1.6, [-19.0, 0.32, 2.9], uprightRot(0, 1), canvasTex(posterTex("BLOX\nZONE", "#3f7ec4", "#ffd23f")));
  box([2.0, 0.4, 0.12], [-20.9, 6.8, 2.6], wood); for (let i = 0; i < 6; i++) box([0.2, 0.3, 0.5], [-21.7 + i * 0.3, 6.75, 2.92], M(["#e8322f", "#3fa9f5", "#ffd23f", "#7ac74f", "#c86bff", "#ff8c3a"][i], 0.7));
  for (const dy of [-0.55, 0.55]) quad(W, 1.2, 2.2, [-20.9 + dy * 1.6, 6.86, 2.6], uprightRot(0, -1), canvasTex(T.curtain("#ffb15e")), { double: true });
  // ---------- Mom's room (seen through her door)
  box([3.6, 2.6, 1.0], [-21.8, -4.2, 0.5], M("#c98aa0", 0.8), 0.1); box([0.2, 2.6, 2.0], [-23.7, -4.2, 1.0], M("#7a4a5a", 0.7));
  box([1.0, 2.0, 2.0], [-18.3, -6.2, 1.0], wood); box([0.1, 1.2, 1.2], [-18.3, -6.2, 2.7], M("#c8d8e8", 0.1, 0.5));

  // ---------- extra detail (user: "nothing in details")
  const C = (h) => M(h, 0.6);
  // Benny's room: trophy shelf, sneakers, backpack, beanbag, books, water glass, string lights, laundry
  box([0.35, 2.4, 0.1], [-23.7, 1.4, 3.3], wood);
  cyl(0.16, 0.08, [-23.65, 0.9, 3.39], M("#d6b45a", 0.25, 0.8), 12); cyl(0.07, 0.35, [-23.65, 0.9, 3.6], M("#d6b45a", 0.25, 0.8), 8); ball(0.18, [-23.65, 0.9, 3.85], M("#d6b45a", 0.25, 0.8), [1, 1, 0.8], 10, 8);
  box([0.2, 0.3, 0.4], [-23.65, 1.5, 3.55], C("#e8322f")); box([0.2, 0.25, 0.32], [-23.65, 1.85, 3.5], C("#3fa9f5")); ball(0.16, [-23.65, 2.25, 3.5], C("#7ac74f"), [1, 1, 1], 10, 8);
  for (const [x, y] of [[-18.4, 5.9], [-18.8, 6.2]]) { box([0.42, 0.75, 0.3], [x, y, 0.15], C("#e8322f"), 0.06); box([0.44, 0.77, 0.08], [x, y, 0.04], C("#f4f1ea")); }
  box([0.8, 0.5, 1.0], [-19.0, 0.65, 0.5], C("#3b6ea8"), 0.15); box([0.6, 0.12, 0.5], [-19.0, 0.42, 0.55], C("#2b558a"), 0.05);
  ball(0.95, [-18.2, 1.3, 0.45], C("#7ac74f"), [1, 1, 0.5], 14, 10);
  for (let i = 0; i < 4; i++) box([0.5, 0.35, 0.09], [BH.night.x - 0.1, BH.night.y - 0.1, 1.2 + i * 0.09], C(["#e8322f", "#ffd23f", "#3fa9f5", "#7ac74f"][i]));
  cyl(0.09, 0.3, [BH.night.x - 0.22, BH.night.y + 0.36, 1.32], new THREE.MeshPhysicalMaterial({ color: "#cfe8ff", roughness: 0.05, transparent: true, opacity: 0.55 }), 12);
  box([0.9, 0.7, 0.25], [-18.3, 0.9, 0.12], C("#5d7fa8"), 0.1); box([0.7, 0.5, 0.18], [-18.2, 0.8, 0.33], C("#f2c94c"), 0.08);
  // hallway: side table + vase + flowers, coat hooks + coats, plant, shoe rack, light switches
  box([0.7, 1.6, 0.08], [-15.6, -2.6, 1.3], wood); box([0.08, 0.08, 1.3], [-15.6, -3.3, 0.65], wood); box([0.08, 0.08, 1.3], [-15.6, -1.9, 0.65], wood);
  cyl(0.18, 0.5, [-15.6, -2.6, 1.6], M("#3fa9f5", 0.3), 12, [0, 0, 0], 0.12);
  for (let i = 0; i < 5; i++) { cyl(0.025, 0.6, [-15.6 + 0.05 * Math.sin(i), -2.6 + 0.08 * Math.cos(i * 2), 2.05], C("#3b7a2e"), 5); ball(0.1, [-15.6 + 0.12 * Math.sin(i * 1.3), -2.6 + 0.14 * Math.cos(i * 1.7), 2.38], C(["#ff5e7e", "#ffd23f", "#ffffff"][i % 3]), [1, 1, 1], 8, 6); }
  for (const y of [-6.4, -6.0, -5.6]) box([0.2, 0.06, 0.06], [-15.45, y, 3.0], C("#2b2b2b"));
  box([0.25, 0.6, 1.2], [-15.5, -6.0, 2.3], C("#c23a3a"), 0.1); box([0.25, 0.55, 1.0], [-15.5, -5.6, 2.35], C("#3b6ea8"), 0.1);
  cyl(0.3, 0.6, [-16.6, 6.6, 0.3], C("#a0522d"), 12, [0, 0, 0], 0.22); for (let i = 0; i < 6; i++) ball(0.35, [-16.6 + 0.2 * Math.sin(i), 6.6 + 0.2 * Math.cos(i), 0.9 + i * 0.12], C("#3d8a3c"), [0.6, 0.6, 1.2], 8, 6);
  box([0.6, 1.4, 0.5], [-16.5, -6.6, 0.25], wood); for (let i = 0; i < 3; i++) box([0.4, 0.3, 0.18], [-16.5, -7.0 + i * 0.4, 0.6], C(["#e8322f", "#f4f1ea", "#222222"][i]));
  for (const [x, y] of [[-15.32, 4.3], [-16.93, 2.0], [-16.93, -5.0]]) box([0.03, 0.18, 0.3], [x, y, 2.1], C("#f4f1ea"));
  // kitchen: sink + tap, toaster, kettle, fruit bowl, utensil jar, paper towels, calendar, breakfast table with pancakes
  box([1.0, 0.8, 0.05], [-11.0, -6.3, 1.69], M("#b8bcc2", 0.2, 0.7)); cyl(0.04, 0.5, [-11.0, -6.75, 1.95], M("#c9ccd1", 0.2, 0.8), 8); box([0.06, 0.35, 0.06], [-11.0, -6.58, 2.2], M("#c9ccd1", 0.2, 0.8));
  box([0.45, 0.3, 0.32], [-13.8, -6.45, 1.88], C("#c23a3a"), 0.06); cyl(0.17, 0.35, [-11.7, -6.5, 1.9], M("#e8e3d8", 0.3, 0.3), 14, [0, 0, 0], 0.12);
  cyl(0.3, 0.14, [-14.0, -5.95, 1.8], C("#f4f1ea"), 16, [0, 0, 0], 0.22); for (const [dx, dy, c] of [[-0.1, 0, "#e8322f"], [0.1, 0.05, "#ffd23f"], [0, -0.1, "#ff8c3a"]]) ball(0.11, [-14.0 + dx, -5.95 + dy, 1.95], C(c), [1, 1, 1], 8, 6);
  cyl(0.1, 0.3, [-13.2, -6.55, 1.88], C("#3b6ea8"), 10); for (let i = 0; i < 3; i++) cyl(0.015, 0.35, [-13.2 + i * 0.03, -6.55, 2.1], M("#c9ccd1", 0.3, 0.7), 4);
  cyl(0.12, 0.45, [-10.6, -6.6, 1.95], C("#f4f1ea"), 10, [Math.PI / 2, 0, 0]);
  quad(W, 0.7, 0.9, [-14.3, -5.57, 2.95], uprightRot(0, 1), canvasTex(cnv(256, 320, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.fillStyle = "#e8322f"; g.fillRect(0, 0, w, 60); g.fillStyle = "#fff"; g.font = "bold 40px Arial"; g.textAlign = "center"; g.fillText("JUNE", w / 2, 45); g.strokeStyle = "#999"; for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) g.strokeRect(10 + i * 34, 80 + j * 46, 34, 46); g.fillStyle = "#e8322f"; g.font = "bold 28px Arial"; g.fillText("6", 10 + 5 * 34 + 17, 80 + 3 * 46 + 30); })));
  for (const dy of [-0.35, 0.35]) { cyl(0.32, 0.03, [-11.2, -3.8 + dy, 1.07], C("#f4f1ea"), 18); for (let i = 0; i < 3; i++) cyl(0.22, 0.05, [-11.2, -3.8 + dy, 1.11 + i * 0.05], C("#e8b35a"), 16); }
  cyl(0.08, 0.2, [-10.8, -3.6, 1.15], C("#ffffff"), 10);
  // living room: bookshelf, floor lamp, plant
  box([0.45, 1.8, 3.0], [-14.7, -1.6, 1.5], wood); for (let r = 0; r < 4; r++) { box([0.45, 1.8, 0.06], [-14.7, -1.6, 0.4 + r * 0.75], wood); for (let i = 0; i < 6; i++) box([0.35, 0.12, 0.5], [-14.65, -2.3 + i * 0.25, 0.7 + r * 0.75], C(["#e8322f", "#3fa9f5", "#ffd23f", "#7ac74f", "#c86bff", "#ff8c3a"][(i + r) % 6])); }
  cyl(0.05, 3.0, [-14.5, 5.6, 1.5], M("#2b2b2b", 0.4, 0.5), 8); cyl(0.4, 0.5, [-14.5, 5.6, 3.1], M("#fff3d6", 0.6, 0, { emissive: new THREE.Color("#ffcf8a"), emissiveIntensity: 0.5 }), 14, [0, 0, 0], 0.25);
  cyl(0.35, 0.7, [-10.7, -0.9, 0.35], C("#c27a2a"), 12, [0, 0, 0], 0.28); for (let i = 0; i < 7; i++) ball(0.4, [-10.7 + 0.25 * Math.sin(i * 1.3), -0.9 + 0.25 * Math.cos(i * 1.3), 1.1 + i * 0.15], C("#3d8a3c"), [0.6, 0.6, 1.3], 8, 6);
  return { clockPos: [BH.night.x + 0.1, BH.night.y - 0.25, 1.36], wallClockPos: [-14.88, 2.6, 3.7] };
}

// ---------------------------------------------------------------- whole street
export function buildSuburb(W) {
  const R = rng(66);
  const out = { kitchens: [], lawns: [], doors: [], lights: [] };
  // ground
  box([200, 200, 0.2], [0, 0, -0.12], canvasMat(T.grass(), 6, { roughness: 1 }));
  box([7.2, 140, 0.1], [0, 0, 0.0], canvasMat(T.asphalt(), 6, { roughness: 0.95 }));
  for (const s of [-1, 1]) {
    box([0.35, 140, 0.3], [s * 3.75, 0, 0.12], M("#cfcac0", 0.9)); box([2.2, 140, 0.22], [s * 5.05, 0, 0.1], M("#d6d1c7", 0.92));
    for (let y = -68; y < 68; y += 2.2) box([2.2, 0.05, 0.23], [s * 5.05, y, 0.11], M("#b5b0a6", 0.9));
  }
  for (let y = -66; y < 66; y += 6) box([0.18, 2.8, 0.11], [0, y, 0.05], M("#f2d64b", 0.6));   // centre dashes
  // houses (Benny's house = west, y=0)
  const pal = [
    { wall: "#f3d9a6", roof: "#8a3b2a", door: "#3b6ea8", shutter: "#3b6ea8", cab: "#7ac74f", curtain: "#e8b04b" },
    { wall: "#cfe5c4", roof: "#5a4632", door: "#c23a3a", shutter: "#2f5d3a", cab: "#e8d6b3", curtain: "#c86b6b" },
    { wall: "#f2c6c2", roof: "#404a5c", door: "#2d6a6a", shutter: "#7a3b3b", cab: "#8fb8de", curtain: "#7ab0d8" },
    { wall: "#e7e2d8", roof: "#3d5a80", door: "#ffcf2f", shutter: "#3d5a80", cab: "#ffcf9a", curtain: "#e86b8a" },
    { wall: "#d8cdee", roof: "#6b3b5a", door: "#e8322f", shutter: "#5a4a8a", cab: "#f2f0e8", curtain: "#9fd88a" },
    { wall: "#fbe7b0", roof: "#8a5a2a", door: "#3fa9f5", shutter: "#c27a2a", cab: "#d6eaf8", curtain: "#f2a65a" },
  ];
  let i = 0;
  for (const s of [1, -1]) for (const yc of [-48, -32, -16, 0, 16, 32, 48]) {
    if (s < 0 && yc === 0) continue;
    const h = house(W, s, yc, pal[i++ % pal.length], R, s > 0 && [-16, 0, 16].includes(yc));
    if (h.kitchen) out.kitchens.push(h.kitchen); out.lawns.push({ ...h.lawn, side: s, yc }); out.doors.push(h.door);
  }
  Object.assign(out, bennyHouse(W, R));
  // street furniture
  for (const s of [-1, 1]) for (let y = -60; y <= 60; y += 16) lampPost(s * 4.3, y + 8);
  for (const [x, y, c, r] of [[2.2, -44, "#c23a3a", 0], [-2.2, 22, "#3b6ea8", Math.PI], [6.8, 34, "#e8e3d8", 0], [-6.9, -30, "#2d6a4a", Math.PI], [6.9, -12.5, "#f2c94c", Math.PI / 2]]) W.add(car(x, y, c, r));
  for (const s of [-1, 1]) for (let y = -56; y <= 56; y += 16) cyl(0.25, 0.8, [s * 4.4, y + 3, 0.4], M("#e8322f", 0.5), 10);   // hydrants
  // town bank sign at the end of the street (shows 6:66)
  const bank = new THREE.Group(); bank.position.set(5.5, 58, 0); W.add(bank);
  box([0.6, 0.6, 9], [5.5 - 2.4, 58, 4.5], M("#2b2f36", 0.5, 0.4)); box([0.6, 0.6, 9], [5.5 + 2.4, 58, 4.5], M("#2b2f36", 0.5, 0.4));
  out.bankCanvas = bankSign("6:66");
  out.bankTex = canvasTex(out.bankCanvas);
  quad(W, 6.0, 3.75, [5.5, 57.68, 9.2], uprightRot(0, -1), out.bankTex, { mat: { emissive: new THREE.Color("#ffffff"), emissiveMap: out.bankTex, emissiveIntensity: 0.9 } });
  box([6.4, 0.5, 4.1], [5.5, 58.0, 9.2], M("#1d2a4a", 0.6));
  // far town: hills + rooftops + trees
  for (let k = 0; k < 40; k++) { const s = k % 2 ? 1 : -1; tree(s * R(26, 40), R(-70, 70), R(0.9, 1.4), R); }
  for (let k = 0; k < 14; k++) ball(R(30, 50), [R(-120, 120), R(90, 140) * (k % 2 ? 1 : -1), -18], M(k % 3 ? "#3f6a4a" : "#4a7a52", 1), [1.6, 1, 0.6], 16, 10);
  for (const s of [-1, 1]) for (let y = -60; y <= 60; y += 12) {          // back fences
    box([0.12, 11.5, 1.6], [s * 24, y, 0.8], M("#a8794e", 0.9));
  }

  // street detail: bins, bikes, hoops, gnomes, telephone poles + wires, street sign, house number
  const C = (h) => M(h, 0.6);
  for (const s of [-1, 1]) for (const yc of [-48, -32, -16, 0, 16, 32, 48]) {
    if (s < 0 && yc === 0) continue;
    const by = yc + s * 5.2, k = Math.round(yc / 16) + 3;
    box([0.8, 0.8, 1.2], [s * 5.9, by, 0.6], C(["#2d6a4a", "#3b6ea8", "#2b2b2b"][k % 3]), 0.06); box([0.86, 0.86, 0.1], [s * 5.9, by, 1.24], C("#1d1d1d"));
    if ((k + (s > 0 ? 1 : 0)) % 2 === 0) {            // basketball hoop on the driveway
      cyl(0.08, 4.0, [s * 9.3, yc + s * 6.0, 2.0], C("#9aa0a8"), 8); box([0.1, 1.4, 1.0], [s * 9.2, yc + s * 6.0, 4.1], C("#f4f1ea")); cyl(0.32, 0.05, [s * 8.85, yc + s * 6.0, 3.75], C("#e8322f"), 16);
    } else {                                          // bike lying on the lawn + gnome
      const bx = s * 7.0, b2 = yc - s * 1.5;
      for (const d of [-0.55, 0.55]) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 8, 20), M("#222222", 0.6)); m.position.set(bx, b2 + d, 0.06); W.add(m); }
      box([0.06, 1.1, 0.06], [bx, b2, 0.08], C("#e8322f")); box([0.06, 0.06, 0.5], [bx, b2 + 0.3, 0.1], C("#e8322f"));
      cyl(0.15, 0.4, [s * 8.6, yc - s * 3.0, 0.2], C("#3b6ea8"), 10); ball(0.13, [s * 8.6, yc - s * 3.0, 0.5], C("#f4d9b8"), [1, 1, 1], 8, 6); cyl(0.14, 0.35, [s * 8.6, yc - s * 3.0, 0.75], C("#e8322f"), 10, [0, 0, 0], 0.0);
    }
  }
  for (const s of [-1, 1]) for (let y = -40; y <= 40; y += 16) { cyl(0.16, 9.5, [s * 6.4, y, 4.75], C("#7a5a3a"), 8); box([0.15, 2.4, 0.12], [s * 6.4, y, 8.9], C("#7a5a3a")); }
  for (const s of [-1, 1]) for (const dy of [-1.0, 1.0]) for (let y = -40; y < 40; y += 16) {
    const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 6.4, y + dy, 9.0), new THREE.Vector3(s * 6.4, y + 8 + dy, 8.3), new THREE.Vector3(s * 6.4, y + 16 + dy, 9.0)), 12, 0.025, 4);
    W.add(new THREE.Mesh(g, M("#141414", 0.8)));
  }
  cyl(0.08, 4.2, [-5.6, -7.6, 2.1], C("#9aa0a8"), 8);
  quad(W, 2.4, 0.5, [-5.6, -7.6, 4.05], uprightRot(1, 0), canvasTex(cnv(512, 110, (g, w, h) => { g.fillStyle = "#1e7a3a"; g.fillRect(0, 0, w, h); g.strokeStyle = "#fff"; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = "#fff"; g.font = "bold 70px Arial"; g.textAlign = "center"; g.fillText("MAPLE ST", w / 2, 80); })), { double: true });
  quad(W, 0.9, 0.4, [-9.82, 3.5, 3.9], uprightRot(1, 0), canvasTex(cnv(256, 110, (g, w, h) => { g.fillStyle = "#1b1b1b"; g.fillRect(0, 0, w, h); g.fillStyle = "#d6b45a"; g.font = "bold 86px Georgia"; g.textAlign = "center"; g.fillText("666", w / 2, 88); })));
  flush(W);
  return out;
}

// ---------------------------------------------------------------- the clock on Benny's nightstand (own mesh, canvas redrawn per frame)
export function buildClock(W, pos) {
  const c = clockCanvas(); drawClock(c, "6:66");
  const t = canvasTex(c);
  const g = new THREE.Group(); g.position.set(...pos); W.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.36, 0.4), new THREE.MeshStandardMaterial({ color: "#1b1b1f", roughness: 0.4 }));
  body.position.set(0, 0, 0.2); body.castShadow = true; g.add(body);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.27), new THREE.MeshStandardMaterial({ map: t, emissive: new THREE.Color("#ffffff"), emissiveMap: t, emissiveIntensity: 1.6, roughness: 0.3 }));
  face.rotation.set(Math.PI / 2, 0, 0, "ZYX"); face.position.set(0, -0.185, 0.21); g.add(face);   // faces -y (toward the room)
  const glow = new THREE.PointLight("#ff2a1a", 0.0, 3.5, 2); glow.position.set(0, -0.5, 0.3); g.add(glow);
  let last = "";
  return { group: g, set(text) { if (text !== last) { drawClock(c, text); t.needsUpdate = true; last = text; } }, glow };
}
