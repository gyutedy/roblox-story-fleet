// Caméra du kit : cadrage keyframé + choix d'un point de vue qui ne rentre dans rien.
// Tout est en coordonnées "blender" (x droite, y avant, z haut) ; kit.js convertit avec b2t().
import * as THREE from 'three';

const DEG = Math.PI / 180;

// ------------------------------------------------------------------ clés de caméra
// keys: [[u, [x,y,z], [x,y,z], lens], ...] avec u ∈ [0,1] sur la durée du plan.
// Repris de kit/examples/mom.js (même convention que le short de référence).
export function camAt(keys, u) {
  if (!keys || !keys.length) return null;
  const t = Math.max(0, Math.min(1, u));
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (t >= keys[i][0] && t <= keys[i + 1][0]) { a = keys[i]; b = keys[i + 1]; break; }
  }
  const span = Math.max(1e-6, b[0] - a[0]);
  const k = b === a ? 0 : (t - a[0]) / span;
  const e = k * k * (3 - 2 * k); // smoothstep
  const mix = (p, q) => [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e, p[2] + (q[2] - p[2]) * e];
  const lens = (a[3] || 35) + ((b[3] || a[3] || 35) - (a[3] || 35)) * e;
  return { loc: mix(a[1], b[1]), look: mix(a[2], b[2]), lens };
}

// ------------------------------------------------------------------ candidats de cadrage
// Une couronne de points de vue autour de la cible, du plus "propre" au plus large.
export function ringCandidates({ target, radius, count = 8, heights = [1.35, 1.15, 1.6], center }) {
  const out = [];
  const cx = center ? center[0] : 0;
  const cy = center ? center[1] : 0;
  for (let h = 0; h < heights.length; h += 1) {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + h * 0.37;
      const r = radius * (1 + 0.28 * h);
      out.push({
        loc: [cx + Math.sin(a) * r, cy - Math.cos(a) * r, target[2] + heights[h] * 0.9],
        look: [target[0], target[1], target[2]],
        azimuth: a,
      });
    }
  }
  return out;
}

// Le segment caméra -> tête traverse-t-il un mesh du décor ?
export function blocked(raycaster, meshes, fromThree, toThree) {
  if (!meshes.length) return false;
  const dir = toThree.clone().sub(fromThree);
  const dist = dir.length();
  if (dist < 1e-4) return false;
  dir.normalize();
  raycaster.set(fromThree, dir);
  raycaster.far = Math.max(0.01, dist - 0.25);
  const hits = raycaster.intersectObjects(meshes, false);
  return hits.length > 0;
}

// La tête est-elle bien dans le cadre (marge de 8 % sur les bords) ?
export function wellFramed(camera, headThree, margin = 0.08) {
  const p = headThree.clone().project(camera);
  const inside = Math.abs(p.x) < 1 - margin && Math.abs(p.y) < 1 - margin && p.z > -1 && p.z < 1;
  return inside;
}

// Choisit le premier point de vue ni bloqué ni hors cadre ; à défaut, le moins mauvais.
export function pickView({ raycaster, meshes, camera, headThree, target, radius, count, heights, nearest, center }) {
  let candidates = ringCandidates({ target, radius, count, heights, center });
  // nearest : on essaie d'abord les postes les PLUS PROCHES de l'acteur (un poste lointain
  // rend l'acteur minuscule) et on refuse au-delà de 1,25 x le rayon nominal.
  const d2 = (c) => Math.hypot(c.loc[0] - target[0], c.loc[1] - target[1]);
  if (nearest) {
    const ecart = (c) => Math.abs(d2(c) - radius);
    candidates = candidates
      .filter((c) => d2(c) <= radius * 1.25 + 1e-6 && d2(c) >= radius * 0.85)
      .sort((a, b) => ecart(a) - ecart(b));
    if (!candidates.length) candidates = ringCandidates({ target, radius, count, heights, center });
  }
  const savedPos = camera.position.clone();
  const savedQuat = camera.quaternion.clone();
  let fallback = null;
  for (const cand of candidates) {
    const from = new THREE.Vector3(cand.loc[0], cand.loc[2], -cand.loc[1]);
    camera.position.copy(from);
    camera.lookAt(new THREE.Vector3(headThree.x, headThree.y, headThree.z));
    camera.updateMatrixWorld(true);
    const visible = wellFramed(camera, headThree);
    const hit = blocked(raycaster, meshes, from, headThree);
    if (!hit && visible) {
      camera.position.copy(savedPos);
      camera.quaternion.copy(savedQuat);
      return { cand, blocked: false, framed: true, fallback: false };
    }
    if (!fallback || (hit === false && fallback.blocked)) {
      fallback = { cand, blocked: hit, framed: visible, fallback: true };
    }
  }
  camera.position.copy(savedPos);
  camera.quaternion.copy(savedQuat);
  return fallback || { cand: candidates[0], blocked: true, framed: false, fallback: true };
}

// Applique un point de vue à la caméra (loc/look en coordonnées blender).
export function applyView(camera, view, lens) {
  camera.position.set(view.loc[0], view.loc[2], -view.loc[1]);
  camera.lookAt(view.look[0], view.look[2], -view.look[1]);
  camera.fov = 2 * Math.atan(12 / Math.max(8, lens)) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

export { DEG };
