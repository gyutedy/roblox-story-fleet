import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { loadingManager } from '/roblox_shorts/three/lib.js';
import { loadTemplates, makeChar } from '/roblox_shorts/three/chars.js';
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

const TEMPLATE_FOR = {
  narrator: ['benny', { hairStyle: 'benny' }],
  grandma: ['max', { hairStyle: 'mom' }],
  gus: ['max', { hairStyle: 'max' }],
  lantern_men: ['max', { hairStyle: 'max' }],
  biscuit: ['benny', { hairStyle: 'max', noHair: true }],
};
const FACE_FOR = {
  neutral: 'smile', smile: 'smile', happy: 'happy', worried: 'nervous',
  sad: 'sad', shocked: 'shocked', danger: 'angry', angry: 'angry',
};
const names = [];
for (const shot of shots.shots) for (const name of shot.cast || []) if (!names.includes(name)) names.push(name);
const cast = {};
for (const name of names) {
  const [tpl, opts] = TEMPLATE_FOR[name] || ['benny', { hairStyle: 'benny' }];
  const char = makeChar(tpl, { name, ...opts });
  world.add(char.root);
  cast[name] = char;
}

function activeShot(t) {
  for (const shot of shots.shots) if (t >= shot.t0 && t < shot.t1) return shot;
  return shots.shots[shots.shots.length - 1];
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
  const yaw = (shot.camera && shot.camera.yaw) || 0;
  const pitch = (shot.camera && shot.camera.pitch) || 0;
  const lens = (shot.camera && shot.camera.lens) || 35;
  const dist = 8 * (35 / lens);
  const loc = [Math.sin(yaw) * dist, -Math.cos(yaw) * dist, 2.7 + pitch * 3];
  camera.position.copy(b2t(loc));
  camera.lookAt(b2t([0, 0, 1.8]));
  camera.fov = 2 * Math.atan(12 / lens) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  for (const name of names) cast[name].root.visible = false;
  (shot.cast || []).forEach((name, i) => {
    const char = cast[name];
    if (!char) return;
    char.root.visible = true;
    const n = (shot.cast || []).length;
    char.root.position.set((i - (n - 1) / 2) * 1.6, 0, 0);
    const expr = FACE_FOR[(shot.face && shot.face.expression) || 'neutral'] || 'smile';
    char.setFace(expr);
  });
  composer.render();
  drawCaption(shot.caption);
  return outCanvas.toDataURL('image/jpeg', 0.9);
};

await new Promise((resolve) => {
  if (loadingManager.itemsLoaded !== undefined && loadingManager.itemsTotal !== undefined) resolve();
  else setTimeout(resolve, 8000);
});
document.title = 'DONE';
