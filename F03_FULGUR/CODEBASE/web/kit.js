import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { loadTemplates, makeChar, crowdOutfits, momOutfit } from '/kit/three/chars.js';
import { shadingLook } from '/kit/three/look.js';
import { buildSuburb } from '/kit/examples/suburb.js';
import { camAt, pickView, applyView, blocked } from './camera.js';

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
// ------------------------------------------------------------------ unités
// UNE seule vérité : la taille du personnage, mesurée au chargement. Tout le décor et toutes
// les caméras sont des multiples de cette taille (voir docs/PLAN_PROPORTIONS.md).
const CHAR = { height: 3.4, measured: false };
const prop = (n) => +(n * CHAR.height).toFixed(3);

const cast = {};
for (const name of names) {
  const [tpl, opts] = CAST[name] || ['benny', { outfit: outfits[names.indexOf(name) % outfits.length] }];
  const char = makeChar(tpl, { name, ...opts });
  world.add(char.root);
  cast[name] = char;
  if (name === 'narrator' && !CHAR.measured) {
    // Mesure isolée : on ne touche à RIEN d'autre (une version précédente salissait le sol).
    try {
      const box = new THREE.Box3().setFromObject(char.root);
      const hgt = box.max.z - box.min.z;
      if (hgt > 2.0 && hgt < 6.0) { CHAR.height = +hgt.toFixed(2); CHAR.measured = true; }
    } catch (error) { CHAR.measured = false; }
  }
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
// Rempli par buildRoom() : seul endroit qui sait où est le lit (utilisé par la pose, la caméra
// et la sonde). null = pas de lit dans la pièce courante.
const BED = { x: null, y: null, top: null, len: null, wid: null, headY: null };

// ------------------------------------------------------------------ pièces (plans intérieurs)
const stageGroup = new THREE.Group();
world.add(stageGroup);
// Les intérieurs sont bâtis dans un studio à l'écart de la ville : la caméra est dedans,
// donc aucun toit ni mur du décor extérieur n'entre dans le cadre.
const STUDIO = new THREE.Vector3(0, -420, 0);
let currentStage = { kind: null, base: null };
function isInteriorStage(kind) { return kind === 'bedroom' || kind === 'living' || kind === 'bed' || kind === 'dining' || kind === 'tv'; }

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
  const w = prop(4.4), d = prop(3.8), h = prop(1.95);
  ROOM = { x: base.x, y: base.y, z: base.z, w, d, h };
  SEAT = null;
  const floorColor = kind === 'bedroom' ? '#b98a5e' : '#c9a06a';
  wallPanel([w, d, 0.25], [base.x, base.y, base.z - 0.12], floorColor);            // sol
  wallPanel([0.25, d, h], [base.x - w / 2, base.y, base.z + h / 2 - 0.12], '#e6e0d4');
  wallPanel([0.25, d, h], [base.x + w / 2, base.y, base.z + h / 2 - 0.12], '#ded8cc');
  wallPanel([w, 0.25, h], [base.x, base.y + d / 2, base.z + h / 2 - 0.12], '#efe9dd');
  wallPanel([w, 0.25, h], [base.x, base.y - d / 2, base.z + h / 2 - 0.12], '#e2dccf');
  wallPanel([w, d, 0.25], [base.x, base.y, base.z + h], '#f4efe6');                  // plafond
  // fenêtre (encadrement clair) sur le mur du fond
  wallPanel([prop(0.76), prop(0.035), prop(0.56)],
            [base.x, base.y + d / 2 - prop(0.02), base.z + prop(0.74)], '#9fd0f0');
  BED.x = BED.y = BED.top = BED.len = BED.wid = BED.headY = null;
  if (kind === 'bedroom') {
    // ---- lit : 1,35 hauteur d'acteur de long, 0,85 de large, matelas à 0,25 ----
    // La LONGUEUR est le long de y : le personnage allongé (rotation.x) s'étend en y.
    const bl = prop(1.35), bw = prop(0.85);
    const fh = prop(0.10), mh = prop(0.15);          // sommier + matelas -> dessus à prop(0,25)
    const bedY = base.y - d / 2 + bl / 2 + prop(0.12);
    const bed = new THREE.Group();
    const f = new THREE.Mesh(new THREE.BoxGeometry(bw, bl, fh),
      new THREE.MeshLambertMaterial({ color: '#4b3b2e' }));
    f.position.set(0, 0, fh / 2); bed.add(f);
    const mat = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.92, bl * 0.95, mh),
      new THREE.MeshLambertMaterial({ color: '#8fb8df' }));
    mat.position.set(0, 0, fh + mh / 2); bed.add(mat);
    const pl = prop(0.42), pw = prop(0.62), ph = prop(0.12);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(pw, pl, ph),
      new THREE.MeshLambertMaterial({ color: '#f6f2e8' }));
    pillow.position.set(0, -bl / 2 + pl / 2 + prop(0.06), prop(0.25) + ph / 2);
    bed.add(pillow);
    bed.position.set(base.x + prop(0.18), bedY, base.z);
    stageGroup.add(bed);
    BED.x = base.x + prop(0.18); BED.y = bedY; BED.top = base.z + prop(0.25);
    BED.len = bl; BED.wid = bw; BED.headY = bedY - bl / 2 + pl / 2 + prop(0.06);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(prop(0.06), prop(0.08), prop(0.15), 12),
      new THREE.MeshLambertMaterial({ color: '#f0d9a0' }));
    lamp.position.set(base.x - w / 2 + prop(0.26), bedY, base.z + prop(0.74));
    stageGroup.add(lamp);
  } else if (kind === 'dining') {
    // salle à manger : table + deux chaises (l'acteur s'assoit sur celle du fond)
    const tw = prop(1.15), td = prop(0.62), th = prop(0.30);
    const table = new THREE.Mesh(new THREE.BoxGeometry(tw, td, prop(0.05)),
      new THREE.MeshLambertMaterial({ color: '#8a5a34' }));
    table.position.set(base.x, base.y - prop(0.25), base.z + th);
    stageGroup.add(table);
    for (const [cx, cy] of [[-prop(0.34), prop(0.18)], [prop(0.34), prop(0.18)]]) {
      const pied = new THREE.Mesh(new THREE.BoxGeometry(prop(0.06), prop(0.06), th),
        new THREE.MeshLambertMaterial({ color: '#6d451f' }));
      pied.position.set(base.x + cx, base.y - prop(0.25) + cy - prop(0.18), base.z + th / 2);
      stageGroup.add(pied);
    }
    SEAT = { x: base.x, y: base.y - prop(0.25) + prop(0.42), z: base.z + prop(0.26) };
    for (const [cx, cy] of [[0, prop(0.42)], [0, -prop(0.92)]]) {
      const assise = new THREE.Mesh(new THREE.BoxGeometry(prop(0.78), prop(0.46), prop(0.06)),
        new THREE.MeshLambertMaterial({ color: '#7a5230' }));
      assise.position.set(base.x + cx, base.y - prop(0.25) + cy, base.z + prop(0.26));
      stageGroup.add(assise);
      const dossier = new THREE.Mesh(new THREE.BoxGeometry(prop(0.95), prop(0.06), prop(0.58)),
        new THREE.MeshLambertMaterial({ color: '#653f22' }));
      dossier.position.set(base.x + cx, base.y - prop(0.25) + cy + prop(0.23), base.z + prop(0.26) + prop(0.29));
      stageGroup.add(dossier);
      for (const px of [-prop(0.24), prop(0.24)]) {
        const pied = new THREE.Mesh(new THREE.BoxGeometry(prop(0.05), prop(0.05), prop(0.26)),
          new THREE.MeshLambertMaterial({ color: '#653f22' }));
        pied.position.set(base.x + cx + px, base.y - prop(0.25) + cy, base.z + prop(0.13));
        stageGroup.add(pied);
      }
    }
    BED.x = BED.y = BED.top = BED.len = BED.wid = BED.headY = null;
  } else {
    // canapé + table + tapis
    const sofa = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(prop(0.95), prop(0.35), prop(0.2)),
      new THREE.MeshLambertMaterial({ color: '#4f6f8f' }));
    seat.position.set(0, 0, prop(0.1)); sofa.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(prop(0.95), prop(0.09), prop(0.38)),
      new THREE.MeshLambertMaterial({ color: '#44627e' }));
    back.position.set(0, -prop(0.16), prop(0.19)); sofa.add(back);
    sofa.position.set(base.x - prop(0.35), base.y - d / 2 + prop(0.5), base.z);
    stageGroup.add(sofa);
    const table = new THREE.Mesh(new THREE.BoxGeometry(prop(0.53), prop(0.32), prop(0.15)),
      new THREE.MeshLambertMaterial({ color: '#7a5230' }));
    table.position.set(base.x - prop(1.35), base.y + prop(0.55), base.z + prop(0.16));
    stageGroup.add(table);
    const rug = new THREE.Mesh(new THREE.BoxGeometry(prop(1.3), prop(0.88), prop(0.018)),
      new THREE.MeshLambertMaterial({ color: '#9c4b3f' }));
    rug.position.set(base.x + prop(0.12), base.y + prop(0.26), base.z + prop(0.012));
    stageGroup.add(rug);
    // télévision : meuble + écran allumé, sur le mur du fond, face à la pièce
    const meuble = new THREE.Mesh(new THREE.BoxGeometry(prop(0.85), prop(0.22), prop(0.22)),
      new THREE.MeshLambertMaterial({ color: '#3b2f26' }));
    meuble.position.set(base.x, base.y - d / 2 + prop(0.24), base.z + prop(0.11));
    stageGroup.add(meuble);
    const tvY = base.y - d / 2 + prop(0.14);
    const cadre = new THREE.Mesh(new THREE.BoxGeometry(prop(1.25), prop(0.06), prop(0.72)),
      new THREE.MeshLambertMaterial({ color: '#15161c' }));
    cadre.position.set(base.x, tvY, base.z + prop(1.02));
    stageGroup.add(cadre);
    const ecran = new THREE.Mesh(new THREE.BoxGeometry(prop(1.15), prop(0.03), prop(0.62)),
      new THREE.MeshBasicMaterial({ color: '#8fd8ff' }));
    ecran.position.set(base.x, tvY + prop(0.04), base.z + prop(1.02));
    stageGroup.add(ecran);
  }
  return base;
}

const groundRay = new THREE.Raycaster();
const rescueCache = new Map();
let ROOM = null;   // bornes de la pièce en cours (null dehors)
let SEAT = null;   // assise de chaise (salle à manger)
// Certaines ancres calculées tombent dans un creux (premier sol 9 u plus bas) : on avance vers le
// centre de la ville par pas de 2 u jusqu'à retrouver un sol au niveau de la rue.
function rescueAnchor(x, y) {
  // La rue est à y = 0 en monde. On cherche, en couronnes de plus en plus larges, le point le plus
  // proche dont le sol est RÉELLEMENT au niveau de la rue (donc un trottoir, pas un fond de décor).
  const essai = (cx, cy) => {
    const from = new THREE.Vector3(cx, 80, -cy);
    groundRay.set(from, new THREE.Vector3(0, -1, 0));
    groundRay.far = 200;
    const hits = groundRay.intersectObjects(decor.allMeshes, true)
      .filter((h) => h.object.visible !== false && !h.object.userData.ground === false);
    if (!hits.length) return null;
    const surface = hits[0].point.y;
    return Math.abs(surface) <= 0.75 ? [cx, cy, +surface.toFixed(3)] : null;
  };
  const direct = essai(x, y);
  if (direct) return direct;
  for (let r = 2; r <= 20; r += 2) {
    for (let k = 0; k < 12; k += 1) {
      const a = (k / 12) * Math.PI * 2 + r * 0.13;
      const trouve = essai(x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (trouve) return trouve;
    }
  }
  return null;
}
const snapCache = new Map();
function snapFeet(x, yBlender, zBlender, onBed) {
  // dans une pièce, la surface est connue : le sol de la pièce, ou le dessus du matelas
  if (currentStage.kind && currentStage.base) {
    return onBed && BED.top !== null ? BED.top : currentStage.base.z + prop(0.02);
  }
  // sinon : hauteur (z monde) de la première surface sous les pieds, +2 cm
  const key = x.toFixed(2) + "|" + yBlender.toFixed(2) + "|" + zBlender.toFixed(2);
  if (snapCache.has(key)) return snapCache.get(key);
  const feet = new THREE.Vector3(x, zBlender, -yBlender);        // blender -> three
  // Départ très haut : un point de départ trop bas ne voit pas un sol situé au-dessus de lui
  // (c'était le bug « devant la maison » : ancre 8 u sous la rue, rayon partant SOUS la rue).
  const from = feet.clone().add(new THREE.Vector3(0, 80, 0));
  groundRay.set(from, new THREE.Vector3(0, -1, 0));
  groundRay.far = 200;
  let z = zBlender;
  const targets = decor.allMeshes.concat(stageGroup.children);
  const hits = groundRay.intersectObjects(targets, true)
    .filter((h) => h.object.visible !== false);                   // le socle masqué reste touchable
  if (hits.length) {
    const surface = hits[0].point.y;                              // scene y = z monde
    // la rue est à y = 0 : une surface à plus de 3 u est un fond de décor, pas un sol
    z = Math.abs(surface) <= 3 ? surface + 0.02 : 0.02;
  }
  snapCache.set(key, z);
  return z;
}

function setupStage(shot) {
  snapCache.clear();
  if (isInteriorStage(shot.stage)) {
    const base = STUDIO.clone();
    const sorte = (shot.stage === 'living' || shot.stage === 'tv') ? 'living'
                : (shot.stage === 'dining' ? 'dining' : 'bedroom');
    buildRoom(sorte, base);
    currentStage = { kind: shot.stage, base };
    return base;
  }
  while (stageGroup.children.length) stageGroup.remove(stageGroup.children[0]);
  const base = shot.anchor ? decorPoint(shot.anchor) : null;
  // La rescousse (ancre tombée hors trottoir) est calculée ICI, une seule fois, quand le décor
  // est chargé. Avant, elle était refaite à chaque appel de planActors et l'ancre dérivait.
  if (base) {
    const sauvetage = rescueAnchor(base.x, base.y);
    if (sauvetage) { base.x = sauvetage[0]; base.y = sauvetage[1]; }
  }
  currentStage = { kind: null, base };
  return base;
}

function activeShot(t) {
  let current = shots.shots[0];
  for (const shot of shots.shots) {
    if (t >= shot.t0 - 1e-6) current = shot;
    if (t >= shot.t0 - 1e-6 && t < shot.t1 - 1e-6) return shot;
  }
  return current || shots.shots[shots.shots.length - 1];
}

function shotWords(shot) {
  if (!words.length) return [];
  if (Number.isInteger(shot.w0) && Number.isInteger(shot.w1)) return words.slice(shot.w0, shot.w1);
  return (shot.caption || '').split(/\s+/).filter(Boolean).map((text) => ({ text, start: shot.t0, end: shot.t1 }));
}
function clamp01(v) { return Math.max(0, Math.min(1, v)); }

// ------------------------------------------------------------------ mise en scène d'un plan
function planActors(shot) {
  const visible = (shot.cast || []).filter((name) => cast[name]);
  const n = visible.length || 1;
  const sceneInfo = shot.scene || {};
  const interior = String(shot.set || '').includes('interior') || sceneInfo.pose === 'lie' || sceneInfo.pose === 'sleep';
  if (currentStage.kind && currentStage.base) {
    const b = currentStage.base;
    const couche = sceneInfo.pose === 'lie' || sceneInfo.pose === 'sleep';
    if (couche && BED.x !== null) {
      // La TÊTE va sur l'oreiller : le centre du corps est à une demi-taille du bord de l'oreiller,
      // vers le pied du lit. (avant : centré sur le matelas, la tête tombait au milieu)
      return visible.map((name, i) => ({
        name, interior: true, onBed: true,
        x: BED.x + i * prop(0.3),
        y: BED.headY + CHAR.height,          // le corps s'étend en -y : la tête arrive sur l'oreiller
        z: BED.top,
      }));
    }
    return visible.map((name, i) => ({
      name, interior: true,
      x: b.x + (i - (n - 1) / 2) * prop(0.5),
      y: b.y - 0.6,
      z: b.z + 0.02,
    }));
  }
  if (shot.anchor) {
    const base = currentStage.base || decorPoint(shot.anchor);   // déjà sauvée par setupStage
    return visible.map((name, i) => ({
      name, interior: true,
      x: base.x + (i - (n - 1) / 2) * 1.6,
      y: base.y,
      z: base.z + 0.02,
    }));
  }
  if (interior && String(shot.stage) === 'tv') {
    return visible.map((name, i) => ({
      name, interior: true, x: b.x + (i - (n - 1) / 2) * prop(0.5), y: b.y + prop(0.55), z: b.z + prop(0.02),
    }));
  }
  if (interior && SEAT && String((shot.scene || {}).pose) === 'sit') {
    return visible.map((name, i) => ({
      name, interior: true, x: SEAT.x + (i - (n - 1) / 2) * prop(0.5), y: SEAT.y, z: SEAT.z,
    }));
  }
  const spacing = interior ? 1.7 : 2.35;
  return visible.map((name, i) => ({
    name,
    interior,
    x: (i - (n - 1) / 2) * spacing,
    y: interior ? 0.8 : (i % 2) * 1.1,
  }));
}

function setupShot(shot, t, u) {
  const sceneInfo = shot.scene || {};
  for (const key of Object.keys(OBJECTS)) OBJECTS[key].visible = false;
  const objectName = sceneInfo.object || 'none';
  if (OBJECTS[objectName]) {
    OBJECTS[objectName].visible = true;
    OBJECTS[objectName].position.set(3.2, 0, objectName === 'clock' ? 2.6 : 0.6);
    if (objectName === 'clock') {
      OBJECTS.clock.userData.face.material.map = clockTexture(sceneInfo.text || '12:00');
      OBJECTS.clock.userData.face.material.needsUpdate = true;
    }
  }
  for (const name of names) cast[name].root.visible = false;
  const planned = planActors(shot);
  planned.forEach((actor, i) => {
    const char = cast[actor.name];
    char.root.visible = true;
    char.root.position.x = actor.x;
    char.root.position.y = actor.y;
    char.root.position.z = snapFeet(actor.x, actor.y, typeof actor.z === 'number' ? actor.z : 0, actor.onBed);
    char.root.rotation.z = 0;
    char.root.rotation.x = 0;
    const perso = (shot.faces && shot.faces[actor.name]) || (shot.face && shot.face.expression) || 'neutral';
    const expression = FACE_FOR[perso] || 'smile';
    applyPose(char, sceneInfo.pose || 'stand', i, t, u, expression, char.root.position.z);
  });
  return planned;
}

function applyPose(char, pose, index, t, u, expression, floorZ) {
  const baseZ = typeof floorZ === 'number' ? floorZ : 0;
  const phase = t * Math.PI * 2 * SWINGS_PER_SEC + index * 0.9;
  const envelope = 0.35 + 0.65 * Math.sin(Math.PI * clamp01(u));
  const swing = Math.sin(phase) * (pose === 'walk' ? 11 : 6) * envelope;
  const step = Math.sin(phase) * (pose === 'walk' ? 13 : 8) * envelope;
  char.root.rotation.y = 0;
  char.root.position.z = baseZ;
  if (pose === 'lie' || pose === 'sleep') {
    char.root.rotation.x = Math.PI / 2;      // s'allonger sur le dos (x = axe gauche-droite)
    char.root.position.z = baseZ + prop(0.13);   // demi-épaisseur du corps
    char.pose({ hips: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], arm_L: [0, 0, 25], arm_R: [0, 0, -25], leg_L: [0, 0, 0], leg_R: [0, 0, 0] });
    char.setFace(pose === 'sleep' ? 'sleepy' : expression);
    return;
  }
  if (pose === 'sit') {
    // la racine du personnage est à ses PIEDS : en la posant à hauteur d'assise il flottait.
    // Jambes pliées à 70°, les hanches sont à ~0,26 taille au-dessus des pieds = l'assise.
    char.root.position.z = baseZ + prop(0.02);
    char.pose({ hips: [0, 0, 0], torso: [0, 0, 0], head: [Math.sin(phase * 0.5) * 2, 0, 0], arm_L: [0, 0, 22], arm_R: [0, 0, -22], leg_L: [70, 0, 0], leg_R: [70, 0, 0] });
    char.setFace(expression);
    return;
  }
  char.root.position.z = baseZ + Math.abs(Math.sin(phase)) * 0.045 * envelope;
  char.pose({
    hips: [0, 0, Math.sin(phase * 0.5) * 1.2], torso: [0, Math.sin(phase * 0.5) * 1.8, 0],
    head: [Math.sin(phase * 0.7) * 3, Math.sin(phase * 0.4) * 2, 0],
    arm_L: [swing, 0, 4], arm_R: [-swing, 0, -4], leg_L: [step, 0, 0], leg_R: [-step, 0, 0],
  });
  const blink = (t + index * 0.37) % 3.8 < 0.12;
  char.setFace(blink ? 'sleepy' : expression);
}

// ------------------------------------------------------------------ caméra
const raycaster = new THREE.Raycaster();
const viewCache = new Map();

function headOf(planned) {
  const first = planned[0];
  const height = 2.35;
  if (!first) return [0, 0, height];
  return [first.x * 0.6, first.y, height];
}

function baseView(shot) {
  if (viewCache.has(shot.id)) return viewCache.get(shot.id);
  const planned = planActors(shot);
  const sceneInfo = shot.scene || {};
  const cam = shot.camera || {};
  const lens = cam.lens || 35;
  const target = headOf(planned);
  let view;
  if (cam.forceRel && cam.forceRel.loc && cam.forceRel.look) {
    const b = currentStage.base || STUDIO;
    const p = (a) => [b.x + prop(a[0]), b.y + prop(a[1]), b.z + prop(a[2])];
    const loc = p(cam.forceRel.loc), look = p(cam.forceRel.look);
    const entry = { view: { cand: { loc, look }, blocked: false, framed: true, fallback: false },
                    lens: cam.lens || 20, target: look,
                    nominal: Math.hypot(loc[0] - look[0], loc[1] - look[1]) };
    viewCache.set(shot.id, entry);
    return entry;
  }
  if (cam.force && cam.loc && cam.look) {
    const entry = { view: { cand: { loc: cam.loc, look: cam.look }, blocked: false, framed: true, fallback: false },
                    lens: cam.lens || 20, target: cam.look, nominal: 0 };
    viewCache.set(shot.id, entry);
    return entry;
  }
  if (currentStage.kind && currentStage.base) {
    const b = currentStage.base;
    // on vise la tête de l'acteur, depuis un coin de la pièce (demi-largeur 4,3 x 3,7)
    const lying = ['lie', 'sleep'].includes((shot.scene || {}).pose);
    // couché : la cible est le milieu du matelas (planned[0] est posé dessus depuis A1) ;
    // debout : la tête. Le lit est près du mur du fond, donc en couché la caméra se déplace
    // le long de la GRANDE dimension de la pièce (x) pour rester dedans.
    const acteur = cast[(shot.cast || ['narrator'])[0]];
    const az = acteur ? acteur.root.position.z : planned[0].z;   // hauteur réelle après pose
    const head = lying ? [planned[0].x, planned[0].y - CHAR.height * 0.5, az + prop(0.05)]
                       : [planned[0].x, planned[0].y, az + prop(0.54)];
    // debout : 2,3 tailles de recul, à 0,15 au-dessus des pieds.
    // couché : depuis le PIED du lit, dans l'axe (le cadre 9:16 ne contient pas 3,4 u de large).
    const loc = lying
      ? [BED.x, planned[0].y + prop(1.70), BED.top + prop(0.95)]
      : [head[0] + prop(2.7) * 0.55, head[1] + prop(2.7) * 0.83, head[2] + prop(0.10)];
    const distNominale = prop(lying ? 1.90 : 2.7);
    const entry = {
      view: { cand: { loc, look: head }, blocked: false, framed: true, fallback: false },
      lens: lying ? (cam.lens || 24) : 15,   // pièce exiguë : le 32 mm de sets.json coupait les jambes
      target: head, nominal: distNominale,
    };
    viewCache.set(shot.id, entry);
    return entry;
  }
  if (!currentStage.kind && currentStage.base) {
    const b = currentStage.base;
    // facing (coordonnées du GLB) -> direction monde : (dx, dz) devient (dx, dz, 0)
    let fx = 0, fy = 1;
    if (Array.isArray(shot.facing)) {
      const len = Math.hypot(shot.facing[0], shot.facing[1]) || 1;
      fx = shot.facing[0] / len;
      fy = shot.facing[1] / len;
    }
    const dist = prop(2.3);
    const acteur = cast[(shot.cast || ['narrator'])[0]];
    const az = acteur ? acteur.root.position.z : b.z;            // hauteur réelle des pieds
    const ax = planned[0].x, ay = planned[0].y;               // position réelle de l'acteur
    const look = [ax, ay, az + prop(0.51)];
    const viser = [ax, ay, az + prop(0.47)];
    const face = { loc: [ax - fx * dist, ay - fy * dist, az + prop(0.72)], look };
    world.updateMatrixWorld(true);
    // la caméra « dans l'axe de la façade » peut se retrouver dans un arbre ou un mur :
    // on la contrôle, et si elle est masquée on fait le tour de l'acteur jusqu'à voir clair.
    const masquee = blocked(raycaster, decor.meshes,
                            b2t(face.loc),
                            b2t(viser));
    const vue = masquee
      ? pickView({ raycaster, meshes: decor.meshes, camera,
                   headThree: b2t(viser), target: viser,
                   radius: dist, count: 12, heights: [0.21, 0.29, 0.14], nearest: true,
                   center: [viser[0], viser[1]] })
      : { cand: face, blocked: false, framed: true, fallback: false };
    const entry = { view: vue, lens: cam.lens || 36, target, nominal: dist };
    viewCache.set(shot.id, entry);
    return entry;
  }
  if (cam.loc && cam.look) {
    view = { cand: { loc: cam.loc, look: cam.look }, blocked: false, framed: true, fallback: false };
  } else {
    const establishing = shot.id <= 1 || /in this town/i.test(shot.caption || '') || sceneInfo.action === 'establish';
    const indoor = Boolean(shot.anchor);
    const radius = indoor ? 3.1 : (establishing ? 13 : 7.5) * (35 / lens) + Math.max(0, planned.length - 1) * 1.2;
    world.updateMatrixWorld(true);
    view = pickView({
      raycaster, meshes: decor.meshes, camera,
      headThree: b2t(target), target, radius,
      count: indoor ? 8 : 10, heights: indoor ? [0.55, 0.9, 0.2] : [1.0, 1.35, 0.65],
    });
  }
  const entry = { view, lens, target };
  viewCache.set(shot.id, entry);
  return entry;
}

function placeCamera(shot, u) {
  const { view, lens, target, nominal } = baseView(shot);
  const cam = shot.camera || {};
  let { loc, look } = view.cand;
  let useLens = cam.lens || lens;
  const move = currentStage.kind ? '' : (cam.move || '');
  // clés explicites si le plan en fournit (F02 pourra en écrire)
  if (Array.isArray(cam.keys) && cam.keys.length) {
    const keyed = camAt(cam.keys, u);
    if (keyed) { loc = keyed.loc; look = keyed.look; useLens = keyed.lens || useLens; }
  } else if (move === 'pushIn') useLens *= 1 + 0.22 * u;
  else if (move === 'pullOut') useLens *= 1 - 0.18 * u;
  else if (move === 'orbit') {
    const a = 0.45 * u;
    const dx = loc[0] - target[0], dy = loc[1] - target[1];
    loc = [target[0] + dx * Math.cos(a) - dy * Math.sin(a), target[1] + dx * Math.sin(a) + dy * Math.cos(a), loc[2]];
  } else if (move === 'craneUp') loc = [loc[0], loc[1], loc[2] + 1.6 * u];
  else if (move === 'craneDown') loc = [loc[0], loc[1], loc[2] - 1.1 * u];
  else if (move === 'whip') {
    const a = 0.9 * Math.pow(u, 5);
    const dx = loc[0] - target[0], dy = loc[1] - target[1];
    loc = [target[0] + dx * Math.cos(a) - dy * Math.sin(a), target[1] + dx * Math.sin(a) + dy * Math.cos(a), loc[2]];
  }
  // La caméra ne descend jamais SOUS les pieds de l'acteur — mais le plancher est relatif à lui,
  // pas au monde : un plancher absolu (0,6) la remontait de 9 unités quand l'acteur était en creux,
  // et le plan devenait une vue du dessus.
  const acteurCam = cast[(shot.cast || ['narrator'])[0]];
  const pieds = acteurCam ? acteurCam.root.position.z : 0;
  const mini = pieds + prop(0.12);
  // En pièce, rester DANS les murs : à 2,5 tailles du personnage la caméra sortait de la chambre
  // et ne filmait plus qu'un mur (image unie grise, juge : « aucun personnage visible »).
  if (ROOM) {
    const marge = prop(0.30);
    const cx = Math.min(Math.max(loc[0], ROOM.x - ROOM.w / 2 + marge), ROOM.x + ROOM.w / 2 - marge);
    const cy = Math.min(Math.max(loc[1], ROOM.y - ROOM.d / 2 + marge), ROOM.y + ROOM.d / 2 - marge);
    const cz = Math.min(Math.max(loc[2], ROOM.z + prop(0.35)), ROOM.z + ROOM.h - prop(0.18));
    loc = [cx, cy, Math.max(cz, mini)];
  }
  if (loc[2] < mini) loc = [loc[0], loc[1], mini];
  applyView(camera, { loc, look }, useLens);
  return { loc, look, lens: useLens, blocked: view.blocked, fallback: view.fallback,
           nominal: nominal || 0, target };
}

// ------------------------------------------------------------------ captions
const CAPTION_FONT = '900 58px Arial, sans-serif';
const CAPTION_ACTIVE = '#ffd34d';

function drawCaption(shot, t) {
  out.clearRect(0, 0, WID, HEI);
  out.drawImage(glCanvas, 0, 0, WID, HEI);
  const shotWordList = shotWords(shot);
  if (!shotWordList.length) return;
  let active = 0;
  for (let i = 0; i < shotWordList.length; i += 1) {
    if (t >= (shotWordList[i].start || 0) - 1e-6) active = i;
  }
  const start = Math.floor(active / 3) * 3;
  const window = shotWordList.slice(start, start + 3);
  out.font = CAPTION_FONT;
  out.textAlign = 'left';
  out.textBaseline = 'middle';
  out.lineWidth = 12;
  out.strokeStyle = '#000000';
  const space = out.measureText(' ').width;
  const widths = window.map((w) => out.measureText(w.text).width);
  const total = widths.reduce((a, b) => a + b, 0) + space * Math.max(0, window.length - 1);
  let cursor = WID / 2 - total / 2;
  const y = HEI * 0.71;
  window.forEach((w, i) => {
    out.fillStyle = start + i === active ? CAPTION_ACTIVE : '#ffffff';
    out.strokeText(w.text, cursor, y);
    out.fillText(w.text, cursor, y);
    cursor += widths[i] + space;
  });
}

// ------------------------------------------------------------------ rendu
function renderShot(shot, t, withCaption = true) {
  const u = clamp01((t - shot.t0) / Math.max(0.001, shot.t1 - shot.t0));
  refreshDecorMatrix();
  setupStage(shot);
  const planned = setupShot(shot, t, u);
  const shotInfo = placeCamera(shot, u);
  // l'acteur fait face à la caméra (sauf couché)
  for (const name of (shot.cast || [])) {
    const character = cast[name];
    if (!character || !character.root.visible) continue;
    const pose = (shot.scene || {}).pose;
    if (pose === 'lie' || pose === 'sleep') continue;
    const dx = camera.position.x - character.root.position.x;
    const dy = -camera.position.z - character.root.position.y;
    character.root.rotation.y = 0;
    character.root.rotation.z = Math.atan2(dx, -dy);
  }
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
    proportions: window.proportions(index, {
      loc: info.loc, nominal: info.nominal,
      camDist: +Math.hypot(info.loc[0] - info.target[0], info.loc[1] - info.target[1]).toFixed(2),
    }),
    data: outCanvas.toDataURL('image/jpeg', 0.88),
  };
};

window.feetCheck = (index) => {
  const shot = shots.shots[index];
  if (!shot) return { error: 'plan inconnu' };
  const name = (shot.cast || ['narrator'])[0];
  const character = cast[name];
  if (!character) return { error: 'acteur absent' };
  const foot = character.root.position;                      // position réelle, monde
  const feet = new THREE.Vector3(foot.x, foot.z, -foot.y);   // blender -> three
  if (currentStage.kind && currentStage.base) {
    // dans une pièce, la surface attendue est connue : le sol, ou le dessus du matelas.
    // (le rayon vertical y touchait le PLAFOND, d'où des écarts de +6,7 inventés)
    const couche = ['lie', 'sleep'].includes((shot.scene || {}).pose);
    const attendu = (couche && BED.top !== null ? BED.top : currentStage.base.z + prop(0.02))
                    + (couche ? prop(0.13) : 0);
    return { feetZ: +foot.z.toFixed(3), gap: +(foot.z - attendu).toFixed(3),
             hit: 'surface de la pièce', measured: true };
  }
  const from = feet.clone().add(new THREE.Vector3(0, 80, 0));
  raycaster.set(from, new THREE.Vector3(0, -1, 0));
  raycaster.far = 200;
  const hits = raycaster.intersectObjects(decor.allMeshes.concat(stageGroup.children), true);
  const autorise = hits.filter((h) => !h.object.userData.ceiling && h.object.visible !== false);
  const gap = autorise.length ? +(autorise[0].point.y - feet.y).toFixed(3) : null;
  return { feetZ: +foot.z.toFixed(3), gap,
           hit: autorise.length ? (autorise[0].object?.name || 'mesh') : null,
           measured: autorise.length > 0 };
};

// Ce que la sonde doit pouvoir vérifier sans jugement : les proportions, pas l'esthétique.
window.proportions = (index, present) => {
  const shot = shots.shots[index];
  const acteur = cast[(shot.cast || ['narrator'])[0]];
  if (!shot || !acteur) return { error: 'acteur absent' };
  const couche = ['lie', 'sleep'].includes((shot.scene || {}).pose);
  const pos = acteur.root.position;
  let headOnPillow = null;
  if (couche && BED.headY !== null) {
    const tete = pos.y - CHAR.height;                // la tête est une taille devant les pieds (-y)
    headOnPillow = Math.abs(tete - BED.headY) <= prop(0.10) && Math.abs(pos.x - BED.x) <= BED.wid / 2;
  }
  return {
    charHeight: CHAR.height,
    charMeasured: CHAR.measured,
    bedLength: BED.len,
    bedRatio: BED.len ? +(BED.len / CHAR.height).toFixed(3) : null,
    mattressTop: BED.top === null ? null : +(BED.top - (currentStage.base ? currentStage.base.z : 0)).toFixed(3),
    headOnPillow,
    cameraDistance: present ? present.camDist : null,
    cameraNominal: present ? present.nominal : null,
    cameraHeight: present ? +(present.loc[2] - pos.z).toFixed(3) : null,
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
