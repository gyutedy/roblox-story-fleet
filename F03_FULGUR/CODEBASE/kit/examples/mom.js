// "In this town every mom wakes up at 6:66" - full story short, three.js, frame-exact timeline synced to the Puck voice.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { loadingManager, rng } from "../three/lib.js";
import { loadTemplates, makeChar, momOutfit } from "../three/chars.js";
import { shadingLook, gtaoSkipDecals } from "../three/look.js";
import { buildSuburb, buildClock, BH, WALL_H } from "./suburb.js";

const Q = new URLSearchParams(location.search);
const WID = +(Q.get("w") || 1080), HEI = +(Q.get("h") || 1920);
export const FPS = 30, NFRAMES = 1680;
const log = (s) => { document.getElementById("log").textContent = s; };
const D = Math.PI / 180;

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById("v");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
renderer.setPixelRatio(1); renderer.setSize(WID, HEI, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const W = new THREE.Group(); W.rotation.x = -Math.PI / 2; scene.add(W);
const b2t = (v) => new THREE.Vector3(v[0], v[2], -v[1]);
const camera = new THREE.PerspectiveCamera(40, WID / HEI, 0.05, 900); scene.add(camera);

// sky dome with mood colours
const skyU = { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(1, 0.1, 0) }, sunCol: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 c0,c1,c2,sun,sunCol; varying vec3 vP; void main(){ float h = clamp(vP.y*2.0+0.04,0.0,1.0);
    vec3 c = h<0.3 ? mix(c0,c1,h/0.3) : mix(c1,c2,(h-0.3)/0.7);
    float s = max(dot(vP, normalize(sun)),0.0); c += sunCol*(pow(s,40.0)*1.2 + pow(s,6.0)*0.25);
    gl_FragColor = vec4(c,1.0); }` }));
scene.add(sky);

// ---------------------------------------------------------------- lights
const sun = new THREE.DirectionalLight("#ffffff", 1); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight("#ffffff", "#444444", 1); scene.add(hemi);
const key = new THREE.PointLight("#ffe6cc", 0, 0, 2); key.position.set(-1.2, 0.8, 0.4); camera.add(key);
const ptl = (col, x, y, z, dist = 9) => { const l = new THREE.PointLight(col, 0, dist, 2); l.position.copy(b2t([x, y, z])); scene.add(l); return l; };
const L = {
  kitchen: ptl("#ffd9a8", -12.6, -4.5, 3.9, 10), hall: [ptl("#ffe8c8", -16, -5.2, 4.1, 7), ptl("#ffe8c8", -16, 0.4, 4.1, 7), ptl("#ffe8c8", -16, 5.6, 4.1, 7)],
  living: ptl("#ffe0b8", -12.4, 2.6, 4.0, 11), moon: new THREE.DirectionalLight("#7f9de0", 0), bedRed: ptl("#ff4a2a", -20.9, 6.4, 3.0, 9),
  lamp: ptl("#ffcf8a", -23.1, 3.6, 2.0, 6), tv: ptl("#5a7aff", -10.9, 6.0, 2.1, 6), winRed: ptl("#ff5a32", -10.6, 0.8, 3.0, 10),
};
L.moon.position.copy(b2t([-18, 30, 18])); L.moon.target.position.copy(b2t([-21, 4, 0])); scene.add(L.moon, L.moon.target);
L.moon.castShadow = true; L.moon.shadow.mapSize.set(2048, 2048); L.moon.shadow.bias = -0.0004;
const pm = new THREE.PMREMGenerator(renderer);

const MOODS = {
  dawnExt: { sky: ["#ff6a3c", "#a8325a", "#1c1238"], sunCol: "#ff7a3c", sunDir: [1, 0.25, 0.10], sun: 3.0, sunC: "#ff8a5a", hemi: ["#8a5a9a", "#3a2a30", 1.3], env: 0.45, key: 1.5, fog: ["#6a3050", 0.006] },
  dawnInt: { sky: ["#ff6a3c", "#a8325a", "#1c1238"], sunCol: "#ff7a3c", sunDir: [1, 0.25, 0.10], sun: 2.4, sunC: "#ff7a4a", hemi: ["#a06a7a", "#2a1a20", 0.9], env: 0.3, key: 2.2,
    lights: { kitchen: 7, hall: 3.2, living: 2.0, winRed: 5, bedRed: 4 } },
  night: { sky: ["#0d1430", "#080c22", "#03040c"], sunCol: "#000000", sunDir: [0.2, 1, 0.5], sun: 0, sunC: "#000", hemi: ["#5a6aa6", "#1a1a26", 1.25], env: 0.3, key: 3.0, keyC: "#dfe6ff", moon: 4.0,
    lights: { lamp: 1.4 } },
  dawnCool: { sky: ["#ff6a3c", "#a8325a", "#1c1238"], sunCol: "#ff7a3c", sunDir: [1, 0.25, 0.10], sun: 2.0, sunC: "#ff7a4a", hemi: ["#7a8ab8", "#2a1a20", 0.85], env: 0.3, key: 2.4, keyC: "#cfdcff",
    lights: { kitchen: 4, hall: 1.6, living: 0.8, winRed: 3.5 } },
  day: { sky: ["#bfe0ff", "#7ab4f0", "#2f78e0"], sunCol: "#fff0c8", sunDir: [1, 0.6, 0.8], sun: 3.2, sunC: "#fff2dc", hemi: ["#fff0da", "#a88f6c", 1.0], env: 0.5, key: 2.0,
    lights: { living: 3.0, tv: 2.0 } },
};
let curMood = null; const envCache = {};
function mood(name) {
  if (curMood === name) return; curMood = name; const m = MOODS[name];
  skyU.c0.value.set(m.sky[0]); skyU.c1.value.set(m.sky[1]); skyU.c2.value.set(m.sky[2]); skyU.sunCol.value.set(m.sunCol);
  const sd = new THREE.Vector3(...m.sunDir).normalize(); skyU.sun.value.copy(b2t([sd.x, sd.y, sd.z]));
  sun.color.set(m.sunC); sun.intensity = m.sun; sun.userData.dir = sd;
  hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2];
  key.intensity = m.key; key.color.set(m.keyC || "#ffe6cc"); L.moon.intensity = m.moon || 0;
  for (const [k, l] of Object.entries(L)) { if (k === "moon") continue; (Array.isArray(l) ? l : [l]).forEach((x) => (x.intensity = (m.lights && m.lights[k]) || 0)); }
  scene.fog = m.fog ? new THREE.FogExp2(m.fog[0], m.fog[1]) : null;
  if (!envCache[name]) { const es = new THREE.Scene(); es.add(sky.clone()); es.children[0].material = sky.material.clone(); es.children[0].material.uniforms = THREE.UniformsUtils.clone(skyU); envCache[name] = pm.fromScene(es, 0.02).texture; }
  scene.environment = envCache[name]; scene.environmentIntensity = m.env;
}

// ---------------------------------------------------------------- post
const rt = new THREE.WebGLRenderTarget(WID, HEI, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(WID, HEI);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, WID, HEI);
gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 16 }); gtao.blendIntensity = 0.85;
gtaoSkipDecals(gtao, scene); composer.addPass(gtao);
const bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0.002, maxblur: 0.006 }); composer.addPass(bokeh);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(WID, HEI), 0.16, 0.4, 1.15));
composer.addPass(new OutputPass());
const grade = new ShaderPass(shadingLook({ g: 1.24, sat: 1.06, vig: 0.32 })); composer.addPass(grade);
// fade-to-black + red flash pass
const fx = new ShaderPass({ uniforms: { tDiffuse: { value: null }, black: { value: 0 }, red: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float black, red; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse,vUv).rgb;
    c = mix(c, c*vec3(1.25,0.55,0.5)+vec3(0.08,0,0), red); gl_FragColor = vec4(c*(1.0-black),1.0); }` });
composer.addPass(fx);

// ---------------------------------------------------------------- world
const town = buildSuburb(W);
const clock = buildClock(W, town.clockPos); clock.group.rotation.z = Math.PI / 2;   // display faces +x (the bed / room)
const wallClock = buildClock(W, town.wallClockPos); wallClock.group.rotation.z = Math.PI / 2; wallClock.group.scale.setScalar(1.8);   // living room wall: 6:66 too
// doors (own meshes so they can swing)
function door(y, col, hingeSide) {
  const g = new THREE.Group(); g.position.set(-17.0, y + hingeSide * 0.88, 0); W.add(g);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.72, 3.45), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }));
  leaf.position.set(0, -hingeSide * 0.86, 1.73); leaf.castShadow = leaf.receiveShadow = true; g.add(leaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshStandardMaterial({ color: "#d6b45a", roughness: 0.3, metalness: 0.8 }));
  knob.position.set(0.1, -hingeSide * 1.5, 1.75); g.add(knob); const k2 = knob.clone(); k2.position.x = -0.1; g.add(k2);
  return g;
}
const bennyDoor = door(BH.bennyDoor, "#f4f1ea", 1); bennyDoor.rotation.z = -100 * D;     // open into his room
const momDoor = door(BH.momDoor, "#f4f1ea", -1);

// blankets (separate so the sit-up can pull the top part down)
const blanketMat = new THREE.MeshStandardMaterial({ roughness: 0.95, map: (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#ff8c3a" : "#ffb15e"; g.fillRect(i * 32, 0, 32, 256); } g.fillStyle = "rgba(255,255,255,0.5)"; for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 14, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() });
function blanket(x0, x1) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, 2.36, 0.42, 3, 0.16), blanketMat); m.position.set((x0 + x1) / 2, BH.bed.y, 1.5);
  m.castShadow = m.receiveShadow = true; W.add(m);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.38, 0.44), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }));
  edge.position.set(-(x1 - x0) / 2, 0, 0); m.add(edge); return m;
}
const blanketLegs = blanket(-21.75, -20.25), blanketChest = blanket(-22.35, -21.75);
const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.35), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }));
pillow.position.set(-23.35, BH.bed.y, 1.2); pillow.scale.z = 0.45; pillow.castShadow = true; W.add(pillow);

// ---------------------------------------------------------------- characters
const MOM_HAIRS = [[[0.25, 0.10, 0.04], [0.55, 0.28, 0.12]], [[0.04, 0.03, 0.03], [0.14, 0.11, 0.10]], [[0.55, 0.38, 0.12], [0.9, 0.72, 0.35]], [[0.35, 0.06, 0.03], [0.7, 0.16, 0.07]], [[0.18, 0.12, 0.08], [0.42, 0.3, 0.2]]];
const MOMB = [0.95, 0.55, 0.65];
let benny, bennyBed, mom, max, lawnMoms = [], kitMoms = [], pan, pancake, kpans = [], controller;
const ALL = [];
function mk(tpl, o) { const c = makeChar(tpl, o); W.add(c.root); c.root.rotation.order = "ZYX"; ALL.push(c); return c; }
// flat frying pan as a WORLD object (in W coords): handle along -y from the hand, pan beyond it; placed at the hand each frame
function panMesh() {
  const g = new THREE.Group(); W.add(g);
  const iron = new THREE.MeshStandardMaterial({ color: "#2a2a2e", roughness: 0.45, metalness: 0.6 });
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.4, 0.07), new THREE.MeshStandardMaterial({ color: "#1a1a1a", roughness: 0.6 })); h.position.set(0, -0.15, 0); g.add(h);
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.12, 24), iron); p.rotation.x = Math.PI / 2; p.position.set(0, -0.72, 0); g.add(p);
  const ck = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 20), new THREE.MeshStandardMaterial({ color: "#e8b35a", roughness: 0.8 }));
  ck.rotation.x = Math.PI / 2; ck.position.set(0, -0.72, 0.08); g.add(ck); g.userData.cake = ck;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
const _hv = new THREE.Vector3();
function holdPan(c, p, yaw, flip, minZ) {   // put the pan in the character's right hand, flat, pointing where she faces
  c.root.updateWorldMatrix(true, true);
  _hv.set(0, 0, -1.02).applyMatrix4(c.j.arm_R.matrixWorld); W.worldToLocal(_hv);
  p.visible = true; p.position.set(_hv.x, _hv.y, Math.max(_hv.z, minZ)); p.rotation.set(flip * 0.35, 0, yaw, "ZYX");
  p.userData.cake.position.z = 0.08 + flip * 1.0; p.userData.cake.rotation.y = flip * Math.PI * 2;
}
async function buildCast() {
  await loadTemplates();
  const robe = momOutfit();
  benny = mk("benny", { name: "benny" }); bennyBed = mk("benny", { name: "bennyBed" });
  mom = mk("benny", { outfit: robe, hairStyle: "mom", hair: MOM_HAIRS[0], bounce: MOMB, bounceK: 0.6, scale: 1.18, name: "mom" });
  max = mk("max", { scale: 1.08, name: "max" });
  pan = panMesh();
  controller = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.12), new THREE.MeshStandardMaterial({ color: "#222", roughness: 0.5 })); max.j.arm_R.add(controller); controller.position.set(0.3, -0.1, -0.98);
  const R = rng(9);
  const spots = [[2.2, 0.4], [4.6, -1.5], [5.2, 2.6], [6.9, -0.4], [7.6, 3.0], [8.3, -2.7], [9.0, 1.2], [3.6, 4.2]];
  spots.forEach(([x, y], i) => {
    const c = mk(i % 3 === 2 ? "max" : "benny", { outfit: robe, hairStyle: "mom", hair: MOM_HAIRS[(i + 1) % MOM_HAIRS.length], bounce: MOMB, bounceK: 0.6, scale: 1.14 + (i % 3) * 0.03, name: "lawnMom" + i });
    c.home = [x, y]; c.seed = R(0, 6); lawnMoms.push(c);
  });
  town.kitchens.forEach((k, i) => {
    const c = mk("benny", { outfit: robe, hairStyle: "mom", hair: MOM_HAIRS[(i + 2) % MOM_HAIRS.length], bounce: MOMB, bounceK: 0.6, scale: 1.15, name: "kitMom" + i });
    c.k = k; kpans.push(panMesh()); kitMoms.push(c);
  });
}

// ---------------------------------------------------------------- animation helpers
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const ramp = (t, a, b) => sm((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const yawTo = (dx, dy) => Math.atan2(dx, -dy);
function addR(...rs) { const o = {}; for (const r of rs) for (const [k, v] of Object.entries(r)) { o[k] = o[k] ? [o[k][0] + v[0], o[k][1] + v[1], o[k][2] + v[2]] : [...v]; } return o; }
function mixR(a, b, k) { const o = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[n] || [0, 0, 0], y = b[n] || [0, 0, 0]; o[n] = [lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k)]; } return o; }
// always-alive idle: breathing, weight shift, small head drift, arms hanging slightly out
function idle(t, s = 0, k = 1) {
  const b = Math.sin(t * 1.7 + s), w = Math.sin(t * 0.55 + s * 1.7);
  return { torso: [1.6 * b * k, 0, 1.4 * w * k], head: [1.4 * Math.sin(t * 0.9 + s) * k, 3 * Math.sin(t * 0.4 + s * 2) * k, 1.2 * w * k],
    arm_L: [1.5 * b * k, 0, -5 - 1.2 * b * k], arm_R: [-1.5 * b * k, 0, 5 + 1.2 * b * k], leg_L: [0, 0, -1 * w * k], leg_R: [0, 0, -1 * w * k] };
}
// walk/run cycle from travelled distance (no foot sliding: phase = distance / stride)
function gait(dist, speed, run = false) {
  const amp = clamp(speed / (run ? 5 : 2.2)), ph = dist / (run ? 2.6 : 1.9) * Math.PI * 2, s = Math.sin(ph);
  const A = run ? 62 : 38, B = run ? 70 : 40;
  return { r: { leg_L: [-A * s * amp, 0, 0], leg_R: [A * s * amp, 0, 0], arm_L: [B * s * amp, 0, -6], arm_R: [-B * s * amp, 0, 6], torso: [(run ? 16 : 4) * amp, 0, 3 * s * amp], head: [(run ? -10 : -2) * amp, 0, 0] },
    z: (run ? 0.14 : 0.06) * Math.abs(Math.cos(ph)) * amp };
}
// path following with eased speed (keys: [t, x, y]); returns pos, yaw toward motion, distance, speed
function path(keys, t) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = sm((t - a[0]) / (b[0] - a[0]));
  const x = lerp(a[1], b[1], k), y = lerp(a[2], b[2], k);
  let dist = 0; for (let j = 0; j < i; j++) dist += Math.hypot(keys[j + 1][1] - keys[j][1], keys[j + 1][2] - keys[j][2]);
  dist += Math.hypot(b[1] - a[1], b[2] - a[2]) * k;
  const e = 1 / FPS, k2 = sm((t + e - a[0]) / (b[0] - a[0])), sp = Math.hypot(lerp(a[1], b[1], k2) - x, lerp(a[2], b[2], k2) - y) / e;
  return { x, y, dist, speed: t >= a[0] && t <= b[0] ? sp : 0, yaw: yawTo(b[1] - a[1], b[2] - a[2]) };
}
function place(c, x, y, z, yaw, rots, face) {
  c.root.visible = true; c.root.position.set(x, y, z); c.root.rotation.set(0, 0, yaw);
  c.pose(rots); if (face) c.setFace(face);
}
function lie(c, x, y, rots, face) {     // lying on the bed, head toward -x
  c.root.visible = true; c.root.position.set(x, y, BH.bed.top + 0.29); c.root.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  c.pose(rots); if (face) c.setFace(face);
}

// ---------------------------------------------------------------- shots (times in seconds; voice starts at 0.4)
// each: [name, start, end, mood, cameraKeys [[t, loc, look, lens, fstop]]]   (v2: every fix from check/REPORT)
const SH = [
  ["A_town", 0.0, 3.6, "dawnExt", [[0, [-1.5, -30, 9], [3, 30, 5.5], 24, 8], [3.6, [3.0, 33, 6.4], [5.5, 58, 9.2], 30, 8]]],
  ["B_clock", 3.6, 7.0, "night", [[3.6, [-21.5, 3.0, 1.75], [-23.3, 3.1, 1.45], 32, 2.8], [7.0, [-21.65, 3.02, 1.71], [-23.3, 3.1, 1.45], 33, 2.8]]],
  ["C_kitchen", 7.0, 9.7, "dawnInt", [[7.0, [-14.5, -3.6, 4.35], [-12.5, -6.0, 1.8], 22, 4], [9.7, [-14.45, -3.6, 4.2], [-12.1, -5.2, 2.5], 26, 4]]],
  ["D_win1", 9.7, 10.4, "dawnExt", [[9.7, [4.6, -20.0, 3.2], [11, -19.4, 2.8], 30, 6], [10.4, [4.6, -19.4, 3.2], [11, -19.4, 2.8], 31, 6]]],
  ["D_win2", 10.4, 11.25, "dawnExt", [[10.4, [4.6, -4.0, 3.2], [11, -3.4, 2.8], 30, 6], [11.25, [4.6, -3.3, 3.2], [11, -3.4, 2.8], 31, 6]]],
  ["D_win3", 11.25, 12.2, "dawnExt", [[11.25, [4.6, 12.0, 3.2], [11, 12.6, 2.8], 30, 6], [12.2, [4.6, 12.7, 3.2], [11, 12.6, 2.8], 32, 6]]],
  ["E_asleep", 12.2, 16.9, "night", [[12.2, [-20.7, 3.4, 3.7], [-22.85, 5.25, 1.6], 32, 3], [16.9, [-21.1, 3.6, 3.55], [-22.85, 5.25, 1.6], 36, 3]]],
  ["F_max", 16.9, 19.1, "day", [[16.9, [-11.0, 0.5, 2.55], [-13.9, 2.5, 2.5], 26, 3], [19.1, [-11.3, 0.8, 2.5], [-13.9, 2.5, 2.5], 29, 3]]],
  ["G_sitsup", 19.1, 23.9, "night", [[19.1, [-18.9, 2.9, 3.5], [-22.3, 5.25, 2.0], 26, 3], [23.9, [-19.4, 3.1, 3.3], [-21.9, 5.25, 2.7], 30, 3]]],
  ["H_flip", 23.9, 27.6, "night", [[23.9, [-21.5, 3.0, 1.75], [-23.3, 3.1, 1.45], 32, 2.6], [27.6, [-21.7, 3.02, 1.7], [-23.3, 3.1, 1.45], 33, 2.6]]],
  ["I_hall", 27.6, 30.8, "dawnInt", [[27.6, [-15.3, 6.7, 2.7], [-17.4, -1.0, 2.1], 28, 4], [30.8, [-15.35, 6.9, 2.6], [-17.0, 2.5, 2.3], 30, 4]]],
  ["J_momface", 30.8, 32.4, "dawnInt", [[30.8, [-15.8, 6.8, 2.6], [-15.8, 4.0, 2.38], 32, 2.6], [32.4, [-15.8, 6.85, 2.58], [-15.8, 5.0, 2.4], 36, 2.6]]],
  ["K_window", 32.4, 34.0, "dawnInt", [[32.4, [-13.4, -0.6, 3.0], [-8, 1.4, 2.6], 24, 5], [34.0, [-12.9, -0.4, 2.95], [-8, 1.4, 2.6], 26, 5]]],
  ["L_lawns", 34.0, 38.3, "dawnExt", [[34.0, [-10.6, 0.8, 2.95], [8, 0.9, 3.6], 26, 8], [38.3, [-10.4, 0.8, 2.92], [8, 0.9, 3.0], 30, 8]]],
  ["M_turn", 38.3, 41.4, "dawnExt", [[38.3, [-10.4, 0.8, 2.92], [8, 0.9, 3.0], 30, 8], [40.5, [-10.35, 0.8, 2.92], [7.0, 0.9, 2.5], 30, 8], [41.4, [-10.25, 0.8, 2.88], [6.6, 1.6, 2.45], 50, 8]]],
  ["N_shock", 41.4, 43.3, "dawnCool", [[41.4, [-7.4, 0.85, 2.65], [-11.05, 0.9, 2.45], 34, 2.6], [43.3, [-7.6, 0.85, 2.65], [-11.05, 0.9, 2.45], 38, 2.6]]],
  ["O_hand", 43.3, 47.6, "dawnCool", [[43.3, [-7.6, 0.9, 2.8], [-11.5, 1.3, 2.55], 30, 3.4], [47.6, [-7.9, 0.95, 2.78], [-11.5, 1.3, 2.6], 34, 3.4]]],
  ["P_run", 47.6, 48.95, "dawnInt", [[47.6, [-16.0, -0.6, 1.9], [-16.0, 5.0, 2.2], 24, 5], [48.95, [-16.05, -0.4, 1.9], [-16.2, 3.8, 2.1], 26, 5]]],
  ["Q_face", 48.95, 50.6, "dawnInt", [[48.95, [-19.6, 2.6, 2.75], [-17.6, 3.05, 2.4], 30, 3], [50.6, [-19.4, 2.65, 2.72], [-17.6, 3.05, 2.4], 34, 3]]],
  ["Q_reveal", 50.6, 53.0, "dawnInt", [[50.6, [-17.3, 2.35, 4.2], [-22.7, 5.25, 1.6], 30, 4], [53.0, [-19.9, 3.6, 4.2], [-22.8, 5.25, 1.5], 36, 4]]],
  ["R_end", 53.0, 56.0, "dawnInt", [[53.0, [-21.1, 5.25, 3.95], [-22.85, 5.25, 1.45], 40, 2.6], [56.0, [-21.5, 5.25, 3.75], [-22.85, 5.25, 1.45], 50, 2.6]]],
];
function camAt(sh, t) {
  const ks = sh[4]; let i = 0; while (i < ks.length - 2 && t > ks[i + 1][0]) i++;
  const a = ks[i], b = ks[i + 1], k = sm((t - a[0]) / (b[0] - a[0]));
  const v = (p, q) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
  return { loc: v(a[1], b[1]), look: v(a[2], b[2]), lens: lerp(a[3], b[3], k), fstop: lerp(a[4], b[4], k) };
}

// ---------------------------------------------------------------- per-frame state
function hideAll() { for (const c of ALL) c.root.visible = false; pan.visible = false; kpans.forEach((p) => (p.visible = false)); controller.visible = false; }
function clockText(t) {
  if (t < 12) return "6:66"; if (t < 23.9) return "3:12"; if (t < 24.3) return "6:63";
  if (t < 25.0) return "6:64"; if (t < 25.9) return "6:65"; return "6:66";
}
function kitchenMoms(t) {     // every mom cooking in perfect sync; pan kept low over the counter, inside the house
  kitMoms.forEach((c, i) => {
    const st = Math.sin(t * 5.0), flip = Math.max(0, Math.sin(((t * 0.8) % 1) * Math.PI)) ** 4;
    const r = addR(idle(t, 1.0, 0.3), { arm_R: [-74 + 9 * st - 14 * flip, 0, 4], arm_L: [-48 + 8 * Math.sin(t * 5 + 1.5), 0, -12], torso: [6, 0, 2 * st], head: [4, 0, 3 * st] });
    place(c, c.k.x, c.k.y + 0.65, 0, yawTo(c.k.face, 0), r, "smile");
    holdPan(c, kpans[i], yawTo(0, 1), flip, 2.0);
  });
}
function lawnMomsAt(t) {
  const turn = ramp(t, 40.36, 40.85), settle = ramp(t, 40.85, 41.3);
  lawnMoms.forEach((c, i) => {
    const [x, y] = c.home, faceOut = yawTo(1, 0) + (i % 2 ? 0.15 : -0.12), toBenny = yawTo(-10.6 - x, 0.8 - y);
    let d = toBenny - faceOut; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const yaw = faceOut + d * (turn + 0.06 * Math.sin(settle * Math.PI) * (turn > 0.99 ? 1 : 0));
    // heads tilted up at the sky (staggered), all snap level at once on "all at once"
    const upIn = ramp(t, 34.2 + i * 0.12, 35.0 + i * 0.12), headsDown = ramp(t, 38.5, 38.75);
    const up = -62 * upIn * (1 - headsDown);
    const sway = Math.sin(t * 0.9 + c.seed) * 3 * (1 - turn);
    const r = addR(idle(t, c.seed, 0.4), { head: [up, 0, 4 * Math.sin(c.seed) + sway], torso: [-8 * upIn * (1 - headsDown), 0, sway * 0.5], arm_L: [2 * Math.sin(t + c.seed), 0, 1], arm_R: [-2 * Math.sin(t + c.seed), 0, -1] });
    place(c, x, y, 0, yaw, r, t > 40.6 ? "silly" : "smile");
  });
}

function setFrame(f) {
  const t = f / FPS; const sh = SH.find((s) => t >= s[1] && t < s[2]) || SH[SH.length - 1];
  hideAll(); mood(sh[3]);
  fx.uniforms.black.value = 0; fx.uniforms.red.value = 0;
  clock.set(clockText(t)); wallClock.set("6:66"); wallClock.group.visible = curMood !== "day"; clock.glow.intensity = t > 23 && t < 28 ? 1.2 + (t > 25.9 ? 2.0 * ramp(t, 25.9, 26.4) : 0) : (curMood === "night" ? 0.9 : 0.5);
  momDoor.rotation.z = (95 * D) * ramp(t, 27.9, 28.5) * (t > 27 ? 1 : 0);
  // blankets: chest part slides down the bed when he sits up (no pop); slow breathing under the covers
  const sit = sh[0] === "G_sitsup" ? ramp(t, 19.8, 20.6) : 0;
  blanketChest.position.x = -22.05 + 0.55 * sit; blanketChest.scale.z = (1 - 0.45 * sit) * (1 + 0.035 * Math.sin(t * 1.7)); blanketChest.visible = true;
  const name = sh[0];

  if (name === "A_town" || name.startsWith("D_win")) { kitchenMoms(t); }
  if (name === "B_clock" || name === "H_flip" || name === "E_asleep") {
    lie(benny, -20.55, BH.bed.y, addR(idle(t, 0, 0.25), { head: [6, -28, 0], arm_L: [0, 0, -8], arm_R: [0, 0, 8] }), "sleepy");
  }
  if (name === "C_kitchen") {
    // flip a pancake twice (it arcs up out of the pan), then ONLY the head turns to the camera: frozen smile
    const flip = (u) => { const p = (t - u) / 0.7; return p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0; };
    const fl = Math.max(flip(7.5), flip(8.6)), look = ramp(t, 8.9, 9.4);
    const r = addR(idle(t, 2, 0.6 * (1 - look)), { arm_R: [-72 - 12 * fl, 0, 4], arm_L: [-35, 0, -14], torso: [6, -24 * look, 0], head: [6 * (1 - look), -88 * look, 0] });
    place(mom, -11.85, -4.45, 0, 0, r, "smile");
    holdPan(mom, pan, 0, fl, 1.85);
  }
  if (name === "F_max") {
    // Max on the couch with a controller: turns to the camera (his right), smug, shrugs on "weird mom thing"
    const look = ramp(t, 17.2, 17.55), shrug = ramp(t, 18.05, 18.3) * (1 - ramp(t, 18.75, 19.05));
    const r = addR(idle(t, 3, 0.5), { leg_L: [-88, 0, -3], leg_R: [-88, 0, 3], arm_R: [-50 + 18 * shrug, 0, 8 + 38 * shrug], arm_L: [-48 + 18 * shrug, 0, -8 - 38 * shrug],
      torso: [-4, -10 * look, 0], head: [-4 + 6 * shrug, -42 * look, -10 * shrug] });
    place(max, -14.0, BH.couch.y, -0.08, yawTo(1, 0), r, "smug"); controller.visible = true;
  }
  if (name === "G_sitsup") {
    // small tuck -> push up and sit -> look at the clock -> squint -> look to the door, determined
    const antic = 0;
    const toClock = ramp(t, 20.9, 21.25) * (1 - ramp(t, 21.9, 22.3)), toDoor = ramp(t, 22.0, 22.5);
    const r = addR(idle(t, 0, 0.6 * sit), { torso: [90 * sit + 4 * antic, 0, 0], head: [-6 * sit + 10 * toClock, -62 * toClock - 28 * toDoor, 0], arm_L: [-8 * sit, 0, -16], arm_R: [-8 * sit, 0, 16] });
    r.torso[1] += -18 * toClock;
    lie(benny, -20.55, BH.bed.y, r, t < 19.8 ? "sleepy" : t < 21.85 ? "nervous" : t < 21.95 ? "gritted" : "angry");
  }
  if (name === "I_hall") {
    // Benny peeks out of his door (facing the hallway); Mom's door swings open; she walks out humming and passes him
    const toDoor = ramp(t, 27.95, 28.35), follow = ramp(t, 29.4, 30.6);
    place(benny, -17.5, BH.bennyDoor - 0.25, 0, yawTo(1, 0.8), addR(idle(t, 0, 0.8), { torso: [4, 0, -6], head: [4, -45 * toDoor * (1 - follow) + 15 * follow, 0] }), t > 28.4 ? "scared" : "nervous");
    const P = path([[28.55, -18.6, BH.momDoor], [29.1, -16.3, BH.momDoor + 0.5], [29.35, -15.95, BH.momDoor + 1.3], [30.9, -15.9, 4.0]], t);
    const g = gait(P.dist, P.speed);
    const yaw = t < 29.1 ? yawTo(1, 0) : t < 29.4 ? lerp(yawTo(1, 0), yawTo(0, 1), ramp(t, 29.1, 29.4)) : yawTo(0, 1);
    if (t > 28.5) place(mom, P.x, P.y, g.z, yaw, addR(g.r, idle(t, 4, 0.3), { head: [0, 0, 3 * Math.sin(t * 2.2)] }), "smile");
  }
  if (name === "J_momface") {
    const P = path([[30.8, -15.9, 4.0], [32.6, -15.9, 5.45]], t), g = gait(P.dist, P.speed);
    place(mom, P.x, P.y, g.z, yawTo(0, 1), addR(g.r, { head: [-2, 0, 2.5 * Math.sin(t * 2.2)] }), "smile");
  }
  if (name === "K_window" || name === "L_lawns" || name === "M_turn" || name === "N_shock" || name === "O_hand") {
    lawnMomsAt(t);
    let r = idle(t, 0, 0.7), face = "nervous";
    if (name === "M_turn") face = t > 40.6 ? "scared" : "nervous";
    if (name === "N_shock") { face = t > 41.9 ? "shocked" : "scared"; r = addR(r, { torso: [-6 * ramp(t, 41.9, 42.1), 0, 0], head: [-6 * ramp(t, 41.9, 42.1), 0, 0] }); }
    if (name === "O_hand") {
      const shiver = t > 43.9 ? Math.sin(t * 40) * 1.2 * (1 - ramp(t, 44.4, 45)) : 0;
      const hy = 45 * ramp(t, 44.35, 45.2); face = t > 45.95 ? "shocked" : "scared";
      r = addR(r, { torso: [0, 0, shiver], head: [5 * ramp(t, 45.7, 46.0), hy, 0], arm_L: [0, 0, -2], arm_R: [0, 0, 2] });
    }
    place(benny, -11.05, 0.8, 0, yawTo(1, 0), r, face);
    if (name === "N_shock" || name === "O_hand") {
      // Mom comes out of the dark behind him (soft focus), stops behind his LEFT shoulder (camera-right), hand lands, whisper, smile -> evil
      const P = path([[41.9, -15.0, 5.4], [43.0, -13.2, 2.8], [43.6, -12.4, 1.95]], t), g = gait(P.dist, P.speed);
      const reach = ramp(t, 43.6, 44.0), lean = ramp(t, 45.2, 45.6);
      const r2 = addR(g.r, idle(t, 4, 0.2), { arm_R: [-80 * reach, 0, 0], torso: [6 * lean, 0, 0], head: [-6, -22 * lean, 0] });
      if (t > 41.9) place(mom, P.x, P.y, g.z, t < 43.55 ? P.yaw : yawTo(1, 0.25), r2, t > 45.95 ? "evil" : "smile");
      fx.uniforms.red.value = name === "O_hand" ? 0.55 * ramp(t, 45.9, 46.15) : 0;
    }
  }
  if (name === "P_run") {
    const P = path([[47.6, -16.0, 6.4], [48.9, -16.0, 3.6], [49.2, -16.4, 3.1]], t), g = gait(P.dist, P.speed * 2.2, true);
    place(benny, P.x, P.y, g.z, t < 48.95 ? yawTo(0, -1) : yawTo(-1, 0), addR(g.r, { head: [-4, 0, 0] }), "scared");
  }
  if (name === "Q_face" || name === "Q_reveal" || name === "R_end") {
    lie(bennyBed, -20.55, BH.bed.y, addR(idle(t, 7, 0.2), { head: [6, name === "R_end" ? 0 : -30, 0], arm_L: [0, 0, -8], arm_R: [0, 0, 8] }), name === "R_end" && t > 54.45 ? "evil" : "sleepy");
    if (name !== "R_end") {
      const stop = ramp(t, 49.2, 49.55);
      place(benny, -17.55 - 0.4 * stop, 3.05, 0, yawTo(-1, 0.1), addR(idle(t, 0, 1), { torso: [-8 * stop, 0, 0], head: [-6 * stop, 0, 0], arm_L: [-15 * stop, 0, -20 * stop], arm_R: [-15 * stop, 0, 20 * stop] }), "shocked");
    }
    if (name === "R_end") {
      const j = t > 54.45 && t < 54.7 ? (t - 54.45) * 4 : 0;                 // jolt on the reveal
      fx.uniforms.red.value = t > 54.45 && t < 54.62 ? 0.95 : 0.4 * ramp(t, 54.45, 54.6); fx.uniforms.black.value = t > 55.35 ? 1 : 0;
      clock.glow.intensity = 3;
      sh._jolt = j;
    }
  }
  // camera
  const c = camAt(sh, t); let loc = c.loc.slice();
  const hand = (name === "M_turn" || name === "O_hand" || name === "P_run" || name === "R_end") ? 1 : 0.4;   // subtle handheld drift
  loc[0] += 0.012 * hand * Math.sin(t * 1.3); loc[1] += 0.012 * hand * Math.sin(t * 1.7 + 1); loc[2] += 0.01 * hand * Math.sin(t * 2.1 + 2);
  if (name === "R_end" && sh._jolt) loc[2] += 0.05 * Math.sin(sh._jolt * 30) * (1 - sh._jolt);
  if (name === "H_flip" && t > 25.9 && t < 26.3) loc[1] += 0.01 * Math.sin(t * 90);
  if (Q.get("cam")) { const v = Q.get("cam").split(",").map(Number); loc = v.slice(0, 3); c.look = v.slice(3, 6); c.lens = v[6] || c.lens; }
  camera.position.copy(b2t(loc)); camera.lookAt(b2t(c.look));
  camera.fov = 2 * Math.atan(12 / c.lens) * 180 / Math.PI; camera.updateProjectionMatrix();
  const fd = new THREE.Vector3(...c.look).distanceTo(new THREE.Vector3(...loc));
  bokeh.uniforms.focus.value = fd; bokeh.uniforms.aperture.value = 0.0006 * Math.pow(2.8 / c.fstop, 2) * (WID / 1080); bokeh.uniforms.maxblur.value = 0.008;
  // sun shadow box follows the look target
  const lt = b2t(c.look), sd = sun.userData.dir || new THREE.Vector3(1, 0.3, 0.3);
  sun.target.position.copy(lt); sun.position.copy(lt).add(b2t([sd.x * 60, sd.y * 60, sd.z * 60 + 10]));
  const sc = sun.shadow.camera; sc.left = sc.bottom = -26; sc.right = sc.top = 26; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
  W.updateMatrixWorld(true);
  return { shot: name, t };
}

// ---------------------------------------------------------------- run
async function save(name, dir) {
  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  await fetch(`/save?dir=${dir}&name=${name}`, { method: "POST", body: blob });
}
window.renderFrame = async (f, name, dir = "stills") => { const st = setFrame(f); composer.render(); if (name) await save(name, dir); return st; };
await buildCast(); window.DBG = { pan, kpans, mom, W, THREE };
await new Promise((r) => { if (loadingManager.itemsLoaded >= loadingManager.itemsTotal) r(); loadingManager.onLoad = r; setTimeout(r, 8000); });
// warm-up (compile shaders for every mood)
for (const f of [0, 150, 240, 520, 900, 1200, 1500]) { setFrame(f); composer.render(); }
const dirQ = Q.get("dir") || "frames";
if (Q.has("f")) {
  const st = await window.renderFrame(+Q.get("f"), Q.get("save") ? `${Q.get("save")}.png` : null, Q.get("dir") || "stills");
  log(`frame ${Q.get("f")} ${st.shot}`); document.title = "DONE";
} else if (Q.has("list")) {
  for (const f of Q.get("list").split(",").map(Number)) { await window.renderFrame(f, `f_${String(f).padStart(4, "0")}.png`, dirQ); log(`frame ${f}`); }
  await fetch(`/save?dir=${dirQ}&name=done_list.txt`, { method: "POST", body: "ok" }); document.title = "DONE";
} else if (Q.has("from")) {
  const a = +Q.get("from"), b = +Q.get("to"), step = +(Q.get("step") || 1);
  for (let f = a; f <= b; f += step) { await window.renderFrame(f, `f_${String(f).padStart(4, "0")}.png`, dirQ); log(`frame ${f}`); }
  await fetch(`/save?dir=${dirQ}&name=done_${a}_${b}.txt`, { method: "POST", body: "ok" }); document.title = "DONE";
} else { setFrame(0); composer.render(); document.title = "DONE"; }
