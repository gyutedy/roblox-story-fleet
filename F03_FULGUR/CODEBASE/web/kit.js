import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { loadingManager } from '/roblox_shorts/three/lib.js';
import { loadTemplates, makeChar, crowdOutfits, momOutfit } from '/roblox_shorts/three/chars.js';
import { shadingLook } from '/roblox_shorts/three/look.js';
import { buildSuburb } from '/roblox_shorts/examples/suburb.js';

const WID = 1080;
const HEI = 1920;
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
scene.add(sun);
scene.add(new THREE.HemisphereLight('#dcecff', '#6b7a55', 1.5));

const camera = new THREE.PerspectiveCamera(42, WID / HEI, 0.1, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass(shadingLook({ g: 1.18, sat: 1.05, vig: 0.28 })));

const shots = await fetch('./shots.json').then((r) => r.json());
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

function activeShot(t) {
  for (const shot of shots.shots) if (t >= shot.t0 && t < shot.t1) return shot;
  return shots.shots[shots.shots.length - 1];
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function act(char, index, t, expression) {
  const phase = t * 2.6 + index * 1.7;
  const sway = Math.sin(phase) * 3.2;
  char.pose({
    hips: [0, 0, Math.sin(phase * 0.5) * 1.5],
    torso: [0, sway * 0.5, 0],
    head: [Math.sin(phase * 0.8) * 4, sway * 0.6, Math.sin(phase * 0.4) * 2],
    arm_L: [Math.sin(phase * 1.4) * 8 - 4, 0, 18],
    arm_R: [-Math.sin(phase * 1.4) * 8 + 4, 0, -18],
    leg_L: [Math.sin(phase * 1.2) * 6, 0, 0],
    leg_R: [-Math.sin(phase * 1.2) * 6, 0, 0],
  });
  const blink = (t + index * 0.37) % 3.8 < 0.12;
  char.setFace(blink ? 'sleepy' : expression);
}

function drawCaption(text) {
  out.clearRect(0, 0, WID, HEI);
  out.drawImage(glCanvas, 0, 0, WID, HEI);
  if (!text) return;
  out.font = '900 82px Arial, sans-serif';
  out.textAlign = 'center';
  out.textBaseline = 'middle';
  out.lineWidth = 18;
  out.strokeStyle = '#000000';
  out.fillStyle = '#ffffff';
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? current + ' ' + word : word;
    if (out.measureText(candidate).width > 900 && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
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
  let yaw = cam.yaw || 0;
  let pitch = cam.pitch || 0;
  let lens = cam.lens || 35;
  const move = cam.move || '';
  if (move === 'pushIn') lens *= 1 + 0.28 * u;
  else if (move === 'pullOut') lens *= 1 - 0.22 * u;
  else if (move === 'orbit') yaw += 0.55 * u;
  else if (move === 'craneUp') pitch += 0.28 * u;
  else if (move === 'craneDown') pitch -= 0.22 * u;
  else if (move === 'whip') yaw += 1.2 * Math.pow(u, 6);
  const visible = shot.cast || [];
  const n = visible.length;
  const spacing = 2.35;
  const dist = 12 * (35 / lens) + Math.max(0, n - 1) * 2.6;
  const loc = [Math.sin(yaw) * dist, -Math.cos(yaw) * dist, 2.8 + pitch * 3.2];
  const look = [0, 0, 1.8];
  camera.position.copy(b2t(loc));
  camera.lookAt(b2t(look));
  camera.fov = 2 * Math.atan(12 / lens) * 180 / Math.PI;
  camera.updateProjectionMatrix();

  for (const name of names) cast[name].root.visible = false;
  visible.forEach((name, i) => {
    const char = cast[name];
    if (!char) return;
    char.root.visible = true;
    const x = (i - (n - 1) / 2) * spacing;
    const depth = (i % 2) * 1.1;
    char.root.position.set(x, depth, 0);
    const expression = FACE_FOR[(shot.face && shot.face.expression) || 'neutral'] || 'smile';
    act(char, i, t, expression);
  });

  composer.render();
  drawCaption(shot.caption);
  return outCanvas.toDataURL('image/jpeg', 0.9);
};

await new Promise((resolve) => setTimeout(resolve, 100));
document.title = 'DONE';
