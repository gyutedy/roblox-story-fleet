// character check: the SAME studio, camera and pose as build_char.py's hero.png, to compare Benny/Max 1:1 with Blender
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { loadTemplates, makeChar, momOutfit } from "./chars.js";
import { shadingLook, gtaoSkipDecals } from "./look.js";

const Q = new URLSearchParams(location.search);
const who = Q.get("who") || "benny", view = Q.get("view") || "hero";
const RES = view === "hero" ? [1080, 1350] : [600, 600];
const canvas = document.getElementById("v");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(RES[0], RES[1], false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
const W = new THREE.Group(); W.rotation.x = -Math.PI / 2; scene.add(W);
const k = +(Q.get("k") || 1);
// world: uniform (0.78,0.82,0.88) x 0.45
const envScene = new THREE.Scene(); envScene.background = new THREE.Color(0.78 * 0.45, 0.82 * 0.45, 0.88 * 0.45);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene).texture;
scene.background = envScene.background.clone();

// cyclorama
const cg = new THREE.PlaneGeometry(30, 30, 60, 60); const p = cg.attributes.position;
for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 6; p.setY(i, y); if (y > 2) p.setZ(i, (y - 2) ** 2 * 0.25); }
cg.computeVertexNormals();
const cyc = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.72, 0.78, 0.86), roughness: 0.9 }));
cyc.receiveShadow = true; W.add(cyc);

// blender area lights (W, size) -> RectAreaLight radiance ~ P / (pi * A)
function area(loc, P, s, col, tgt = [0, 0, 1.3], shadow = false) {
  const L = new THREE.RectAreaLight(new THREE.Color(...col), (P / (Math.PI * s * s)) * k, s, s);
  L.position.set(...loc); W.add(L);
  const t = new THREE.Vector3(...tgt); W.updateMatrixWorld(); L.lookAt(W.localToWorld(t.clone()));
  if (shadow) { // soft shadow helper (spot, low intensity just for the contact shadow)
    const sp = new THREE.SpotLight(0xffffff, 0, 0, 0.6, 1); sp.position.set(...loc); sp.castShadow = true; W.add(sp);
  }
  return L;
}
area([-2.6, -3.2, 3.6], 260, 2.2, [1.0, 0.95, 0.88]);
area([3.0, -2.6, 1.8], 110, 3.0, [0.85, 0.9, 1.0]);
area([1.2, 2.6, 3.2], 260, 1.5, [1.0, 0.98, 0.95]);

const camera = new THREE.PerspectiveCamera(50, RES[0] / RES[1], 0.05, 200);
function aim(loc, tgt, lens) {
  const fit = RES[1] >= RES[0] ? "v" : "h";
  const half = Math.atan(18 / lens);
  camera.fov = fit === "v" ? half * 2 * 180 / Math.PI : 2 * Math.atan(Math.tan(half) * RES[1] / RES[0]) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  const b = (v) => new THREE.Vector3(v[0], v[2], -v[1]);
  camera.position.copy(b(loc)); camera.lookAt(b(tgt));
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(RES[0], RES[1], { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, RES[0], RES[1]); gtao.updateGtaoMaterial({ radius: 0.3, distanceExponent: 1.4, thickness: 1, scale: 1, samples: 16 }); gtao.blendIntensity = 0.6;
gtaoSkipDecals(gtao, scene); composer.addPass(gtao);
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass(shadingLook()));

await loadTemplates();
const c = makeChar(who, Q.get("outfit") === "mom" ? { outfit: momOutfit(), hair: [[0.25, 0.1, 0.04], [0.55, 0.28, 0.12]], hairStyle: "mom" } : {});
W.add(c.root);
const HZ = 2.0 + 0.3; // head centre approx
if (view === "hero") {
  c.pose(Q.get("pose") ? JSON.parse(Q.get("pose")) : { arm_R: [-12, 0, 150], arm_L: [0, 0, -8], head: [0, 6, -10], leg_L: [-6, 0, 0], leg_R: [6, 0, 0] });
  c.setFace(Q.get("face") || "happy");
  aim([-1.9, -4.4, 1.85], [0, 0, 1.4], 42);
} else {
  c.pose({}); c.setFace(Q.get("face") || "smile");
  aim([-0.55, -1.75, HZ + 0.05], [0, 0, HZ - 0.02], 50);
}
// contact shadow under the feet (Blender's area lights give a soft one)
const sh = new THREE.DirectionalLight(0xffffff, 0); sh.castShadow = true; sh.position.set(-2.6, 3.6, 3.2); scene.add(sh);
await new Promise((r) => setTimeout(r, 400));
composer.render();
if (Q.get("save")) {
  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  await fetch(`/save?dir=stills&name=${Q.get("save")}.png`, { method: "POST", body: blob });
}
document.title = "DONE"; document.getElementById("log").textContent = "done";
