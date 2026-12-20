import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { loadTemplates, makeChar, crowdOutfits, momOutfit } from '/kit/three/chars.js';
import { shadingLook } from '/kit/three/look.js';
import { buildSuburb } from '/kit/examples/suburb.js';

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
// mots réels (start/end) pour les captions : produit par ops/render.py depuis voice_<sid>.json
const words = await fetch('./words.json').then((r) => r.json()).then((d) => d.words || []).catch(() => []);
await loadTemplates();
buildSuburb(world);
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
  // robuste aux bornes flottantes : dernier plan commencé, et respect de t1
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

const CAPTION_FONT = '900 58px Arial, sans-serif';
const CAPTION_ACTIVE = '#ffd34d';

function drawCaption(shot, t) {
  out.clearRect(0, 0, WID, HEI);
  out.drawImage(glCanvas, 0, 0, WID, HEI);
  const shotWordList = shotWords(shot);
  if (!shotWordList.length) return;
  // fenêtre de 3 mots alignée, mot actif coloré d'après les temps réels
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
    const isActive = start + i === active;
    out.fillStyle = isActive ? CAPTION_ACTIVE : '#ffffff';
    out.strokeText(w.text, cursor, y);
    out.fillText(w.text, cursor, y);
    cursor += widths[i] + space;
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
  drawCaption(shot, t);
  return outCanvas.toDataURL('image/jpeg', 0.9);
};

await new Promise((resolve) => setTimeout(resolve, 100));
document.title = 'DONE';
