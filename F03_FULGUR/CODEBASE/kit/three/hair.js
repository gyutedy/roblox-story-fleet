// Roblox-style hair: a big soft VOLUME sitting on the head (not a thin shell hugging it like a Lego hair piece).
// Clumps merge at the crown and split into chunky pointed locks at the hem; painted strand lines; matte.
// Built in Blender world coords (Z up, front = -Y) around the head mesh, by ray-casting the real head surface.
import * as THREE from "three";

const STYLES = {
  // swept fringe (to his left), sides to mid-ear, short back
  benny: { locks: 11, front: 0.66, side: 0.12, back: -0.30, sweep: 0.18, puff: 0.30, top: 0.22, jag: 0.24, groove: 0.55, lip: 0.07, tufts: [[0.35, 0.05], [0.25, -0.6], [0.2, 0.7]] },
  // messy longer fringe, longer back
  max: { locks: 13, front: 0.78, side: 0.02, back: -0.42, sweep: -0.14, puff: 0.32, top: 0.20, jag: 0.28, groove: 0.6, lip: 0.08, tufts: [[0.3, -0.2], [0.3, 0.6], [0.25, 2.4], [0.2, 3.6]] },
  // moms: long curtain hair, side part, falls just past the jaw (stops before the shoulders)
  mom: { locks: 14, front: 0.62, side: -1.05, back: -1.25, sweep: 0.30, puff: 0.26, top: 0.20, jag: 0.10, groove: 0.40, lip: 0.04, tufts: [[0.3, 0.4]] },
};

const tri = (x) => 1 - Math.abs(((x % 1) + 1) % 1 * 2 - 1);  // 0..1..0 triangle wave

const SHAPES = new Map();
export function buildHair(headGeo, headMw, cols, style = "benny") {
  // shape (ray-cast, slow) is built once per head+style; colours are cheap per hair colour
  const key = headGeo.uuid + style;
  if (!SHAPES.has(key)) SHAPES.set(key, hairShape(headGeo, headMw, style));
  const base = SHAPES.get(key); const g = base.clone();
  const sh = base.attributes.shade.array, col = new Float32Array(sh.length * 3);
  const c0 = new THREE.Color(...cols[0]), c1 = new THREE.Color(...cols[1]), c = new THREE.Color();
  for (let i = 0; i < sh.length; i++) { const v = sh[i]; c.copy(c0).lerp(c1, Math.min(v, 1)); if (v > 1) c.multiplyScalar(v); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
function hairShape(headGeo, headMw, style) {
  const S = STYLES[style] || STYLES.benny;
  const head = new THREE.Mesh(headGeo.clone().applyMatrix4(headMw), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  head.geometry.computeBoundingBox();
  const bb = head.geometry.boundingBox, C = bb.getCenter(new THREE.Vector3()), HS = bb.getSize(new THREE.Vector3());
  const hz = HS.z / 2, R = Math.max(HS.x, HS.y) / 2;
  const rc = new THREE.Raycaster();
  const surf = (dir) => {  // distance from centre to head surface along dir
    rc.set(C.clone().addScaledVector(dir, 3), dir.clone().negate());
    const h = rc.intersectObject(head, false)[0];
    return h ? 3 - h.distance : R;
  };
  const NA = 160, NT = 60;   // azimuth x crown->hem
  const pos = [], col = [], idx = [];
  const dir = new THREE.Vector3();
  for (let i = 0; i <= NA; i++) {
    const u = i / NA, phi = u * Math.PI * 2;            // phi 0 = front (-Y), increasing towards +X (character's left)
    const fy = -Math.cos(phi), fx = Math.sin(phi);
    // hem height (relative to head centre, in head half-heights): front high, sides mid, back low; fringe sweep
    const frontness = Math.max(0, -fy), backness = Math.max(0, fy);
    let hem = S.side + (S.front - S.side) * frontness ** 1.5 + (S.back - S.side) * backness ** 1.2;
    hem -= S.sweep * fx * frontness;                       // swept fringe: lower on one side
    const lockPh = u * S.locks + 0.5 * Math.sin(phi * 3), lk = tri(lockPh);
    hem -= S.jag * (1 - lk) * (0.6 + 0.4 * frontness);     // pointed lock tips (tips where lk==0)
    const hemZ = hem * hz;
    for (let k = 0; k <= NT; k++) {
      const t = k / NT;
      // polar angle from straight up down to the hem
      const zTarget = THREE.MathUtils.lerp(hz * 1.0, hemZ, t);
      const el = k === 0 ? Math.PI / 2 : Math.asin(THREE.MathUtils.clamp(zTarget / (hz * 1.02), -0.80, 0.9999));   // k=0 closes the crown
      const below = zTarget < -0.80 * hz * 1.02;   // long hair: hangs straight down past the head
      dir.set(fx * Math.cos(el), fy * Math.cos(el), Math.sin(el)).normalize();
      const r0 = surf(dir);
      // volume: puffy at crown, thins to a tucked tip at the hem; clumps split near the hem
      const groove = S.groove * Math.pow(t, 1.3) * (1 - Math.pow(lk, 0.6));
      const crown = S.top * Math.pow(Math.max(0, dir.z), 2);
      let tufts = 0; for (const [tz, ta] of S.tufts) { const d = Math.hypot(Math.atan2(Math.sin(phi - ta), Math.cos(phi - ta)) * 0.8, (t - (1 - tz)) * 3); tufts += 0.14 * Math.exp(-d * d * 5); }
      const thick = (S.puff * (1 - 0.75 * Math.pow(t, 2.0)) + crown + tufts) * (1 - groove) + S.lip * (1 - lk) * Math.pow(t, 3);  // tips flare out a little
      const tip = 0;
      const r = r0 + R * thick - tip;
      if (below) pos.push(C.x + dir.x * r, C.y + dir.y * r, C.z + zTarget);
      else pos.push(C.x + dir.x * r, C.y + dir.y * r, C.z + dir.z * r);
      // painted look: light on clump ridges, darker in grooves and underneath, soft crown highlight band
      const ridge = Math.pow(lk, 0.8);
      const band = Math.exp(-Math.pow((t - 0.32) / 0.12, 2)) * 0.25;
      const strand = 0.08 * Math.sin(u * S.locks * 2 * Math.PI * 3 + t * 4);
      let v = 0.35 + 0.45 * ridge * (1 - 0.3 * t) + band + strand - 0.25 * Math.pow(t, 3) * (1 - ridge);
      v = THREE.MathUtils.clamp(v, 0, 1.15);
      col.push(v);
    }
  }
  const W = NT + 1;
  for (let i = 0; i < NA; i++) for (let k = 0; k < NT; k++) {
    const a = i * W + k, b = (i + 1) * W + k;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("shade", new THREE.Float32BufferAttribute(col, 1));
  g.setIndex(idx); g.computeVertexNormals();
  head.geometry.dispose();
  return g;  // in Blender world coords (identity mw), per-vertex "shade"
}
