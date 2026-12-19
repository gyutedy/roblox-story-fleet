import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadTemplates, makeChar, crowdOutfits, momOutfit } from '/roblox_shorts/three/chars.js';
import { shadingLook } from '/roblox_shorts/three/look.js';

const WID = 1080;
const HEI = 1920;
const SWINGS_PER_SEC = 1.6;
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
scene.fog = new THREE.Fog('#bcdcff', 25, 110);
const world = new THREE.Group();
world.rotation.x = -Math.PI / 2;
scene.add(world);
const b2t = (v) => new THREE.Vector3(v[0], v[2], -v[1]);

const sun = new THREE.DirectionalLight('#ffffff', 2.2);
sun.position.set(10, 20, 8);
sun.castShadow = true;
scene.add(sun);
scene.add(new THREE.HemisphereLight('#dcecff', '#6b7a55', 1.5));

const camera = new THREE.PerspectiveCamera(42, WID / HEI, 0.1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass(shadingLook({ g: 1.18, sat: 1.05, vig: 0.28 })));

const shots = await fetch('./shots.json').then((r) => r.json());
const inventory = await fetch('./sets.json').then((r) => r.json());
await loadTemplates();
const gltf = await new GLTFLoader().loadAsync('./brookhaven.glb');
gltf.scene.rotation.x = Math.PI / 2;
world.add(gltf.scene);
gltf.scene.updateMatrixWorld(true);
const decorBox = new THREE.Box3().setFromObject(gltf.scene);
const decorSize = decorBox.getSize(new THREE.Vector3());
const decorCenter = decorBox.getCenter(new THREE.Vector3());
const decorScale = 120 / Math.max(decorSize.x, decorSize.z, 1);
gltf.scene.scale.setScalar(decorScale);
gltf.scene.position.set(-decorCenter.x * decorScale, -decorBox.min.y * decorScale, -decorCenter.z * decorScale);
const decorNodes = await Promise.all(inventory.meshes.map((m) => gltf.parser.getDependency('node', m.node)));
const decorByNode = new Map(inventory.meshes.map((m, i) => [m.node, decorNodes[i]]));
decorNodes.forEach((node) => { if (node) node.visible = false; });
const setNodes = inventory.sets || {};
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
  g.save();
  g.translate(256, 168);
  g.rotate(0);
  g.fillStyle = '#ffffff';
  g.font = '900 110px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text || '12:00', 0, 0);
  g.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function makeClock() {
  const group = new THREE.Group();
  part(group, [1.6, 1.2, 0.25], [0, 0, 0], '#15161c');
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ map: clockTexture('12:00'), side: THREE.DoubleSide }));
  face.position.set(0, 0, 0.18);
  face.rotation.y = Math.PI / 2;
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

function activeShot(t) {
  for (const shot of shots.shots) if (t >= shot.t0 && t < shot.t1) return shot;
  return shots.shots[shots.shots.length - 1];
}
function clamp01(v) { return Math.max(0, Math.min(1, v)); }

function applyPose(char, pose, index, t, u, expression) {
  const phase = t * Math.PI * 2 * SWINGS_PER_SEC + index * 0.9;
  const envelope = 0.35 + 0.65 * Math.sin(Math.PI * clamp01(u));
  const swing = Math.sin(phase) * (pose === 'walk' ? 11 : 7.5) * envelope;
  const step = Math.sin(phase) * (pose === 'walk' ? 13 : 9) * envelope;
  char.root.rotation.y = 0;
  char.root.position.z = 0;
  if (pose === 'lie' || pose === 'sleep') {
    char.root.rotation.y = Math.PI / 2;
    char.root.position.z = 0.75;
    char.pose({ hips: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], arm_L: [0, 0, 25], arm_R: [0, 0, -25], leg_L: [0, 0, 0], leg_R: [0, 0, 0] });
    char.setFace(pose === 'sleep' ? 'sleepy' : expression);
    return;
  }
  if (pose === 'sit') {
    char.root.position.z = -0.45;
    char.pose({ hips: [0, 0, 0], torso: [0, 0, 0], head: [Math.sin(phase * 0.5) * 2, 0, 0], arm_L: [0, 0, 22], arm_R: [0, 0, -22], leg_L: [70, 0, 0], leg_R: [70, 0, 0] });
    char.setFace(expression);
    return;
  }
  char.root.position.z = Math.abs(Math.sin(phase)) * 0.045 * envelope;
  char.pose({
    hips: [0, 0, Math.sin(phase * 0.5) * 1.2], torso: [0, Math.sin(phase * 0.5) * 1.8, 0],
    head: [Math.sin(phase * 0.7) * 3, Math.sin(phase * 0.4) * 2, 0],
    arm_L: [swing, 0, 18], arm_R: [-swing, 0, -18], leg_L: [step, 0, 0], leg_R: [-step, 0, 0],
  });
  const blink = (t + index * 0.37) % 3.8 < 0.12;
  char.setFace(blink ? 'sleepy' : expression);
}

function drawCaption(text) {
  out.clearRect(0, 0, WID, HEI);
  out.drawImage(glCanvas, 0, 0, WID, HEI);
  if (!text) return;
  out.font = '900 58px Arial, sans-serif';
  out.textAlign = 'center';
  out.textBaseline = 'middle';
  out.lineWidth = 12;
  out.strokeStyle = '#000000';
  out.fillStyle = '#ffffff';
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? current + ' ' + word : word;
    if (out.measureText(candidate).width > 900 && current) { lines.push(current); current = word; }
    else current = candidate;
  }
  if (current) lines.push(current);
  lines.forEach((line, i) => {
    const y = HEI * 0.71 + (i - (lines.length - 1) / 2) * 92;
    out.strokeText(line, WID / 2, y);
    out.fillText(line, WID / 2, y);
  });
}

window.renderFrame = (f) => {
  const t = f / shots.fps;
  const shot = activeShot(t);
  const u = clamp01((t - shot.t0) / Math.max(0.001, shot.t1 - shot.t0));
  const cam = shot.camera || {};
  const sceneInfo = shot.scene || {};
  let yaw = cam.yaw || 0, pitch = cam.pitch || 0, lens = cam.lens || 35;
  const move = cam.move || '';
  if (move === 'pushIn') lens *= 1 + 0.28 * u;
  else if (move === 'pullOut') lens *= 1 - 0.22 * u;
  else if (move === 'orbit') yaw += 0.55 * u;
  else if (move === 'craneUp') pitch += 0.28 * u;
  else if (move === 'craneDown') pitch -= 0.22 * u;
  else if (move === 'whip') yaw += 1.2 * Math.pow(u, 6);

  const visible = shot.cast || [];
  const n = visible.length;
  const interior = String(shot.set || '').includes('interior') || sceneInfo.pose === 'lie' || sceneInfo.pose === 'sleep';
  const establishing = shot.id <= 2 || /in this town/i.test(shot.caption || '') || sceneInfo.action === 'establish';
  let loc, look;
  if (interior) { loc = [-5, 0.8 + yaw * 0.5, 2.6 + pitch]; look = [-13.5, 0.8, 2.2]; }
  else if (establishing) { const dist = 30; loc = [Math.sin(yaw) * dist, -Math.cos(yaw) * dist, 7 + pitch * 3]; look = [0, 0, 1.8]; }
  else { const dist = 12 * (35 / lens) + Math.max(0, n - 1) * 2.6; loc = [Math.sin(yaw) * dist, -Math.cos(yaw) * dist, 2.8 + pitch * 3.2]; look = [0, 0, 1.8]; }
  camera.position.copy(b2t(loc));
  camera.lookAt(b2t(look));
  camera.fov = 2 * Math.atan(12 / lens) * 180 / Math.PI;
  camera.updateProjectionMatrix();

  const setName = setNodes[shot.set] ? shot.set : 'ville_entiere';
  decorNodes.forEach((node) => { if (node) node.visible = false; });
  (setNodes[setName]?.nodes || []).forEach((nodeId) => {
    const node = decorByNode.get(nodeId);
    if (node) node.visible = true;
  });

  for (const key of Object.keys(OBJECTS)) OBJECTS[key].visible = false;
  const objectName = sceneInfo.object || 'none';
  if (OBJECTS[objectName]) {
    OBJECTS[objectName].visible = true;
    if (objectName === 'bed') OBJECTS[objectName].position.set(-13, 0.8, 0);
    else if (interior) OBJECTS[objectName].position.set(-8.5, 0.8, 3.8);
    else OBJECTS[objectName].position.set(1.5, 4.2, objectName === 'clock' ? 2.6 : 0);
    if (objectName === 'clock') {
      OBJECTS.clock.userData.face.material.map = clockTexture(sceneInfo.text || '12:00');
      OBJECTS.clock.userData.face.material.needsUpdate = true;
    }
  }

  for (const name of names) cast[name].root.visible = false;
  visible.forEach((name, i) => {
    const char = cast[name];
    if (!char) return;
    char.root.visible = true;
    const spacing = interior ? 1.7 : 2.35;
    const x = (interior ? -13 : 0) + (i - (n - 1) / 2) * spacing;
    const depth = interior ? 0.8 : (i % 2) * 1.1;
    char.root.position.x = x;
    char.root.position.y = depth;
    char.root.rotation.z = interior && !['lie', 'sleep'].includes(sceneInfo.pose) ? Math.PI / 2 : 0;
    const expression = FACE_FOR[(shot.face && shot.face.expression) || 'neutral'] || 'smile';
    applyPose(char, sceneInfo.pose || 'stand', i, t, u, expression);
  });

  composer.render();
  drawCaption(shot.caption);
  return outCanvas.toDataURL('image/jpeg', 0.9);
};

await new Promise((resolve) => setTimeout(resolve, 100));
document.title = 'DONE';
