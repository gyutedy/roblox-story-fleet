import * as THREE from 'three';

const params = new URLSearchParams(location.search);
const sid = params.get('sid') || 'test';
const W = 1080;
const H = 1920;

const glCanvas = document.getElementById('v');
const outCanvas = document.getElementById('o');
const out = outCanvas.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9ed0ff');
scene.fog = new THREE.Fog('#9ed0ff', 20, 90);

const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 200);
const sun = new THREE.DirectionalLight('#ffffff', 2.4);
sun.position.set(8, 18, 6);
scene.add(sun);
scene.add(new THREE.HemisphereLight('#cfe8ff', '#5a6a4a', 1.4));

const MAT = {
  road: new THREE.MeshLambertMaterial({ color: '#4b5259' }),
  grass: new THREE.MeshLambertMaterial({ color: '#3f6a36' }),
  wall: new THREE.MeshLambertMaterial({ color: '#c9b08c' }),
  roof: new THREE.MeshLambertMaterial({ color: '#8d3b32' }),
  skin: new THREE.MeshLambertMaterial({ color: '#f2c7a0' }),
  shirt: new THREE.MeshLambertMaterial({ color: '#2f6fd0' }),
  pants: new THREE.MeshLambertMaterial({ color: '#24304a' }),
};

function box(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  scene.add(mesh);
  return mesh;
}

box(120, 0.2, 16, MAT.road, 0, -0.1, 0);
box(120, 0.2, 60, MAT.grass, 0, -0.12, 18);
for (let i = -4; i <= 4; i++) {
  const x = i * 13;
  box(8, 5, 8, MAT.wall, x, 2.5, 14);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 3, 4), MAT.roof);
  roof.position.set(x, 6.5, 14);
  roof.rotation.y = Math.PI / 4;
  scene.add(roof);
}

function faceTexture(expression) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f2c7a0';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#101010';
  g.fillStyle = '#101010';
  g.lineWidth = 12;
  g.lineCap = 'round';
  const eyeY = 104;
  if (expression === 'shocked' || expression === 'danger') {
    g.beginPath(); g.arc(84, eyeY, 20, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(172, eyeY, 20, 0, Math.PI * 2); g.fill();
  } else if (expression === 'sad' || expression === 'worried') {
    g.beginPath(); g.moveTo(60, eyeY); g.lineTo(108, eyeY + 8); g.stroke();
    g.beginPath(); g.moveTo(148, eyeY + 8); g.lineTo(196, eyeY); g.stroke();
  } else {
    g.beginPath(); g.arc(84, eyeY, 14, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(172, eyeY, 14, 0, Math.PI * 2); g.fill();
  }
  g.beginPath();
  if (expression === 'smile' || expression === 'happy') {
    g.arc(128, 160, 34, 0.15 * Math.PI, 0.85 * Math.PI);
  } else if (expression === 'sad' || expression === 'worried') {
    g.arc(128, 205, 34, 1.15 * Math.PI, 1.85 * Math.PI);
  } else {
    g.moveTo(100, 182); g.lineTo(156, 182);
  }
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAvatar(name) {
  const group = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1, 1.1, 0.55), MAT.shirt);
  torso.position.y = 1.55;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.9), MAT.skin);
  head.position.y = 2.5;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 0.82),
    new THREE.MeshBasicMaterial({ map: faceTexture('neutral'), transparent: true })
  );
  face.position.set(0, 2.5, 0.46);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.5), MAT.pants);
  legs.position.y = 0.5;
  group.add(torso, head, face, legs);
  group.userData.face = face;
  scene.add(group);
  return group;
}

const shots = await fetch('./shots.json').then((r) => r.json());
const names = [];
for (const shot of shots.shots) {
  for (const name of shot.cast || []) {
    if (!names.includes(name)) names.push(name);
  }
}
const avatars = {};
for (const name of names) avatars[name] = makeAvatar(name);

const EXPR = {
  neutral: 'neutral',
  smile: 'smile',
  happy: 'smile',
  worried: 'worried',
  sad: 'sad',
  shocked: 'shocked',
  danger: 'danger',
  angry: 'danger',
};

function activeShot(t) {
  for (const shot of shots.shots) {
    if (t >= shot.t0 && t < shot.t1) return shot;
  }
  return shots.shots[shots.shots.length - 1];
}

function drawCaption(text) {
  out.clearRect(0, 0, W, H);
  out.drawImage(glCanvas, 0, 0, W, H);
  if (!text) return;
  out.font = '900 78px Arial, sans-serif';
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
    const y = H * 0.71 + (i - (lines.length - 1) / 2) * 92;
    out.strokeText(line, W / 2, y);
    out.fillText(line, W / 2, y);
  });
}

window.renderFrame = (f) => {
  const t = f / shots.fps;
  const shot = activeShot(t);
  const yaw = (shot.camera && shot.camera.yaw) || 0;
  const pitch = (shot.camera && shot.camera.pitch) || 0;
  const lens = (shot.camera && shot.camera.lens) || 35;
  const dist = 7 * (35 / lens);
  camera.position.set(Math.sin(yaw) * dist, 2.6 + pitch * 4, Math.cos(yaw) * dist);
  camera.lookAt(0, 1.8, 0);
  camera.fov = 2 * Math.atan(12 / lens) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  for (const name of names) avatars[name].visible = false;
  (shot.cast || []).forEach((name, i) => {
    const avatar = avatars[name];
    if (!avatar) return;
    avatar.visible = true;
    avatar.position.set((i - ((shot.cast || []).length - 1) / 2) * 1.8, 0, 0);
    const expr = EXPR[(shot.face && shot.face.expression) || 'neutral'] || 'neutral';
    avatar.userData.face.material.map = faceTexture(expr);
    avatar.userData.face.material.needsUpdate = true;
  });
  renderer.render(scene, camera);
  drawCaption(shot.caption);
  return outCanvas.toDataURL('image/jpeg', 0.9);
};

document.title = 'DONE';
