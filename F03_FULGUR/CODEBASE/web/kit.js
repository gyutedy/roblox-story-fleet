import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { loadTemplates, makeChar, crowdOutfits, momOutfit } from '/kit/three/chars.js';
import { shadingLook } from '/kit/three/look.js';
import { buildSuburb } from '/kit/examples/suburb.js';
import { camAt, pickView, applyView } from './camera.js';

const WID = 1080;
const HEI = 1920;
const SWINGS_PER_SEC = 1.6;
const DECOR_URL = '/assets/brookhaven_rp.glb';
const SETS_URL = '/sets.json';
const DECOR_WIDTH = 400;          // largeur de la ville : bâtiments ≈ 29 unités, personnage 2,65 (ratio Roblox)
const glCanvas = document.getElementById('v');
const outCanvas = document.getElementById('o');
const out = outCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(WID, HEI, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#bcdcff');
scene.fog = new THREE.Fog('#bcdcff', 40, 180);
const world = new THREE.Group();
world.rotation.x = -Math.PI / 2;
scene.add(world);
const b2t = (v) => new THREE.Vector3(v[0], v[2], -v[1]);

const sun = new THREE.DirectionalLight('#ffffff', 2.4);
sun.position.set(30, 60, 24);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -60;
sun.shadow.camera.right = 60;
sun.shadow.camera.top = 60;
sun.shadow.camera.bottom = -60;
sun.shadow.camera.far = 260;
scene.add(sun);
scene.add(new THREE.HemisphereLight('#dcecff', '#6b7a55', 1.35));

const camera = new THREE.PerspectiveCamera(42, WID / HEI, 0.1, 400);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass(shadingLook({ g: 1.18, sat: 1.05, vig: 0.28 })));

const shots = await fetch('./shots.json').then((r) => r.json());
const words = await fetch('./words.json').then((r) => r.json()).then((d) => d.words || []).catch(() => []);
await loadTemplates();

// ------------------------------------------------------------------ décor
// Brookhaven (GLB + inventaire de zones) ; suburb.js reste le secours si le GLB manque.
let decorHolder = null;
let decorRoot = null;
const decor = { allMeshes: [], ready: false, fallback: false, source: 'none', meshes: [], byNode: new Map(), sets: {}, bounds: null, scale: 1 };
try {
  const inventory = await fetch(SETS_URL).then((r) => (r.ok ? r.json() : null));
  const root = (await new GLTFLoader().loadAsync(DECOR_URL)).scene;
  // Échelle et centrage calculés sur le DÉCOR SEUL (l'inventaire exclut le sol, qui fait 18 000 unités
  // et écraserait tout si on prenait la boîte complète : c'est ce qui rendait la ville minuscule).
  const ib = inventory && inventory.bounds;
  const holder = new THREE.Group();
  holder.add(root);
  let scale;
  if (ib && ib.min && ib.max) {
    const sx = ib.max[0] - ib.min[0];
    const sz = ib.max[2] - ib.min[2];
    scale = DECOR_WIDTH / Math.max(1, sx, sz);
    // le personnage pose les pieds sur la RUE (dessus des dalles), pas sur le bas des façades
    const streetY = typeof inventory.street_y === 'number' ? inventory.street_y : ib.min[1];
    root.position.set(-(ib.min[0] + ib.max[0]) / 2, -streetY, -(ib.min[2] + ib.max[2]) / 2);
    decor.streetY = streetY;
    decor.decorSize = [+sx.toFixed(1), +(ib.max[1] - ib.min[1]).toFixed(1), +sz.toFixed(1)];
  } else {
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    scale = DECOR_WIDTH / Math.max(1, size.x, size.z);
    root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  }
  decorHolder = holder;
  decorRoot = root;
  holder.scale.setScalar(scale);
  holder.rotation.x = Math.PI / 2;        // GLB en Y-up -> convention Z-up du monde
  world.add(holder);
  holder.updateMatrixWorld(true);
  const ground = new Set((inventory && inventory.ground_nodes) || []);
  const hidden = new Set((inventory && inventory.hidden_nodes) || []);
  const byName = new Map(((inventory && inventory.meshes) || []).map((m) => [m.name, m.node]));
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.receiveShadow = true;
    object.castShadow = false;
    const nodeIndex = byName.get(object.name);
    if (nodeIndex !== undefined) decor.byNode.set(nodeIndex, object);
    if (nodeIndex !== undefined && hidden.has(nodeIndex)) {
      object.visible = false;          // socle / terrain plus grand que la ville : il écrase tout
      decor.hidden = (decor.hidden || 0) + 1;
      return;
    }
    // le sol reste rendu (routes, pelouses) mais ne bloque pas la caméra
    if (nodeIndex !== undefined && ground.has(nodeIndex)) object.userData.ground = true;
    decor.allMeshes.push(object);
    if (!object.userData.ground) decor.meshes.push(object);
  });
  const scaled = new THREE.Box3().setFromObject(holder);
  decor.ready = true;
  decor.source = 'brookhaven';
  decor.sets = (inventory && inventory.sets) || {};
  decor.bounds = { min: scaled.min.toArray().map((v) => +v.toFixed(2)), max: scaled.max.toArray().map((v) => +v.toFixed(2)) };
  decor.scale = scale;
} catch (error) {
  decor.fallback = true;
  decor.source = 'suburb_fallback';
  buildSuburb(world);
}

// conversion d'un point du GLB (x, y vers le haut, z) vers les coordonnées du monde
const decorToWorldMatrix = new THREE.Matrix4();
function refreshDecorMatrix() {
  world.updateMatrixWorld(true);
  decorToWorldMatrix.identity();
  if (decorHolder) decorToWorldMatrix.multiply(decorHolder.matrix);
  if (decorRoot) decorToWorldMatrix.multiply(decorRoot.matrix);
}
function decorPoint(p, out) {
  return (out || new THREE.Vector3()).set(p[0], p[1], p[2]).applyMatrix4(decorToWorldMatrix);
}

const outfits = crowdOutfits();
const robe = momOutfit();

const CAST = {
  narrator: ['benny', {}],
  grandma: ['max', { outfit: robe, hairStyle: 'mom' }],
  gus: ['max', { outfit: outfits[0], hairStyle: 'max' }],
  lantern_men: ['max', { outfit: outfits[6], hairStyle: 'max' }],
  biscuit: ['benny', { outfit: outfits[9], hairStyle: 'max', noHair: true }],
};
const FACE_FOR = {
  neutral: 'smile', smile: 'smile', happy: 'happy', worried: 'nervous',
  sad: 'sad', shocked: 'shocked', danger: 'angry', angry: 'angry',
};
const names = [];
for (const shot of shots.shots) for (const name of shot.cast || []) if (!names.includes(name)) names.push(name);
const cast = {};
for (const name of names) {
  const [tpl, opts] = CAST[name] || ['benny', { outfit: outfits[names.indexOf(name) % outfits.length] }];
  const char = makeChar(tpl, { name, ...opts });
  world.add(char.root);
  cast[name] = char;
}

function part(group, size, pos, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), new THREE.MeshLambertMaterial({ color }));
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}
function clockTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#15161c';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#ffcc55';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 496, 240);
  g.fillStyle = '#ffffff';
  g.font = '900 110px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text || '12:00', 256, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function makeClock() {
  const group = new THREE.Group();
  part(group, [1.6, 1.2, 0.25], [0, 0, 0], '#15161c');
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ map: clockTexture('12:00'), side: THREE.DoubleSide }));
  face.position.set(0, 0, 0.18);
  group.add(face);
  group.userData.face = face;
  world.add(group);
  return group;
}
function makeBed() {
  const group = new THREE.Group();
  part(group, [3.4, 0.5, 2.2], [0, 0.25, 0], '#4b3b2e');
  part(group, [3.2, 0.35, 2.0], [0, 0.42, 0], '#8fb8df');
  part(group, [1.0, 0.25, 1.6], [-0.9, 0.7, 0], '#f3efe4');
  world.add(group);
  return group;
}
function makeLantern() {
  const group = new THREE.Group();
  part(group, [0.18, 3.2, 0.18], [0, 1.6, 0], '#3b2c24');
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe9a8' }));
  bulb.position.set(0, 3.2, 0);
  bulb.add(new THREE.PointLight('#ffe9a8', 1.5, 8, 2));
  group.add(bulb);
  world.add(group);
  return group;
}
function makeDog() {
  const group = new THREE.Group();
  part(group, [0.9, 0.5, 0.45], [0, 0.4, 0], '#b98a52');
  part(group, [0.45, 0.45, 0.4], [0.6, 0.72, 0], '#c79a61');
  part(group, [0.12, 0.4, 0.12], [-0.3, 0.15, 0.18], '#8c663c');
  part(group, [0.12, 0.4, 0.12], [0.25, 0.15, 0.18], '#8c663c');
  world.add(group);
  return group;
}
function makeMarker() {
  const group = new THREE.Group();
  part(group, [0.65, 0.18, 0.18], [0, 0, 0], '#e0483a');
  world.add(group);
  return group;
}
const OBJECTS = { clock: makeClock(), bed: makeBed(), lantern: makeLantern(), dog: makeDog(), marker: makeMarker() };

// ------------------------------------------------------------------ pièces (plans intérieurs)
const stageGroup = new THREE.Group();
world.add(stageGroup);
const ROOM = { width: 8.6, depth: 7.4, height: 4.6 };
// Les intérieurs sont bâtis dans un "studio" à l'écart de la ville : la caméra est dedans,
// donc rien du décor extérieur n'entre dans le cadre et le sol de la pièce est le seul sol.
const STUDIO = new THREE.Vector3(0, -420, 0);
let currentStage = { kind: null, base: null };
function isInterior(kind) { return kind === 'bedroom' || kind === 'living' || kind === 'bed'; }

function wallPanel(size, loc, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]),
    new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  mesh.position.set(loc[0], loc[1], loc[2]);
  mesh.receiveShadow = true;
  stageGroup.add(mesh);
  return mesh;
}
function buildRoom(kind, base) {
  while (stageGroup.children.length) stageGroup.remove(stageGroup.children[0]);
  const w = ROOM.width, d = ROOM.depth, h = ROOM.height;
  const floorColor = kind === 'bedroom' ? '#b98a5e' : '#c9a06a';
  wallPanel([w, d, 0.25], [base.x, base.y, base.z - 0.12], floorColor);            // sol
  wallPanel([0.25, d, h], [base.x - w / 2, base.y, base.z + h / 2 - 0.12], '#e6e0d4');
  wallPanel([0.25, d, h], [base.x + w / 2, base.y, base.z + h / 2 - 0.12], '#ded8cc');
  wallPanel([w, 0.25, h], [base.x, base.y + d / 2, base.z + h / 2 - 0.12], '#efe9dd');
  wallPanel([w, 0.25, h], [base.x, base.y - d / 2, base.z + h / 2 - 0.12], '#e2dccf');
  wallPanel([w, d, 0.25], [base.x, base.y, base.z + h], '#f4efe6');                  // plafond
  // fenêtre (encadrement clair) sur le mur du fond
  wallPanel([2.6, 0.12, 1.9], [base.x, base.y + d / 2 - 0.06, base.z + 2.5], '#9fd0f0');
  if (kind === 'bedroom') {
    // lit + chevet + lampe
    const bed = new THREE.Group();
    const f = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.45), new THREE.MeshLambertMaterial({ color: '#4b3b2e' }));
    f.position.set(0, 0, 0.22); bed.add(f);
    const mat = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.0, 0.35), new THREE.MeshLambertMaterial({ color: '#8fb8df' }));
    mat.position.set(0, 0, 0.55); bed.add(mat);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.3), new THREE.MeshLambertMaterial({ color: '#f6f2e8' }));
    pillow.position.set(-0.9, 0, 0.8); bed.add(pillow);
    bed.position.set(base.x + 0.6, base.y - d / 2 + 2.0, base.z);
    stageGroup.add(bed);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.5, 12), new THREE.MeshLambertMaterial({ color: '#f0d9a0' }));
    lamp.position.set(base.x - w / 2 + 0.9, base.y - d / 2 + 1.6, base.z + 1.0);
    stageGroup.add(lamp);
  } else {
    // canapé + table + tapis
    const sofa = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 0.7), new THREE.MeshLambertMaterial({ color: '#4f6f8f' }));
    seat.position.set(0, 0, 0.35); sofa.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 1.3), new THREE.MeshLambertMaterial({ color: '#44627e' }));
    back.position.set(0, -0.55, 0.65); sofa.add(back);
    sofa.position.set(base.x - 1.2, base.y - d / 2 + 1.4, base.z);
    stageGroup.add(sofa);
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.5), new THREE.MeshLambertMaterial({ color: '#7a5230' }));
    table.position.set(base.x + 1.4, base.y - 0.6, base.z + 0.55);
    stageGroup.add(table);
    const rug = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 0.06), new THREE.MeshLambertMaterial({ color: '#9c4b3f' }));
    rug.position.set(base.x + 0.4, base.y + 0.9, base.z + 0.04);
    stageGroup.add(rug);
  }
  return base;
}

const groundRay = new THREE.Raycaster();
const snapCache = new Map();
function snapFeet(x, yBlender, zBlender) {
  if (currentStage.kind && currentStage.base) return +(currentStage.base.z + 0.02).toFixed(3);
  // renvoie la hauteur (z monde) de la première surface sous les pieds, +2 cm
  const key = x.toFixed(2) + "|" + yBlender.toFixed(2) + "|" + zBlender.toFixed(2);
  if (snapCache.has(key)) return snapCache.get(key);
  const feet = new THREE.Vector3(x, zBlender, -yBlender);        // blender -> three
  const from = feet.clone().add(new THREE.Vector3(0, 3, 0));
  groundRay.set(from, new THREE.Vector3(0, -1, 0));
  groundRay.far = 12;
  let z = zBlender;
  const targets = decor.allMeshes.concat(stageGroup.children);
  const hits = groundRay.intersectObjects(targets, true);
  if (hits.length) z = hits[0].point.y + 0.02;                   // scene y = z monde
  snapCache.set(key, z);
  return z;
}

function setupStage(shot) {
  const kind = shot.stage || null;
  snapCache.clear();
  if (isInterior(kind)) {
    const base = STUDIO.clone();
    buildRoom(kind === 'living' ? 'living' : 'bedroom', base);
    currentStage = { kind, base };
    return base;
  }
  while (stageGroup.children.length) stageGroup.remove(stageGroup.children[0]);
  const base = shot.anchor ? decorPoint(shot.anchor) : null;
  currentStage = { kind: null, base };
  return base;
}

function renderShot(shot, t, withCaption = true) {
  const u = clamp01((t - shot.t0) / Math.max(0.001, shot.t1 - shot.t0));
  refreshDecorMatrix();
  setupStage(shot);
  const planned = setupShot(shot, t, u);
  const shotInfo = placeCamera(shot, u);
  composer.render();
  if (withCaption) drawCaption(shot, t);
  else { out.clearRect(0, 0, WID, HEI); out.drawImage(glCanvas, 0, 0, WID, HEI); }
  return shotInfo;
}

window.renderFrame = (f) => {
  const t = f / (shots.fps || 30);
  renderShot(activeShot(t), t, true);
  return outCanvas.toDataURL('image/jpeg', 0.9);
};

// Sonde : une frame au milieu du plan + verdict de cadrage (pour le contrôle avant rendu)
window.probeShot = (index) => {
  const shot = shots.shots[index];
  if (!shot) return { error: 'plan inconnu', index };
  const t = (shot.t0 + shot.t1) / 2;
  const info = renderShot(shot, t, true);
  const planned = planActors(shot);
  const head = b2t(headOf(planned));
  camera.updateMatrixWorld(true);
  const p = head.clone().project(camera);
  return {
    index,
    id: shot.id,
    t: +t.toFixed(2),
    caption: shot.caption,
    scene: shot.scene,
    cast: shot.cast,
    loc: info.loc.map((v) => +v.toFixed(2)),
    look: info.look.map((v) => +v.toFixed(2)),
    lens: +info.lens.toFixed(1),
    camBlocked: Boolean(info.blocked),
    camFallback: Boolean(info.fallback),
    headOnScreen: Math.abs(p.x) < 0.92 && Math.abs(p.y) < 0.92 && p.z > -1 && p.z < 1,
    decor: decor.source,
    decorFallback: decor.fallback,
    decorScale: +decor.scale.toFixed(5),
    decorBounds: decor.bounds,
    decorMeshes: decor.meshes.length,
    feet: window.feetCheck(index),
    stage: shot.stage || null,
    anchor: shot.anchor || null,
    feetZ: +(cast[(shot.cast || ['narrator'])[0]] ? cast[(shot.cast || ['narrator'])[0]].root.position.z : 0).toFixed(2),
    decorHidden: decor.hidden || 0,
    decorSize: decor.decorSize || null,
    data: outCanvas.toDataURL('image/jpeg', 0.88),
  };
};

window.feetCheck = (index) => {
  const shot = shots.shots[index];
  if (!shot) return { error: 'plan inconnu' };
  const name = (shot.cast || ['narrator'])[0];
  const character = cast[name];
  if (!character) return { error: 'acteur absent' };
  const foot = character.root.position;                 // monde (blender)
  const feet = new THREE.Vector3(foot.x, foot.z, -foot.y);   // -> three
  const from = feet.clone().add(new THREE.Vector3(0, 2.5, 0));
  raycaster.set(from, new THREE.Vector3(0, -1, 0));
  raycaster.far = 10;
  const hits = raycaster.intersectObjects(decor.allMeshes.concat(stageGroup.children), true);
  const gap = hits.length ? +(2.5 - hits[0].distance).toFixed(3) : null;
  return {
    feetZ: +foot.z.toFixed(3),
    gap,
    hit: hits.length ? (hits[0].object && hits[0].object.name ? hits[0].object.name : 'mesh') : null,
  };
};

window.sceneInfo = () => ({
  decor: decor.source,
  fallback: decor.fallback,
  scale: decor.scale,
  bounds: decor.bounds,
  meshes: decor.meshes.length,
  shotCount: shots.shots.length,
  fps: shots.fps,
  duration: shots.duration_s,
});

await new Promise((resolve) => setTimeout(resolve, 100));
document.title = 'DONE';
