// The 3D game room. Camera and TV positions were solved from a reference photo,
// so keep CAM, SCREEN and the TV measurements together if you move things.
// Units are metres; the shelf top is y = 0 and the main TV faces +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { createScreens } from './screens.js';

const DEG = Math.PI / 180;
const CAM = { pos: new THREE.Vector3(0.735, 0.484, 0.686), pitch: 1.4, yaw: 48.4, roll: -1.3, focal: 1380 }; // focal in photo pixels
const SCREEN = { x: 0, y: 0.2985, z: -0.008, w: 0.56, h: 0.419 };                                       // main TV glass
const clamp = v => Math.min(1, Math.max(0, v));

const room = document.querySelector('.room');
const canvas = document.getElementById('scene');
const state = window.roomState;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
} catch (error) {
  document.documentElement.classList.add('no-webgl');
  throw error;
}
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;               // nothing in the room moves
await document.fonts.load('40px VT323').catch(() => {});

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020817);
const camera = new THREE.PerspectiveCamera(72, 1, 0.02, 30);
const screens = createScreens();
screens.ready.then(() => { dirty = true; });         // redraw once the pixel portrait has loaded

// ───────────── helpers ─────────────
const std = (color, roughness = 0.5, metalness = 0.05, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const glow = (color, strength = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const box = (w, h, d, r = 0.006) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.05, h / 2.05, d / 2.05));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function add(geometry, material, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = shadow;
  parent.add(mesh);
  return mesh;
}
function group(x, y, z, yaw = 0, parent = scene) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw * DEG;
  parent.add(g);
  return g;
}
const tube = (points, radius, material, parent = scene, closed = false) =>
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), points.length * 12, radius, 8, closed), material, 0, 0, 0, parent);

function paint(w, h, draw, linear = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
const words = (str, { w = 512, h = 96, size = 72, color = '#c3cfeb', bg, spacing = 6 } = {}) => paint(w, h, ctx => {
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  ctx.font = `${size}px VT323`; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, w / 2, h / 2 + 2);
});
function noise(size, base, spread, repeatX = 1, repeatY = 1) {
  const texture = paint(size, size, ctx => {
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = base + (Math.random() - 0.5) * spread;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, true);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}
function decal(map, w, h, x, y, z, parent, extra) {
  const material = std(0xffffff, 0.55, 0.05, { map, transparent: true, polygonOffset: true, polygonOffsetFactor: -4, ...extra });
  return add(new THREE.PlaneGeometry(w, h), material, x, y, z, parent, false);
}
const shade = paint(128, 128, ctx => {
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.6, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
});
function contact(x, y, z, w, d) {                    // soft contact shadow under an object
  const mesh = add(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }), x, y + 0.0012, z, scene, false);
  mesh.rotation.x = -Math.PI / 2;
}
function roundRect(path, x, y, w, h, r) {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
  return path;
}

// ───────────── reflections: a small blue-lit studio baked into an environment map ─────────────
function environment() {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(8, 32, 16), new THREE.MeshBasicMaterial({ color: 0x07163a, side: THREE.BackSide })));
  const panel = (w, h, color, strength, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(color, strength));
    mesh.position.set(x, y, z); mesh.lookAt(0, 0, 0); env.add(mesh);
  };
  panel(2.4, 1.1, 0x58a6ff, 2.2, 0.8, 3.0, 3.2);      // ceiling light boxes that show up in the screen glass
  panel(1.1, 0.8, 0x9fd4ff, 1.4, -1.6, 2.6, 3.6);
  panel(3.0, 0.22, 0xd6e8ff, 5, -0.6, 2.4, -3);       // neon
  panel(0.35, 2.6, 0xff2d55, 1.8, 4, 0.5, -1.2);      // red rim
  panel(2.0, 1.4, 0x0d5ad6, 1.3, 4.5, 1.4, 2.0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(env, 0.02).texture;
  pmrem.dispose();
  return texture;
}
const envMap = environment();
scene.environment = envMap;
scene.environmentIntensity = 0.55;

// ───────────── materials ─────────────
const plastic = std(0x1a1e2b, 0.55, 0.18, { roughnessMap: noise(256, 190, 70, 3, 3) });
const casing = std(0x161a26, 0.4, 0.2);
const dark = std(0x07080d, 0.45, 0.2);
const slot = std(0x010104, 0.9, 0);
const silver = std(0x7d88a3, 0.32, 0.75);
const led = glow('#57ff94', 2.4);
const glass = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, envMap, envMapIntensity: 2.2,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

const crtMaterials = [];
function crt(map, lines, gain = 1.02) {
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, lines: { value: lines }, gain: { value: gain }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float lines, gain, time; varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        vec3 c = vec3(texture2D(map, vUv + vec2(0.0017, 0.0)).r, texture2D(map, vUv).g, texture2D(map, vUv - vec2(0.0017, 0.0)).b);
        float y = vUv.y * lines;
        float keep = 1.0 - smoothstep(0.25, 0.75, fwidth(y));          // no moire when lines get too fine
        c *= 1.0 - 0.3 * keep * (0.5 + 0.5 * cos(y * 6.28318));
        c *= 1.0 - 0.5 * pow(max(abs(p.x), abs(p.y)), 7.0) - 0.07 * dot(p, p);
        c *= 0.99 + 0.01 * sin(time * 80.0);
        float corner = length(max(abs(p) - 0.9, 0.0)) - 0.1;
        c *= 1.0 - smoothstep(-0.008, 0.008, corner);
        gl_FragColor = vec4(c * gain + vec3(0.003, 0.009, 0.022), 1.0);
      }`
  });
  crtMaterials.push(material);
  return material;
}

// ───────────── CRT televisions ─────────────
// Origin: centre of the front face at the bottom. screen = [left, right, bottom, top]
function television({ x, y = 0, z = 0, w, h, depth, yaw = 0, screen, feed, lines = 240, gain, brand, controls = 'buttons', go }) {
  const g = group(x, y, z, yaw);
  if (go) [g.userData.go, g.userData.game] = go.split(':');
  g.userData.feed = feed;                           // so a click knows who is on this set
  const edge = w / 2 - 0.016;                       // the screen hole must stay inside the face
  const x0 = Math.max(screen[0], -edge), x1 = Math.min(screen[1], edge), y0 = screen[2], y1 = Math.min(screen[3], h - 0.016);
  const sw = x1 - x0, sh = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;

  const face = roundRect(new THREE.Shape(), -w / 2 + 0.006, 0.006, w - 0.012, h - 0.012, 0.022);
  face.holes.push(roundRect(new THREE.Path(), x0 - 0.006, y0 - 0.006, sw + 0.012, sh + 0.012, 0.034));
  add(new THREE.ExtrudeGeometry(face, { depth: 0.022, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 4, curveSegments: 12 }), plastic, 0, 0, -0.028, g);

  // tapered tube housing behind the face
  const d = depth - 0.03;
  let body = new RoundedBoxGeometry(w - 0.004, h - 0.004, d, 6, 0.03);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.smoothstep((d / 2 - p.getZ(i)) / d, 0.34, 1);
    p.setXY(i, p.getX(i) * (1 - 0.34 * t), p.getY(i) * (1 - 0.3 * t));
  }
  body.deleteAttribute('normal'); body.deleteAttribute('uv');
  body = mergeVertices(body);
  body.computeVertexNormals();
  add(body, casing, 0, h / 2, -0.029 - d / 2, g);

  // curved picture tube with a glass layer for reflections
  const glassShape = new THREE.PlaneGeometry(sw + 0.02, sh + 0.02, 32, 24);
  const gp = glassShape.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const u = gp.getX(i) / (sw / 2), v = gp.getY(i) / (sh / 2);
    gp.setZ(i, 0.016 * Math.max(0, 1 - (u * u + v * v) / 2.2));
  }
  glassShape.computeVertexNormals();
  add(glassShape, crt(feed.texture, lines, gain), cx, cy, -0.025, g, false);
  add(glassShape, glass, cx, cy, -0.0242, g, false);

  // controls under the screen
  const chin = y0;
  if (brand) decal(words(brand), Math.min(0.13, w * 0.36), Math.min(0.0244, w * 0.068), 0, chin * 0.64, 0.0008, g, { metalness: 0.5 });
  if (controls === 'vcr') {
    add(box(0.17, 0.028, 0.008), dark, 0, chin * 0.28, 0.001, g);
    add(new THREE.BoxGeometry(0.12, 0.004, 0.002), slot, 0, chin * 0.33, 0.006, g);
    for (let i = 0; i < 5; i++) add(box(0.018, 0.006, 0.005, 0.002), silver, -0.046 + i * 0.023, chin * 0.22, 0.006, g);
    decal(words('CATV  MULTI SYSTEM', { size: 48 }), 0.075, 0.014, -w / 2 + 0.055, chin * 0.36, 0.0008, g);
  } else {
    for (let i = 0; i < 7; i++) add(box(0.015, 0.01, 0.01, 0.003), dark, -0.063 + i * 0.021, chin * 0.27, 0.002, g);
  }
  add(new THREE.SphereGeometry(0.0038, 12, 8), led, w / 2 - 0.042, chin * 0.27, 0.0015, g, false);
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(w * 0.13, 0.0022, 0.002), slot, -w / 2 + w * 0.13, chin * 0.14 + i * 0.007, 0.0004, g, false);

  // cooling slots on both sides
  for (const side of [-1, 1]) for (let i = 0; i < 12; i++) add(new THREE.BoxGeometry(0.003, 0.0055, 0.09), slot, side * (w / 2 - 0.0026), h * 0.4 + i * 0.013, -0.1, g, false);
  return g;
}

function sticker(parent, draw, w, h, x, y, z, ry = 0, rz = 0) {
  const s = decal(paint(256, Math.round(256 * h / w), draw), w, h, x, y, z, parent, { roughness: 0.3 });
  s.rotation.set(0, ry * DEG, rz * DEG);
}
const stickerText = (label, bg, fg = '#fff') => (ctx, w, h) => {
  ctx.fillStyle = '#eef2ff'; ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 28); ctx.fill();
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(16, 16, w - 32, h - 32, 20); ctx.fill();
  ctx.fillStyle = fg; ctx.font = `${Math.round(h * 0.55)}px VT323`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, w / 2, h / 2 + 4);
};
const stickerBall = (ctx, w) => {
  ctx.fillStyle = '#f4f2ea'; ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2 - 6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#e23b4e'; ctx.lineWidth = 9; ctx.setLineDash([16, 9]);
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(w / 2 + side * w * 0.56, w / 2, w * 0.4, side > 0 ? 2.2 : -0.95, side > 0 ? 4.08 : 0.95); ctx.stroke(); }
};

const main = television({ x: 0, w: 0.683, h: 0.564, depth: 0.52, screen: [-0.28, 0.28, 0.089, 0.508], feed: screens.main, gain: 1.08, brand: 'PLAYERTRON', go: 'arcade:night' });
add(box(0.66, 0.016, 0.03, 0.006), casing, 0, 0.052, -0.006, main);           // lower lip like the big set in the photo
add(box(0.67, 0.012, 0.034, 0.005), casing, 0, 0.012, -0.004, main);
sticker(main, stickerText('PRO', '#e23b4e'), 0.036, 0.024, -0.29, 0.532, 0.0009, 0, 8);
sticker(main, stickerBall, 0.055, 0.055, 0.29, 0.05, 0.0135, 0, -14);
sticker(main, stickerText('1UP', '#2456d6'), 0.07, 0.05, 0.3402, 0.4, -0.08, 90, -7);
sticker(main, stickerBall, 0.06, 0.06, 0.3402, 0.3, -0.12, 90, 12);
sticker(main, stickerText('GG!', '#d6325e'), 0.065, 0.044, 0.3402, 0.21, -0.07, 90, 6);
sticker(main, stickerText('LV.99', '#1f8a5f'), 0.08, 0.04, 0.3402, 0.12, -0.11, 90, -4);

const top = television({ x: 0, y: 0.562, z: 0.054, w: 0.411, h: 0.384, depth: 0.42, screen: [-0.1765, 0.1765, 0.108, 0.368], feed: screens.top, brand: 'RVLD', controls: 'vcr', go: 'arcade:night' });
sticker(top, stickerText('MVP', '#c98a12', '#2a1600'), 0.055, 0.07, 0.2045, 0.21, -0.07, 90, 9);
const upper = television({ x: -0.634, y: 0.479, z: -0.044, w: 0.416, h: 0.386, depth: 0.4, yaw: 5.6, screen: [-0.161, 0.161, 0.086, 0.368], feed: screens.upper, lines: 192, gain: 0.62, brand: 'PIXELON', go: 'arcade:bricks' });
television({ x: -0.571, z: 0.014, w: 0.439, h: 0.406, depth: 0.42, yaw: -1.7, screen: [-0.143, 0.143, 0.106, 0.36], feed: screens.lower, lines: 192, gain: 0.75, brand: 'KURO', go: 'arcade:snake' });
const far = television({ x: -0.976, z: 0.013, w: 0.306, h: 0.416, depth: 0.38, yaw: 7, screen: [-0.139, 0.139, 0.108, 0.372], feed: screens.far, lines: 192, gain: 1.25, brand: 'MINIVISION', go: 'arcade:night' });
sticker(far, stickerText('2P', '#8a54c9'), 0.04, 0.03, -0.1, 0.06, 0.0009, 0, -9);

// VCR and set-top deck between the sets
function deck(x, y, z, w, h, d, yaw, clock) {
  const g = group(x, y, z, yaw);
  add(box(w, h, d, 0.008), casing, 0, h / 2, -d / 2, g);
  add(box(w * 0.42, h * 0.16, 0.004, 0.001), slot, -w * 0.18, h * 0.58, 0.001, g);
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 12), silver, w * 0.06 + i * 0.02, h * 0.36, 0.002, g).rotation.x = Math.PI / 2;
  if (clock) decal(words(clock, { w: 256, size: 80, color: '#5cf2a8' }), 0.06, 0.022, w * 0.36, h * 0.66, 0.0008, g, { emissive: 0x2a9d6a, emissiveIntensity: 0.6 });
}
deck(-0.562, 0.406, 0.002, 0.383, 0.073, 0.3, -0.3, '12:00');
deck(-0.94, 0.416, -0.006, 0.284, 0.06, 0.24, 2.4);

contact(0, 0, -0.14, 0.84, 0.42);
contact(-0.01, 0.564, -0.08, 0.5, 0.3);
contact(-0.571, 0, -0.12, 0.54, 0.34);
contact(-0.976, 0, -0.12, 0.4, 0.34);

// ───────────── neon sign: letter outlines traced into two glass tubes ─────────────
const LETTERS = 'M0 100V0H34C62 0 62 52 34 52H6M32 52L58 100M92 0V100M126 0L156 100L186 0M214 100L244 0L274 100M227 66H261M308 0V100H356M390 0H410C458 0 458 100 410 100H390ZM478 0V100';

function outline(path, width) {                       // marching squares around the thick strokes
  const pad = 20, k = 3, W = (500 + pad * 2) * k, H = (100 + pad * 2) * k;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.scale(k, k); ctx.translate(pad, pad);
  ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(path));
  const alpha = ctx.getImageData(0, 0, W, H).data;
  const at = (x, y) => alpha[(y * W + x) * 4 + 3] / 255;
  const points = new Map(), links = new Map();
  const cross = (x1, y1, x2, y2) => {
    const key = `${x1},${y1},${x2},${y2}`;
    if (!points.has(key)) {
      const t = (0.5 - at(x1, y1)) / (at(x2, y2) - at(x1, y1));
      points.set(key, [(x1 + (x2 - x1) * t) / k - pad, (y1 + (y2 - y1) * t) / k - pad]);
      links.set(key, []);
    }
    return key;
  };
  const CASES = { 1: ['LB'], 2: ['BR'], 3: ['LR'], 4: ['TR'], 5: ['LT', 'BR'], 6: ['TB'], 7: ['LT'], 8: ['LT'], 9: ['TB'], 10: ['LB', 'TR'], 11: ['TR'], 12: ['LR'], 13: ['BR'], 14: ['LB'] };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const code = (at(x, y) > 0.5) << 3 | (at(x + 1, y) > 0.5) << 2 | (at(x + 1, y + 1) > 0.5) << 1 | (at(x, y + 1) > 0.5);
    if (!CASES[code]) continue;
    const edge = { T: () => cross(x, y, x + 1, y), B: () => cross(x, y + 1, x + 1, y + 1), L: () => cross(x, y, x, y + 1), R: () => cross(x + 1, y, x + 1, y + 1) };
    for (const [a, b] of CASES[code]) {
      const ka = edge[a](), kb = edge[b]();
      links.get(ka).push(kb); links.get(kb).push(ka);
    }
  }
  const seen = new Set(), loops = [];
  for (const start of links.keys()) {
    const loop = [];
    for (let key = start; key && !seen.has(key); key = links.get(key).find(n => !seen.has(n))) { seen.add(key); loop.push(points.get(key)); }
    if (loop.length > 40) loops.push(loop);
  }
  return loops;
}

function neonSign() {
  const g = group(-0.175, 1.165, -0.12);
  g.rotation.z = -9 * DEG;
  g.userData.go = 'now';
  const unit = 0.0013;                                // letters stand 15 cm tall
  const local = ([x, y]) => V((x + (100 - y) * 0.17 - 248) * unit, (50 - y) * unit, 0);
  const core = glow('#d6e8ff', 1.45), halo = additive(0x2b6cff, 0.24);
  for (const loop of outline(LETTERS, 18)) {
    const pts = loop.filter((_, i) => i % 7 === 0);
    for (let pass = 0; pass < 3; pass++) pts.forEach((p, i) => {
      const a = pts.at(i - 1), b = pts[(i + 1) % pts.length];
      pts[i] = [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
    });
    const curve = new THREE.CatmullRomCurve3(pts.map(local), true);
    add(new THREE.TubeGeometry(curve, pts.length * 2, 0.0043, 8, true), core, 0, 0, 0, g, false);
    add(new THREE.TubeGeometry(curve, pts.length, 0.0105, 10, true), halo, 0, 0, 0, g, false);
  }
  // mounting frame
  const metal = std(0x0c1734, 0.32, 0.85);
  for (const [y, length, shift] of [[0.05, 0.9, 0.025], [-0.042, 0.86, -0.015]]) {
    add(new THREE.CylinderGeometry(0.0065, 0.0065, length, 10), metal, shift, y, -0.03, g).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 10), metal, shift + s * length / 2, y, -0.02, g).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 8), metal, -0.33 + i * 0.11, i % 2 ? 0.05 : -0.042, -0.015, g).rotation.x = Math.PI / 2;
  for (const x of [-0.24, 0.18]) add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 8), metal, x, 0.004, -0.034, g);
  for (const x of [-0.3, 0.3]) {                      // arms back to the wall
    add(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 8), metal, x, 0.004, -0.232, g).rotation.x = Math.PI / 2;
    add(box(0.05, 0.11, 0.012, 0.003), metal, x, 0.004, -0.425, g);
  }
  tube([V(0.12, -0.05, -0.03), V(0.17, -0.17, -0.07), V(0.12, -0.32, -0.12), V(0.02, -0.4, -0.3)], 0.0036, dark, g);
}
neonSign();

// ───────────── hidden details: a ball, a little bat and the mascot ─────────────
function baseball(parent, r, leather) {                // white ball with the real seam curve
  add(new THREE.SphereGeometry(r, 40, 28), leather, 0, 0, 0, parent);
  const thread = std(0xc8283c, 0.5);
  const a = 0.65, b = 0.35;
  const seam = t => V(a * Math.cos(t) + b * Math.cos(3 * t), -(a * Math.sin(t) - b * Math.sin(3 * t)), 2 * Math.sqrt(a * b) * Math.sin(2 * t));
  for (let i = 0; i < 64; i++) {
    const t = i / 64 * Math.PI * 2;
    const at = seam(t), along = seam(t + 0.01).sub(at).normalize(), side = along.clone().cross(at).normalize();
    const mark = add(new THREE.CylinderGeometry(r * 0.019, r * 0.019, r * 0.184, 5), thread, at.x * r * 1.01, at.y * r * 1.01, at.z * r * 1.01, parent, false);
    mark.quaternion.setFromUnitVectors(V(0, 1, 0), side.addScaledVector(along, i % 2 ? 0.45 : -0.45).normalize());
  }
}
function slugger(x, y, z, yaw) {
  const g = group(x, y, z, yaw);
  g.userData.go = 'arcade';
  g.userData.game = 'night';
  g.scale.setScalar(0.98);
  const vinyl = color => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  add(new THREE.CylinderGeometry(0.052, 0.056, 0.022, 40), std(0x07080e, 0.25, 0.3), 0, 0.011, 0, g);
  decal(words('RVL · 09', { size: 78, color: '#eef3ff' }), 0.072, 0.0135, 0, 0.011, 0.0562, g);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.0115, 0.016, 4, 12), vinyl(0xd5dcee), s * 0.015, 0.043, 0, g);
    add(box(0.022, 0.012, 0.034, 0.006), vinyl(0x0f111a), s * 0.016, 0.028, 0.006, g);
  }
  add(new THREE.CapsuleGeometry(0.027, 0.02, 8, 20), vinyl(0x2b63e8), 0, 0.077, 0, g);
  decal(words('9', { w: 96, size: 96 }), 0.022, 0.022, 0, 0.083, 0.0278, g);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.0085, 0.03, 4, 10), vinyl(0x2b63e8), s * 0.029, 0.073, 0.014, g).rotation.set(-1.0, 0, s * 0.45);
    add(new THREE.SphereGeometry(0.0095, 16, 12), vinyl(0xf4f6ff), s * 0.023, 0.062, 0.035, g);
  }
  add(box(0.046, 0.024, 0.014, 0.007), std(0x222838, 0.35, 0.2), 0, 0.063, 0.042, g).rotation.x = -0.5;
  add(new THREE.SphereGeometry(0.0032, 8, 8), std(0xff4d6a, 0.3), 0.012, 0.069, 0.049, g);
  add(new THREE.SphereGeometry(0.0032, 8, 8), std(0x45e68a, 0.3), 0.004, 0.064, 0.05, g);

  const R = 0.037;
  const head = group(0, 0.128, 0, 0, g);
  baseball(head, R, vinyl(0xeeeae0));
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.0046, 16, 12), vinyl(0x0b0c12), s * 0.0125, 0.001, R * 0.95, head);
    add(new THREE.SphereGeometry(0.0013, 8, 8), glow('#ffffff'), s * 0.0125 + 0.0016, 0.003, R * 0.95 + 0.0043, head, false);
    add(new THREE.CircleGeometry(0.0046, 16), std(0xff8a9a, 0.6), s * 0.022, -0.01, R * 0.885, head, false).rotation.y = s * 0.62;
  }
  add(new THREE.TorusGeometry(0.0085, 0.0016, 8, 20, Math.PI), std(0x8f1f30, 0.5), 0, -0.009, R * 0.955, head).rotation.z = Math.PI;
  add(new THREE.SphereGeometry(R * 1.05, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.36), vinyl(0x1f4fc4), 0, 0.002, 0, head).rotation.x = -0.12;
  const visor = add(new THREE.CylinderGeometry(R * 0.82, R * 0.82, 0.004, 32, 1, false, -Math.PI / 2, Math.PI), vinyl(0x1f4fc4), 0, R * 0.56, R * 0.66, head);
  visor.rotation.x = 0.08;
  add(new THREE.SphereGeometry(0.0045, 10, 8), vinyl(0x1f4fc4), 0, R * 1.05, -0.004, head);
}
slugger(0.262, 0.562, -0.075, 34);

const looseBall = group(0.17, 0.0215, 0.078, 20);
looseBall.userData = { go: 'arcade', game: 'night' };
baseball(looseBall, 0.021, std(0xeeeae0, 0.45));

const bat = group(0.42, -0.46, 0.05);                  // leaning in a cubby
bat.rotation.z = -0.33;
const batShape = [[0, 0], [0.011, 0], [0.011, 0.008], [0.0055, 0.014], [0.006, 0.09], [0.0115, 0.17], [0.014, 0.24], [0.012, 0.262], [0, 0.266]];
add(new THREE.LatheGeometry(batShape.map(([x, y]) => new THREE.Vector2(x, y)), 24), std(0xb9854f, 0.42), 0, 0, 0, bat);
for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.006, 0.0016, 6, 20), dark, 0, 0.028 + i * 0.008, 0, bat).rotation.x = Math.PI / 2;

// ───────────── shelf unit ─────────────
const laminate = std(0x0a0d16, 0.3, 0.3);
add(box(2.12, 0.036, 0.56, 0.007), laminate, -0.305, -0.018, -0.17);
for (const x of [-1.352, -0.968, -0.6, -0.226, 0.148, 0.52, 0.742]) add(box(0.022, 0.43, 0.53, 0.004), laminate, x, -0.25, -0.17);
add(box(2.12, 0.03, 0.54, 0.004), laminate, -0.305, -0.475, -0.17);
add(new THREE.BoxGeometry(2.1, 0.45, 0.01), std(0x03050b, 0.9, 0), -0.305, -0.25, -0.43);
add(box(2.0, 0.46, 0.46, 0.004), laminate, -0.305, -0.72, -0.2);

// ───────────── games, consoles and controllers ─────────────
function cartridge(x, y, z, color, name, w = 0.026, h = 0.12, d = 0.09) {
  const g = group(x, y, z);
  add(box(w, h, d, 0.004), std(color, 0.45, 0.1), 0, h / 2, 0, g);
  const label = decal(words(name, { size: 84, color: '#fff', bg: '#0d1126', spacing: 3 }), h * 0.82, w * 0.72, 0, h / 2, d / 2 + 0.0006, g);
  label.rotation.z = Math.PI / 2;
}
[['STAR DRIFT', 0xc23a4e], ['NEON RUSH', 0xd8752a], ['MOON CRYPT', 0x1f8a5f]].forEach(([n, c], i) =>
  cartridge(-0.188 + i * 0.036, -0.46, 0.0, c, n, 0.03, 0.27, 0.19));
[['PIXEL QUEST', 0x2f5fd0], ['BOSS RUSH', 0x8a54c9], ['DUNGEON 86', 0xc23a4e], ['SKY HOPPER', 0x2a8a98], ['COMBO CAT', 0xc99a1f]].forEach(([n, c], i) =>
  cartridge(0.2 + i * 0.033, -0.46, -0.01, c, n));
[['HIGHLIGHTS', 0x2b63e8], ['SEASON 26', 0xc23a4e], ['CLASSICS', 0x39415e]].forEach(([n, c], i) => {
  add(box(0.19, 0.03, 0.11, 0.003), std(0x0d0f17, 0.4), -0.78 - i * 0.006, -0.443 + i * 0.032, 0.0);
  decal(words(n, { size: 70, color: '#fff', bg: `#${c.toString(16)}` }), 0.11, 0.021, -0.78 - i * 0.006, -0.443 + i * 0.032, 0.0556, scene);
});

function gamepad(x, y, z, yaw, color) {
  const g = group(x, y, z, yaw);
  const shell = std(color, 0.38, 0.25);
  add(box(0.118, 0.022, 0.054, 0.011), shell, 0, 0.012, 0, g);
  for (const s of [-1, 1]) add(new THREE.CapsuleGeometry(0.0175, 0.03, 6, 16), shell, s * 0.048, 0.0125, 0.022, g).rotation.set(Math.PI / 2, 0, -s * 0.34);
  add(box(0.024, 0.006, 0.0085, 0.002), dark, -0.033, 0.025, -0.002, g);
  add(box(0.0085, 0.006, 0.024, 0.002), dark, -0.033, 0.025, -0.002, g);
  [[0.033, -0.012, 0xff93d0], [0.045, -0.002, 0x7fe3ff], [0.033, 0.008, 0xff93d0], [0.021, -0.002, 0x7fe3ff]].forEach(([bx, bz, c]) =>
    add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 16), std(c, 0.3, 0.1, { emissive: c, emissiveIntensity: 0.25 }), bx, 0.0255, bz, g));
  for (const bx of [-0.007, 0.008]) add(box(0.011, 0.004, 0.0045, 0.001), slot, bx, 0.0235, 0.008, g);
  return g;
}
gamepad(-0.315, 0, 0.068, -14, 0x39415e);                              // on the shelf top
tube([V(-0.32, 0.01, 0.04), V(-0.36, 0.005, 0.02), V(-0.42, 0.005, 0.045), V(-0.45, 0.005, -0.02)], 0.0028, dark);
gamepad(-0.49, -0.46, 0.035, 18, 0x8c2f46);
gamepad(-0.33, -0.46, 0.05, -22, 0x2b3f7a);

const console16 = group(-0.41, -0.46, -0.11, 4);                       // the console in the cubby
add(box(0.27, 0.062, 0.2, 0.016), casing, 0, 0.031, 0, console16);
add(box(0.14, 0.01, 0.06, 0.004), dark, 0, 0.064, -0.02, console16);
add(box(0.11, 0.004, 0.016, 0.001), slot, 0, 0.07, -0.02, console16);
for (const x of [-0.095, 0.095]) add(box(0.03, 0.012, 0.022, 0.004), std(0xc23a4e, 0.35), x, 0.064, 0.05, console16);
add(new THREE.SphereGeometry(0.0045, 10, 8), led, -0.11, 0.022, 0.101, console16, false);
decal(words('PIXELON 16'), 0.11, 0.021, 0.02, 0.026, 0.1012, console16);
tube([V(-0.49, -0.445, 0.01), V(-0.47, -0.452, -0.03), V(-0.44, -0.44, -0.02)], 0.003, dark);
tube([V(-0.33, -0.445, 0.02), V(-0.34, -0.452, -0.02), V(-0.37, -0.44, -0.02)], 0.003, dark);

function handheld(x, y, z, yaw) {                      // a flat little pocket console
  const g = group(x, y, z, yaw);
  add(box(0.132, 0.018, 0.064, 0.026), std(0x6a4fc0, 0.35, 0.3), 0, 0.009, 0, g);
  const view = decal(words('PLAY ▶', { w: 256, h: 160, size: 70, color: '#08243a', bg: '#7fe3ff' }), 0.056, 0.038, 0, 0.0186, 0, g, { emissive: 0x2a7f9a, emissiveIntensity: 0.7 });
  view.rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(0.009, 0.011, 0.008, 20), dark, -0.045, 0.021, 0, g);
  for (const [bx, bz] of [[0.04, 0.008], [0.052, -0.008]]) add(new THREE.CylinderGeometry(0.0062, 0.0062, 0.005, 16), std(0xff93d0, 0.3), bx, 0.02, bz, g);
}
handheld(-1.21, 0, 0.055, 26);

const disc = add(new THREE.CircleGeometry(0.038, 40), std(0xffffff, 0.3, 0.2, { map: paint(256, 256, (ctx, w) => {
  ctx.fillStyle = '#e8ecfa'; ctx.beginPath(); ctx.arc(w / 2, w / 2, w / 2, 0, 7); ctx.fill();
  ctx.fillStyle = '#2b63e8'; ctx.font = '56px VT323'; ctx.textAlign = 'center'; ctx.fillText('STAR DRIFT', w / 2, w * 0.42); ctx.fillText('DISC 1', w / 2, w * 0.72);
}) }), -0.492, 0.0016, 0.062, scene, false);
disc.rotation.x = -Math.PI / 2;

// ───────────── walls, ceiling, floor ─────────────
const wallMaterial = std(0x3c4a68, 0.9, 0, { bumpMap: noise(512, 128, 110, 7, 4), bumpScale: 0.7 });
add(new THREE.PlaneGeometry(9, 5), wallMaterial, -0.4, 1.3, -0.55);
add(new THREE.PlaneGeometry(4.6, 5), wallMaterial, -2.62, 1.3, 1.6).rotation.y = Math.PI / 2;
add(box(0.26, 0.15, 1.5, 0.01), wallMaterial, -2.5, 2.08, 0.2);        // soffit on the left wall
const tiles = paint(256, 256, ctx => {
  ctx.fillStyle = '#070b14'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) { ctx.fillStyle = `rgba(120,140,190,${Math.random() * 0.09})`; ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  ctx.strokeStyle = '#2a3654'; ctx.lineWidth = 12; ctx.strokeRect(0, 0, 256, 256);
});
tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
tiles.repeat.set(20, 12);
add(new THREE.PlaneGeometry(9, 5), std(0xffffff, 0.8, 0.1, { map: tiles, emissive: 0xffffff, emissiveMap: tiles, emissiveIntensity: 0.4 }), -0.4, 2.36, 1.95).rotation.x = Math.PI / 2;
add(new THREE.PlaneGeometry(9, 6), std(0x05070e, 0.7, 0.2), -0.4, -0.95, 1.5).rotation.x = -Math.PI / 2;

function framed(x, y, z, w, h, tilt, map, lit = 0) {         // lit: how much the picture glows by itself
  const g = group(x, y, z);
  g.rotation.z = tilt * DEG;
  add(box(w + 0.045, h + 0.045, 0.026, 0.006), std(0x0a0c15, 0.3, 0.4), 0, 0, 0, g);
  decal(map, w, h, 0, 0, 0.0142, g, { roughness: 0.35, ...(lit && { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: lit }) });
  return g;
}
// poster art: one quiet ball, the rest is game hardware
const pixels = rows => (ctx, cx, cy) => {
  const s = 15;
  ctx.fillStyle = '#ffd45a';
  rows.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && ctx.fillRect(cx - row.length * s / 2 + i * s, cy - rows.length * s / 2 + j * s, s, s)));
};
const trophy = pixels(['..#########..', '#############', '#.#########.#', '#.#########.#', '.###########.', '...#######...', '....#####....', '.....###.....', '......#......', '.....###.....', '...#######...']);
const ball = (ctx, cx, cy) => {
  ctx.fillStyle = '#f4f2ea'; ctx.beginPath(); ctx.arc(cx, cy, 92, 0, 7); ctx.fill();
  ctx.strokeStyle = '#e23b4e'; ctx.lineWidth = 8; ctx.setLineDash([14, 8]);
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + k * 122, cy, 80, k > 0 ? 2.3 : -0.84, k > 0 ? 3.98 : 0.84); ctx.stroke(); }
};
const poster = (title, sub, a, b, art, stripes = ['#7fe3ff', '#a58bff', '#ff93d0']) => paint(384, 520, (ctx, w, h) => {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, a); sky.addColorStop(1, b);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  stripes.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, 330 + i * 22, w, 13); });
  art(ctx, w / 2, 200);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '88px VT323'; ctx.fillText(title, w / 2, 450);
  ctx.font = '42px VT323'; ctx.fillStyle = '#a9c8ff'; ctx.fillText(sub, w / 2, 496);
});
framed(-1.45, 1.36, -0.535, 0.37, 0.52, -13, poster('NIGHT GAME', 'SEASON 2026', '#10235a', '#071030', ball));
framed(-2.03, 1.05, -0.535, 0.36, 0.49, 0, poster('HIGH SCORE', 'RVL  999999', '#3a1457', '#0b1030', trophy));

// ───────────── neon wolves and a cabinet, just outside the photo's frame ─────────────
// Fan sign for the Timberwolves in their colours: a howling wolf, the north star and the name, drawn here
const GLYPHS = {                                         // width, then strokes, in letter heights
  W: [.95, [[0, 1], [.24, 0], [.47, .66], [.71, 0], [.95, 1]]],
  O: [.66, [[.2, 0], [.46, 0], [.66, .2], [.66, .8], [.46, 1], [.2, 1], [0, .8], [0, .2], [.2, 0]]],
  L: [.56, [[0, 1], [0, 0], [.56, 0]]],
  V: [.8, [[0, 1], [.4, 0], [.8, 1]]],
  E: [.56, [[.56, 1], [0, 1], [0, 0], [.56, 0]], [[0, .52], [.44, .52]]],
  S: [.64, [[.62, .84], [.46, 1], [.18, 1], [0, .82], [.14, .56], [.5, .46], [.64, .26], [.48, 0], [.16, 0], [0, .16]]]
};
function neonWolves(x, y, z, r) {
  const g = group(x, y, z);
  g.userData.go = 'arcade';
  g.userData.game = 'snake';
  const joint = new THREE.SphereGeometry(1, 8, 6);
  const gas = {
    ice: [glow('#eef7ff', 1.6), additive(0x2f8fff, 0.22)],
    green: [glow('#d6ff9a', 1.5), additive(0x62b91a, 0.24)],
    lake: [glow('#8ccfff', 1.25), additive(0x1d6aa6, 0.36)]
  };
  const line = (points, colour, thick = 0.03) => {       // one bent glass tube with its halo
    const [core, halo] = gas[colour];
    const at = points.map(([a, b]) => V(a * r, b * r, 0));
    const path = new THREE.CurvePath();
    for (let i = 1; i < at.length; i++) path.add(new THREE.LineCurve3(at[i - 1], at[i]));
    add(new THREE.TubeGeometry(path, at.length * 24, r * thick, 8), core, 0, 0, 0, g, false);
    add(new THREE.TubeGeometry(path, at.length * 12, r * thick * 2.8, 8), halo, 0, 0, 0, g, false);
    for (const p of at) add(joint, core, p.x, p.y, p.z, g, false).scale.setScalar(r * thick);
  };
  // the head, face on: one half is written out and mirrored for the other
  const half = [[0, .34], [.24, .42], [.6, .86], [.63, .31], [.76, .1], [.59, .07], [.77, -.19], [.5, -.19], [.58, -.43], [.31, -.47], [.18, -.73], [0, -.84]];
  line([...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])], 'ice');
  for (const side of [1, -1]) {
    const mirror = points => points.map(([x, y]) => [x * side, y]);
    line(mirror([[.53, .65], [.39, .41]]), 'ice', 0.022);                                  // inside the ear
    line(mirror([[.13, -.02], [.46, .17], [.34, -.05], [.13, -.02]]), 'green', 0.026);     // eye
    line(mirror([[.11, -.08], [.09, -.38]]), 'ice', 0.02);                                 // muzzle
  }
  line([[-.15, -.43], [.15, -.43], [0, -.58], [-.15, -.43]], 'ice', 0.026);                // nose
  line([[0, -.58], [0, -.68]], 'ice', 0.02);
  const [sx, sy, long, short] = [0, 0.73, 0.2, 0.045];
  line([[sx, sy + long], [sx + short, sy + short], [sx + long, sy], [sx + short, sy - short], [sx, sy - long], [sx - short, sy - short], [sx - long, sy], [sx - short, sy + short], [sx, sy + long]], 'green', 0.02);
  line(Array.from({ length: 49 }, (_, i) => [1.2 * Math.cos(i / 48 * Math.PI * 2), 1.2 * Math.sin(i / 48 * Math.PI * 2)]), 'lake');
  const tall = .36, gap = .24, name = [...'WOLVES'];
  let left = -name.reduce((sum, c) => sum + GLYPHS[c][0] + gap, -gap) * tall / 2;
  for (const c of name) {
    const [width, ...strokes] = GLYPHS[c];
    for (const stroke of strokes) line(stroke.map(([a, b]) => [left + a * tall, b * tall - 1.76]), 'green', 0.024);
    left += (width + gap) * tall;
  }
  const light = new THREE.PointLight(0x5cc8ff, 0.34, 2.2);
  light.position.z = 0.16;
  g.add(light);
}
neonWolves(0.578, 0.892, -0.522, 0.122);      // big, and hung higher than the Titans poster

const pixelArt = (ctx, rows, colours, cx, cy, s) => rows.forEach((row, j) => [...row].forEach((ch, i) => {
  if (!colours[ch]) return;
  ctx.fillStyle = colours[ch];
  ctx.fillRect(Math.round(cx - row.length * s / 2 + i * s), Math.round(cy - rows.length * s / 2 + j * s), s, s);
}));

const marquee = () => paint(1024, 284, (ctx, w, h) => {       // the lit sign on top of the cabinet
  const sky = ctx.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#0d1647'); sky.addColorStop(0.5, '#34146b'); sky.addColorStop(1, '#0d1647');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,147,208,.16)';                  // sun stripes behind the name
  for (let i = 0; i < 6; i++) ctx.fillRect(0, 176 + i * 17, w, 4 + i);
  const frame = (inset, colour) => {
    ctx.strokeStyle = colour; ctx.lineWidth = 6; ctx.shadowColor = colour; ctx.shadowBlur = 16;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  };
  frame(12, '#7fe3ff'); frame(28, '#ff93d0');
  ctx.shadowBlur = 0;
  for (let i = 0; i < 25; i++) for (const y of [50, h - 50]) {
    ctx.fillStyle = ['#ff93d0', '#ffffff', '#7fe3ff'][i % 3];
    ctx.fillRect(58 + i * 37.8, y - 4, 8, 8);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '150px VT323'; ctx.letterSpacing = '8px';
  ctx.fillStyle = '#05081f'; ctx.fillText('RVL ARCADE', w / 2 + 8, 132);
  ctx.shadowColor = '#ff3c8c'; ctx.shadowBlur = 30; ctx.fillStyle = '#ff93d0'; ctx.fillText('RVL ARCADE', w / 2, 124);
  const face = ctx.createLinearGradient(0, 70, 0, 180);
  face.addColorStop(0, '#ffffff'); face.addColorStop(0.55, '#d7f6ff'); face.addColorStop(1, '#7fe3ff');
  ctx.shadowBlur = 8; ctx.fillStyle = face; ctx.fillText('RVL ARCADE', w / 2 - 3, 120);
  ctx.shadowBlur = 0; ctx.font = '42px VT323'; ctx.letterSpacing = '14px';
  ctx.fillStyle = '#ffd7ec'; ctx.fillText('FREE PLAY', w / 2, 208);
  const stick = ['..pp..', '.pppp.', '..pp..', '..ss..', '..ss..', 'bbbbbb', 'bccbcb', 'bbbbbb'];
  const star = ['...w...', '...w...', '..www..', 'wwwwwww', '..www..', '...w...', '...w...'];
  pixelArt(ctx, stick, { p: '#ff93d0', s: '#dfe6ff', b: '#4f6fe0', c: '#7fe3ff' }, 196, 208, 6);
  pixelArt(ctx, star, { w: '#7fe3ff' }, w - 196, 208, 7);
});

function cabinet(x, z, yaw) {
  const g = group(x, -0.95, z, yaw);
  g.userData.go = 'arcade';
  g.userData.game = 'bricks';
  g.userData.feed = screens.arcade;
  const profile = new THREE.Shape();
  [[-0.3, 0], [0.22, 0], [0.22, 0.82], [0.34, 0.9], [0.2, 1.0], [0.1, 1.5], [0.24, 1.57], [0.22, 1.76], [-0.3, 1.76]].forEach(([a, b], i) => i ? profile.lineTo(a, b) : profile.moveTo(a, b));
  const side = new THREE.ExtrudeGeometry(profile, { depth: 0.035, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
  side.rotateY(-Math.PI / 2);
  const paintJob = std(0x1a2a66, 0.35, 0.3);
  add(side, paintJob, -0.27, 0, 0, g);
  add(side, paintJob, 0.305, 0, 0, g);
  add(box(0.57, 0.86, 0.46, 0.01), casing, 0, 0.43, -0.04, g);
  add(box(0.57, 0.05, 0.24, 0.01), dark, 0, 0.9, 0.2, g).rotation.x = 0.22;
  add(new THREE.BoxGeometry(0.57, 0.66, 0.04), dark, 0, 1.25, 0.02, g).rotation.x = -0.2;
  add(new THREE.PlaneGeometry(0.44, 0.54), crt(screens.arcade.texture, 256, 1.1), 0, 1.245, 0.047, g, false).rotation.x = -0.2;
  add(box(0.57, 0.2, 0.3, 0.01), casing, 0, 1.66, -0.06, g);
  add(new THREE.PlaneGeometry(0.54, 0.15), new THREE.MeshBasicMaterial({ map: marquee() }), 0, 1.65, 0.095, g, false);
  for (const [side, colour] of [[-1, '#7fe3ff'], [1, '#ff93d0']]) {     // lit trim down the front edges
    const edge = [[0.22, 0.02], [0.22, 0.82], [0.34, 0.9], [0.2, 1.0], [0.1, 1.5], [0.24, 1.57], [0.22, 1.76]].map(([a, b]) => V(side * 0.288, b, a + 0.008));
    for (let i = 1; i < edge.length; i++) add(new THREE.TubeGeometry(new THREE.LineCurve3(edge[i - 1], edge[i]), 1, 0.006, 8), glow(colour, 1.1), 0, 0, 0, g, false);
  }
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 10), silver, -0.14, 0.96, 0.21, g);
  add(new THREE.SphereGeometry(0.026, 20, 16), std(0xff4d6d, 0.25), -0.14, 1.01, 0.21, g);
  [0xffd45a, 0x45e68a, 0x4da3ff].forEach((c, i) => add(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 20), std(c, 0.3, 0.1, { emissive: c, emissiveIntensity: 0.4 }), 0.02 + i * 0.065, 0.93, 0.22, g).rotation.x = 0.22);
}
cabinet(-2.16, 0.22, 62);

// ───────────── wall gear, sports pieces, plants and a chair: each thing appears once ─────────────
const ledPink = glow('#ff5fb0', 1.5), ledBlue = glow('#4fa8ff', 1.5), gold = std(0xd9a441, 0.28, 0.85);
const white = std(0xdfe6ff, 0.5), navy = std(0x1c2a55, 0.35, 0.2), ceramic = std(0xaeb9dc, 0.25, 0.1);

function wallShelf(x, y, z, length, yaw, strip) {      // local x runs along the wall, +z comes into the room
  const g = group(x, y, z, yaw);
  add(box(length, 0.018, 0.11, 0.004), laminate, 0, -0.009, 0.055, g);
  add(new THREE.BoxGeometry(length - 0.05, 0.005, 0.006), strip, 0, -0.021, 0.106, g, false);
  for (const s of [-1, 1]) add(box(0.012, 0.055, 0.08, 0.002), casing, s * (length / 2 - 0.05), -0.045, 0.04, g);
  return g;
}

// fan pieces: team names and colours, but every drawing here is our own, not official club artwork
const helmetRows = ['.....oooooo.....', '...oohhhhoooo...', '..ohhooooooooo..', '.ohoooooooooooo.', '.oooppooooooooo.', 'ooooopppooooooo.',
  'ooooooppppooo...', 'ooookkoooooo.www', 'ooookkooooo..w.w', '.oooooooooowwwww', '..ooooooooow...w', '...oooooo.wwwwww'];
const cometRows = ['............ww..', '.........wwwwww.', '........wwrwwwww', '.....cccwwwrwwww', '...cccccwwwwrwww', '.cccc.ccwwwwwww.',
  'ccc..ccccwwwww..', 'c...cccc.www....', '...ppp..........', '..ppp...........', '.pp.............'];
const teamArt = (rows, colours) => (ctx, cx, cy) => pixelArt(ctx, rows, colours, cx, cy - 4, 17);
const titans = (ctx, cx, cy) => {                         // navy helmet, silver mask, a T with three stars
  teamArt(helmetRows.map(row => row.replaceAll('p', 'o')), { o: '#0e2450', h: '#4b92db', w: '#dfe4ee', k: '#050b1c' })(ctx, cx, cy);
  const x = cx - 22, y = cy - 30;
  ctx.fillStyle = '#d5203a';
  for (const [dy, long] of [[-22, 58], [0, 76], [22, 58]]) ctx.fillRect(x - 30 - long, y + dy - 5, long, 10);
  for (const [r, colour] of [[46, '#ffffff'], [39, '#4b92db']]) { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = '74px VT323';
  ctx.fillText('T', x, y + 18);
  for (const dx of [-14, 0, 14]) ctx.fillRect(x + dx - 3, y + 24, 6, 6);
};
const comets = teamArt(cometRows, { w: '#f4f6ff', r: '#e5486a', c: '#7fe3ff', p: '#ff93d0' });
framed(0.29, 0.715, -0.535, 0.2, 0.27, 0, poster('TITANS', 'TENNESSEE', '#4b92db', '#0c2340', titans, ['#ffffff', '#d5203a', '#8a8d8f']));
framed(-2.595, 0.39, 0.84, 0.28, 0.38, 2, poster('COMETS', 'HARBOR CITY', '#2a1660', '#0a1030', comets)).rotation.y = Math.PI / 2;

// a Mets home shirt seen from the front: pinstripes, placket, and the script lettered our own way
const jerseyArt = paint(768, 920, ctx => {
  const w = 384, h = 460, blue = '#173a9a', orange = '#ff7a2a';
  ctx.scale(2, 2);                                       // drawn on a 384×460 grid, kept sharp at full size
  ctx.fillStyle = '#0b1234'; ctx.fillRect(0, 0, w, h);
  const outline = () => {
    ctx.beginPath();
    [[132, 50], [96, 62], [30, 122], [68, 180], [100, 156], [100, 404]].forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.quadraticCurveTo(192, 450, 284, 404);            // rounded hem
    for (const [x, y] of [[284, 156], [316, 180], [354, 122], [288, 62], [252, 50]]) ctx.lineTo(x, y);
    ctx.quadraticCurveTo(192, 92, 132, 50);
    ctx.closePath();
  };
  outline(); ctx.fillStyle = '#f3f5fc'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#5570c4';
  for (let x = 40; x < w; x += 22) ctx.fillRect(x, 0, 2, h);
  ctx.fillStyle = '#f3f5fc'; ctx.fillRect(180, 60, 24, h);
  ctx.fillStyle = blue;
  ctx.fillRect(179, 60, 3, h); ctx.fillRect(202, 60, 3, h);
  for (let y = 108; y < 420; y += 54) { ctx.beginPath(); ctx.arc(192, y, 5, 0, 7); ctx.fill(); }
  ctx.restore();
  outline(); ctx.strokeStyle = '#2f55c4'; ctx.lineWidth = 5; ctx.stroke();
  for (const trim of [c => { c.moveTo(132, 52); c.quadraticCurveTo(192, 94, 252, 52); }, c => { c.moveTo(34, 123); c.lineTo(70, 177); }, c => { c.moveTo(350, 123); c.lineTo(314, 177); }])
    for (const [colour, width] of [[orange, 14], [blue, 7]]) { ctx.beginPath(); trim(ctx); ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke(); }
  ctx.translate(192, 196);
  ctx.rotate(-6 * DEG);
  ctx.transform(1, 0, -0.16, 1, 0, 0);
  ctx.font = '120px VT323'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const fit = 164 / ctx.measureText('Mets').width;
  ctx.scale(fit, fit);
  const tail = () => { ctx.beginPath(); ctx.moveTo(-82 / fit, 46 / fit); ctx.quadraticCurveTo(8 / fit, 66 / fit, 84 / fit, 30 / fit); ctx.quadraticCurveTo(8 / fit, 50 / fit, -82 / fit, 46 / fit); ctx.closePath(); };
  ctx.strokeStyle = orange; ctx.lineWidth = 18 / fit;
  ctx.strokeText('Mets', 0, 0); tail(); ctx.lineWidth = 9 / fit; ctx.stroke();
  ctx.fillStyle = blue;
  ctx.fillText('Mets', 0, 0); tail(); ctx.fill();
});
framed(-2.595, 1.42, -0.1, 0.82, 0.96, 0, jerseyArt, 0.3).rotation.y = Math.PI / 2;   // a real shirt's size

// left shelves: three different balls above, then a helmet, a lamp and a figure
const upperLeft = wallShelf(-2.6, 1.03, 0.72, 0.6, 90, ledBlue);
const ballStand = (parent, x, z = 0.055) => {
  add(new THREE.CylinderGeometry(0.026, 0.032, 0.012, 24), casing, x, 0.006, z, parent);
  add(new THREE.TorusGeometry(0.022, 0.004, 8, 24), silver, x, 0.016, z, parent).rotation.x = Math.PI / 2;
};

ballStand(upperLeft, -0.19);                             // american football
const football = add(new THREE.SphereGeometry(0.042, 32, 24), std(0x8a4526, 0.6), -0.19, 0.056, 0.055, upperLeft);
football.scale.set(1.55, 1, 1);
add(box(0.05, 0.004, 0.003, 0.001), white, -0.19, 0.06, 0.097, upperLeft);
for (let i = -2; i <= 2; i++) add(box(0.004, 0.018, 0.003, 0.001), white, -0.19 + i * 0.011, 0.06, 0.098, upperLeft);
for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.031, 0.0028, 6, 32), white, -0.19 + s * 0.043, 0.056, 0.055, upperLeft).rotation.y = Math.PI / 2;

ballStand(upperLeft, 0.0);                               // basketball
const hoopBall = group(0, 0.068, 0.055, 24, upperLeft);
add(new THREE.SphereGeometry(0.052, 32, 24), std(0xc4622b, 0.7), 0, 0, 0, hoopBall);
for (const [rx, ry] of [[0, 0], [0, Math.PI / 2], [Math.PI / 2, 0]]) add(new THREE.TorusGeometry(0.0522, 0.0017, 6, 48), dark, 0, 0, 0, hoopBall, false).rotation.set(rx, ry, 0);
for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.0405, 0.0016, 6, 48), dark, s * 0.033, 0, 0, hoopBall, false).rotation.y = Math.PI / 2;

ballStand(upperLeft, 0.18);                              // football with patches round its twelve points
const patchGeometry = new THREE.IcosahedronGeometry(0.048, 6);
const corners = new THREE.IcosahedronGeometry(1, 0).attributes.position;
const spots = Array.from({ length: corners.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(corners, i).normalize());
const at = patchGeometry.attributes.position, shades = [];
for (let i = 0; i < at.count; i += 3) {
  const middle = V(0, 0, 0);
  for (let k = 0; k < 3; k++) middle.add(new THREE.Vector3().fromBufferAttribute(at, i + k));
  middle.normalize();
  const v = spots.some(s => s.angleTo(middle) < 0.34) ? 0.03 : 0.75;
  for (let k = 0; k < 3; k++) shades.push(v, v, v * 1.08);
}
patchGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
add(patchGeometry, std(0xffffff, 0.5, 0.05, { vertexColors: true }), 0.18, 0.064, 0.055, upperLeft).rotation.set(0.4, 0.5, 0);

const lowerLeft = wallShelf(-2.6, 0.69, 0.76, 0.56, 90, ledPink);
const helmet = group(-0.16, 0.062, 0.06, 38, lowerLeft);
const paintShell = std(0x2f55c4, 0.22, 0.45, { side: THREE.DoubleSide });
add(new THREE.SphereGeometry(0.06, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52), paintShell, 0, 0, 0, helmet);
add(new THREE.SphereGeometry(0.06, 32, 16, Math.PI * 0.86, Math.PI * 1.28, Math.PI * 0.52, Math.PI * 0.24), paintShell, 0, 0, 0, helmet);
add(new THREE.TorusGeometry(0.0605, 0.0045, 8, 40, Math.PI), std(0xff93d0, 0.3), 0, 0, 0, helmet).rotation.y = Math.PI / 2;
for (const [y, reach] of [[-0.012, 0.08], [-0.04, 0.072]]) tube([V(-0.053, y, 0.022), V(-0.032, y - 0.003, reach - 0.012), V(0, y - 0.004, reach), V(0.032, y - 0.003, reach - 0.012), V(0.053, y, 0.022)], 0.0034, silver, helmet);
tube([V(0, -0.016, 0.081), V(0, -0.043, 0.073)], 0.0034, silver, helmet);

function lavaLamp(parent, x, z = 0.055) {
  add(new THREE.CylinderGeometry(0.018, 0.027, 0.036, 24), silver, x, 0.018, z, parent);
  add(new THREE.CylinderGeometry(0.015, 0.022, 0.09, 24), std(0x2a1058, 0.15, 0.1, { emissive: 0x7a22c8, emissiveIntensity: 0.9, transparent: true, opacity: 0.8 }), x, 0.081, z, parent, false);
  for (const [y, r] of [[0.052, 0.012], [0.08, 0.007], [0.104, 0.009]]) add(new THREE.SphereGeometry(r, 16, 12), glow('#ff7ac8', 1.3), x, y, z + 0.011, parent, false);
  add(new THREE.CylinderGeometry(0.009, 0.015, 0.022, 24), silver, x, 0.137, z, parent);
}
lavaLamp(lowerLeft, 0.03);
const orange = std(0xff9d3c, 0.4), figureShell = std(0xdfe6ff, 0.35, 0.15);   // the runner from the small TV
for (const s of [-1, 1]) add(box(0.013, 0.022, 0.018, 0.003), casing, 0.18 + s * 0.01, 0.011, 0.055, lowerLeft);
add(box(0.038, 0.034, 0.03, 0.006), orange, 0.18, 0.039, 0.055, lowerLeft);
add(box(0.052, 0.04, 0.036, 0.01), figureShell, 0.18, 0.078, 0.055, lowerLeft);
add(box(0.038, 0.018, 0.004, 0.002), std(0x16305a, 0.15, 0.4), 0.18, 0.08, 0.073, lowerLeft);
for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.0034, 8, 8), ledBlue, 0.18 + s * 0.009, 0.08, 0.076, lowerLeft, false);
add(new THREE.CylinderGeometry(0.0016, 0.0016, 0.018, 6), silver, 0.18, 0.106, 0.055, lowerLeft);
add(new THREE.SphereGeometry(0.005, 10, 8), ledPink, 0.18, 0.117, 0.055, lowerLeft, false);

// right shelves: a cup, a console that only exists here and a headset, then four collectible cards
const upperRight = wallShelf(0.57, 0.43, -0.55, 0.4, 0, ledPink);
add(box(0.05, 0.018, 0.04, 0.003), casing, -0.14, 0.009, 0.055, upperRight);
const profile = [[0.009, 0], [0.005, 0.01], [0.005, 0.02], [0.021, 0.036], [0.028, 0.072], [0.025, 0.074], [0, 0.066]].map(([r, y]) => new THREE.Vector2(r, y));
add(new THREE.LatheGeometry(profile, 24), gold, -0.14, 0.018, 0.055, upperRight);
for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.014, 0.0028, 8, 16, Math.PI), gold, -0.14 + s * 0.025, 0.072, 0.055, upperRight).rotation.z = -s * Math.PI / 2;
add(box(0.076, 0.01, 0.045, 0.003), casing, -0.03, 0.005, 0.05, upperRight);
add(new THREE.CylinderGeometry(0.052, 0.052, 0.034, 6), std(0x333a5c, 0.32, 0.4), -0.03, 0.056, 0.05, upperRight).rotation.x = Math.PI / 2;
add(new THREE.TorusGeometry(0.025, 0.003, 8, 6), ledPink, -0.03, 0.056, 0.068, upperRight, false);
add(new THREE.CircleGeometry(0.008, 6), ledBlue, -0.03, 0.056, 0.0678, upperRight, false);
const band = std(0x252c45, 0.35, 0.4);
add(new THREE.CylinderGeometry(0.022, 0.026, 0.008, 20), casing, 0.11, 0.004, 0.055, upperRight);
add(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 8), silver, 0.11, 0.055, 0.055, upperRight);
add(new THREE.TorusGeometry(0.036, 0.0065, 10, 32, Math.PI), band, 0.11, 0.07, 0.055, upperRight);
for (const s of [-1, 1]) {
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 24), band, 0.11 + s * 0.036, 0.066, 0.055, upperRight).rotation.z = Math.PI / 2;
  add(new THREE.TorusGeometry(0.01, 0.0017, 6, 24), ledBlue, 0.11 + s * 0.047, 0.066, 0.055, upperRight, false).rotation.y = Math.PI / 2;
}

function foil(map) {                                     // card face with a slow holographic sweep
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float time; varying vec2 vUv;
      void main() {
        float run = vUv.x * 0.8 + vUv.y * 0.5 - time * 0.22;
        float sweep = smoothstep(0.16, 0.0, abs(fract(run) - 0.5));
        vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (run + vec3(0.0, 0.33, 0.67)));
        gl_FragColor = vec4(texture2D(map, vUv).rgb * 0.85 + rainbow * sweep * 0.22, 1.0);
      }`
  });
  crtMaterials.push(material);
  return material;
}
const cardArt = (name, number, top, bottom, rows, colours) => paint(200, 280, (ctx, w, h) => {
  ctx.fillStyle = '#cfd8f5'; ctx.fillRect(0, 0, w, h);
  const sky = ctx.createLinearGradient(0, 10, 0, h - 10);
  sky.addColorStop(0, top); sky.addColorStop(1, bottom);
  ctx.fillStyle = sky; ctx.fillRect(9, 9, w - 18, h - 18);
  pixelArt(ctx, rows, colours, w / 2, 120, 11);
  ctx.fillStyle = '#070d24'; ctx.fillRect(9, h - 62, w - 18, 53);
  ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = '40px VT323';
  ctx.textAlign = 'left'; ctx.fillText(name, 20, h - 34);
  ctx.textAlign = 'right'; ctx.fillStyle = '#7fe3ff'; ctx.fillText(number, w - 20, h - 34);
});
const skin = '#e8b48c';
const cards = [
  cardArt('ACE', '#21', '#2b4fb8', '#0b1540', ['..cccc......', '..cccccc....', '..ssss....w.', '...ss....ss.', '..jjjj..ss..', '.sjjjjjss...', '.s.jjj......', '...pppp.....', '..pp..pp....', '.pp....pp...', '.kk....kk...'],
    { c: '#ff93d0', s: skin, w: '#ffffff', j: '#e8edff', p: '#c3cdee', k: '#10142a' }),
  cardArt('DUNK', '#09', '#6b2fb0', '#1a0b3a', ['.......bbb..', '......bbbbb.', '......bbbbb.', '..hhh.ssb...', '..sss.ss....', '..ssssss....', '...jjjj.....', '..sjjjj.....', '.ss.pppp....', '...pp..pp...', '..kk....kk..'],
    { b: '#e8792f', h: '#22140e', s: skin, j: '#7fe3ff', p: '#2b4fb8', k: '#10142a' }),
  cardArt('KICK', '#10', '#14707a', '#062028', ['...hhh......', '..hhhhh.....', '...sss......', '.s.jjj......', '.ssjjjss....', '...jjj.s....', '...ppp......', '...pp.ppp...', '...pp...ppkk', '...kk....kk.', '.........ww.'],
    { h: '#3a2418', s: skin, j: '#ff93d0', p: '#e8edff', k: '#10142a', w: '#ffffff' }),
  cardArt('P1', '#01', '#b0386f', '#2a0b2a', ['...mmmmmm...', '..mhhhhhhm..', '.mmsssssshm.', '.mmskssksmm.', '.mmssssssmm.', '....ssss....', '..jjjjjjjj..', '.jjjjjjjjjj.', '.jjggggggjj.', '..sgwggxgs..', '...gggggg...'],
    { m: '#10142a', h: '#3a2418', s: skin, k: '#10142a', j: '#2b4fb8', g: '#3b4470', w: '#7fe3ff', x: '#ff93d0' })
];
const lowerRight = wallShelf(0.57, 0.19, -0.55, 0.4, 0, ledBlue);
cards.forEach((art, i) => {
  const x = -0.141 + i * 0.094;
  add(box(0.07, 0.014, 0.034, 0.003), casing, x, 0.007, 0.066, lowerRight);
  const card = group(x, 0.012, 0.07, 0, lowerRight);
  card.rotation.x = -0.13;
  add(box(0.084, 0.117, 0.006, 0.002), std(0x9fb0e8, 0.15, 0.6), 0, 0.0585, 0, card);
  add(new THREE.PlaneGeometry(0.078, 0.109), foil(art), 0, 0.0585, 0.0036, card, false);
});

// plants: four different kinds
const soil = std(0x120d0b, 0.95, 0);
const leafGreens = [0x2f8f66, 0x1f7358, 0x3aa878].map(c => std(c, 0.55, 0.02, { side: THREE.DoubleSide, emissive: 0x0a2419 }));
function leafGeometry(curl) {                            // base at the origin, tip at y = 1
  const g = new THREE.PlaneGeometry(1, 1, 4, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
    const half = Math.pow(Math.sin(Math.PI * Math.min(0.97, v * 0.92 + 0.04)), 0.8) * 0.5;
    p.setXYZ(i, u * half, v, curl * v * v + Math.abs(u) * half * 0.3);
  }
  g.computeVertexNormals();
  return g;
}
const broadLeaf = leafGeometry(0.22), sharpLeaf = leafGeometry(-0.12);
function potted(parent, radius, height, material) {
  add(new THREE.CylinderGeometry(radius, radius * 0.74, height, 24), material, 0, height / 2, 0, parent);
  add(new THREE.TorusGeometry(radius, radius * 0.07, 8, 32), material, 0, height, 0, parent).rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(radius * 0.94, 24), soil, 0, height - 0.002, 0, parent, false).rotation.x = -Math.PI / 2;
}

const monstera = group(-1.64, -0.95, -0.02);             // big one on the floor between cabinet and shelf unit
potted(monstera, 0.15, 0.4, navy);
add(new THREE.TorusGeometry(0.146, 0.004, 8, 40), ledPink, 0, 0.33, 0, monstera, false).rotation.x = Math.PI / 2;
for (let i = 0; i < 17; i++) {
  const turn = i * 2.399, reach = 0.035 + (i % 4) * 0.033, rise = 0.6 + (i % 6) * 0.098;
  const end = V(Math.sin(turn) * reach, rise, Math.cos(turn) * reach);
  tube([V(0, 0.39, 0), V(end.x * 0.35, (0.39 + rise) / 2 + 0.03, end.z * 0.35), end], 0.0045, leafGreens[1], monstera);
  const holder = group(end.x, end.y, end.z, turn / DEG, monstera);
  const leaf = add(broadLeaf, leafGreens[i % 3], 0, 0, 0, holder);
  leaf.scale.set(0.15 + (i % 3) * 0.022, 0.18 + (i % 5) * 0.014, 0.17);
  leaf.rotation.x = 0.75 + (i % 3) * 0.3 - (i % 6) * 0.08;
}

const hanging = group(-1.72, 1.55, -0.42);                // trailing vine from the ceiling
add(new THREE.SphereGeometry(0.085, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ceramic, 0, 0.085, 0, hanging);
add(new THREE.TorusGeometry(0.085, 0.006, 8, 32), ceramic, 0, 0.085, 0, hanging).rotation.x = Math.PI / 2;
for (let i = 0; i < 3; i++) {
  const a = i * 2.094 + 0.4;
  tube([V(Math.sin(a) * 0.082, 0.09, Math.cos(a) * 0.082), V(0, 0.36, 0)], 0.0022, dark, hanging);
}
tube([V(0, 0.36, 0), V(0, 0.82, 0)], 0.0022, dark, hanging);
[[0.3, 0.36], [1.2, 0.22], [2.4, 0.44], [3.4, 0.28], [4.5, 0.4], [5.6, 0.18]].forEach(([a, drop], k) => {
  const sx = Math.sin(a), sz = Math.cos(a);
  const vine = new THREE.CatmullRomCurve3([V(sx * 0.04, 0.08, sz * 0.04), V(sx * 0.1, 0.1, sz * 0.1), V(sx * 0.125, 0.02 - drop * 0.35, sz * 0.125), V(sx * 0.11, 0.05 - drop, sz * 0.11)]);
  add(new THREE.TubeGeometry(vine, 24, 0.0026, 6), leafGreens[1], 0, 0, 0, hanging);
  for (let i = 1; i < 9; i++) {
    const t = i / 9, at = vine.getPointAt(t);
    const leaf = add(broadLeaf, leafGreens[(i + k) % 3], at.x, at.y, at.z, hanging);
    leaf.scale.setScalar(0.052 - t * 0.012);
    leaf.rotation.set(2.3, a + (i % 2 ? 1.1 : -1.1), 0, 'YXZ');
  }
});
for (let i = 0; i < 9; i++) {                            // a tuft on top of the pot
  const leaf = add(broadLeaf, leafGreens[i % 3], 0, 0.09, 0, hanging);
  leaf.scale.setScalar(0.075);
  leaf.rotation.set(0.5 + (i % 3) * 0.3, i * 0.7, 0, 'YXZ');
}

const cactus = group(0.645, 0, -0.2);                    // on the shelf top, right of the big set
potted(cactus, 0.045, 0.062, std(0x8f2f66, 0.4, 0.1));
const spine = std(0x3f9a68, 0.7, 0, { emissive: 0x05160e });
add(new THREE.CapsuleGeometry(0.02, 0.09, 6, 16), spine, 0, 0.125, 0, cactus);
for (const [s, y] of [[-1, 0.11], [1, 0.135]]) {
  add(new THREE.CapsuleGeometry(0.0095, 0.02, 4, 12), spine, s * 0.028, y, 0, cactus).rotation.z = Math.PI / 2;
  add(new THREE.CapsuleGeometry(0.0095, 0.032, 4, 12), spine, s * 0.041, y + 0.022, 0, cactus);
}
add(new THREE.SphereGeometry(0.009, 12, 8), glow('#ff93d0', 0.9), 0, 0.195, 0, cactus, false);

const succulent = group(-1.29, 0, -0.17);                // small rosette at the far end of the shelf top
potted(succulent, 0.045, 0.045, ceramic);
for (let i = 0; i < 18; i++) {
  const ring = i < 8 ? 0 : i < 14 ? 1 : 2;
  const leaf = add(sharpLeaf, leafGreens[ring === 0 ? 1 : 2], 0, 0.047, 0, succulent);
  leaf.scale.set(0.028 - ring * 0.004, 0.058 - ring * 0.01, 0.05);
  leaf.rotation.set(1.15 - ring * 0.42, i * 2.399, 0, 'YXZ');
}

// string lights along the left soffit and the back wall, with shapes of their own:
// a heart, a star, the little runner, a d-pad, a moon and a coin
const strand = [V(-2.36, 1.97, 1.2), V(-2.36, 1.93, 0.82), V(-2.36, 1.98, 0.45), V(-2.36, 1.93, 0.08), V(-2.38, 1.97, -0.3), V(-2.3, 1.95, -0.5), V(-1.9, 1.86, -0.52), V(-1.45, 1.82, -0.52), V(-1.05, 1.8, -0.52)];
const wire = new THREE.CatmullRomCurve3(strand);
add(new THREE.TubeGeometry(wire, 160, 0.0028, 6), dark, 0, 0, 0, scene, false);
const bulbMaps = [
  ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...', '........'],
  ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '##....##', '........'],
  ['...#....', '..####..', '.#.##.#.', '.######.', '..####..', '.######.', '..#..#..', '........'],
  ['..###...', '..###...', '########', '########', '########', '..###...', '..###...', '........'],
  ['...###..', '..###...', '.###....', '.###....', '.###....', '..###..#', '...####.', '........'],
  ['..####..', '.##..##.', '##.##.##', '##.##.##', '##.##.##', '##.##.##', '.##..##.', '..####..']
].map(rows => {
  const map = paint(64, 64, ctx => pixelArt(ctx, rows, { '#': '#ffffff' }, 32, 32, 8));
  map.magFilter = THREE.NearestFilter;
  return map;
});
const lampCap = new THREE.CylinderGeometry(0.004, 0.006, 0.014, 8), lampFace = new THREE.PlaneGeometry(0.056, 0.056);
const lamps = [];
for (let i = 0; i <= 26; i++) {
  const at = wire.getPointAt(i / 26);
  add(lampCap, dark, at.x, at.y - 0.007, at.z, scene, false);
  const colour = new THREE.Color(['#ff93d0', '#7fe3ff', '#a58bff', '#dfe9ff'][i % 4]);
  const material = new THREE.MeshBasicMaterial({ map: bulbMaps[i % 6], alphaTest: 0.5, color: colour.clone().multiplyScalar(1.6) });
  add(lampFace, material, at.x, at.y - 0.038, at.z, scene, false).lookAt(CAM.pos);
  lamps.push({ material, colour });
}

// a wall clock on Jakarta time, under the lights: the sky in it follows the hour there
const clockArt = document.createElement('canvas');
clockArt.width = 512; clockArt.height = 288;
const clockTexture = new THREE.CanvasTexture(clockArt);
clockTexture.colorSpace = THREE.SRGBColorSpace;
clockTexture.anisotropy = 8;
const wallClock = group(-2.594, 1.365, 0.72, 90);        // clear of the jersey frame and the balls below
wallClock.scale.setScalar(0.9);
add(box(0.545, 0.325, 0.026, 0.01), std(0x0a0c15, 0.3, 0.4), 0, 0, 0, wallClock);
add(new THREE.PlaneGeometry(0.5, 0.281), new THREE.MeshBasicMaterial({ map: clockTexture }), 0, 0, 0.0142, wallClock, false);
for (const [x, colour] of [[-0.262, ledBlue], [0.262, ledPink]]) add(new THREE.BoxGeometry(0.006, 0.25, 0.006), colour, x, 0, 0.015, wallClock, false);

function drawClock(t) {
  const ctx = clockArt.getContext('2d');
  const hour = Number(t.hour) + Number(t.minute) / 60;
  const night = hour < 5.5 || hour >= 18.5;
  const [top, low] = night ? ['#040a22', '#1a2f75'] : hour < 7 ? ['#262a78', '#ff8fb4'] : hour < 16 ? ['#1c4fbe', '#7cc4ff'] : ['#33207a', '#ff7f92'];
  const sky = ctx.createLinearGradient(0, 0, 0, 288);
  sky.addColorStop(0, top); sky.addColorStop(1, low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 288);
  if (night) for (let i = 0; i < 46; i++) { ctx.fillStyle = i % 5 ? '#6c82c8' : '#ffffff'; ctx.fillRect((i * 97 + 31) % 508, (i * 53) % 190, 3, 3); }
  // the sun or the moon on its way across, 6 to 18 and 18 to 6
  const gone = (hour + 18) % 12 / 12;
  const x = 40 + gone * 432, y = 128 - Math.sin(gone * Math.PI) * 92;
  ctx.fillStyle = night ? '#e9f1ff' : '#fff4c8';
  ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.fill();
  if (night) { ctx.fillStyle = top; ctx.beginPath(); ctx.arc(x + 9, y - 6, 15, 0, 7); ctx.fill(); }

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.font = '150px VT323';
  const time = `${t.hour}:${t.minute}:${t.second}`;
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(3,7,24,.7)'; ctx.strokeText(time, 256, 92);
  ctx.fillStyle = '#35d0ff'; ctx.fillText(time, 252, 92);
  ctx.fillStyle = '#ff3c8c'; ctx.fillText(time, 260, 92);
  ctx.fillStyle = '#ffffff'; ctx.fillText(time, 256, 92);
  ctx.font = '38px VT323'; ctx.lineWidth = 7;
  const day = `${t.weekday} ${t.day} ${t.month} · JAKARTA`.toUpperCase();
  ctx.strokeText(day, 256, 172); ctx.fillText(day, 256, 172);

  // the city line, with the National Monument
  [[0, 46, 52], [48, 34, 76], [84, 52, 42], [138, 28, 64], [168, 60, 36], [232, 40, 56], [276, 56, 32], [334, 36, 70], [452, 26, 44], [480, 32, 62]].forEach(([bx, w, h], i) => {
    ctx.fillStyle = '#070d2a'; ctx.fillRect(bx, 288 - h, w, h);
    for (let row = 0; row * 12 < h - 14; row++) for (let col = 0; col * 12 < w - 10; col++) {
      const lit = night && (i * 7 + row * 3 + col * 5) % 6 < 2;
      ctx.fillStyle = lit ? (i % 2 ? '#ffe9a8' : '#7fe3ff') : '#1d2a5e';
      ctx.fillRect(bx + 6 + col * 12, 288 - h + 7 + row * 12, 5, 5);
    }
  });
  const shape = (colour, points) => {
    ctx.fillStyle = colour; ctx.beginPath();
    points.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.fill();
  };
  shape('#c9d6ff', [[388, 258], [444, 258], [434, 270], [398, 270]]);
  shape('#8fa3e6', [[402, 270], [430, 270], [434, 288], [398, 288]]);
  shape('#eef3ff', [[412, 258], [420, 258], [418, 208], [414, 208]]);
  shape('#c9d6ff', [[408, 208], [424, 208], [424, 213], [408, 213]]);
  shape('#ffd45a', [[416, 188], [423, 199], [416, 208], [409, 199]]);
  clockTexture.needsUpdate = true;
}
let clockShown = '';
function tickClock() {                                  // true when the second has changed
  const t = window.jakarta();
  if (`${t.hour}${t.minute}${t.second}` === clockShown) return false;
  clockShown = `${t.hour}${t.minute}${t.second}`;
  drawClock(t);
  return true;
}
tickClock();

// the chair, pulled out and facing the sets
function chair(x, z, yaw) {
  const g = group(x, -0.95, z, yaw);
  const fabric = std(0x2a3463, 0.72, 0.05), trim = std(0x11152c, 0.45, 0.25);
  const cyan = std(0x7fe3ff, 0.45, 0.1, { emissive: 0x2a7f9a, emissiveIntensity: 0.55 });
  const pink = std(0xff93d0, 0.6, 0.05, { emissive: 0x6b2450, emissiveIntensity: 0.5 });
  for (let i = 0; i < 5; i++) {
    const leg = group(0, 0.075, 0, i * 72, g);
    add(box(0.05, 0.03, 0.3, 0.012), trim, 0, 0, 0.15, leg);
    add(new THREE.SphereGeometry(0.032, 16, 12), dark, 0, -0.042, 0.29, leg);
  }
  add(new THREE.CylinderGeometry(0.032, 0.042, 0.34, 20), silver, 0, 0.255, 0, g);
  add(box(0.26, 0.05, 0.26, 0.02), trim, 0, 0.43, 0, g);
  add(box(0.46, 0.09, 0.47, 0.035), fabric, 0, 0.5, 0.01, g);
  for (const s of [-1, 1]) {
    add(box(0.08, 0.12, 0.46, 0.035), fabric, s * 0.235, 0.52, 0.01, g);
    add(box(0.035, 0.22, 0.05, 0.012), trim, s * 0.31, 0.58, -0.05, g);
    add(box(0.08, 0.04, 0.28, 0.018), dark, s * 0.31, 0.705, 0.01, g);
  }
  const back = group(0, 0.53, -0.235, 0, g);
  back.rotation.x = -0.12;
  const shape = new THREE.Shape();
  shape.moveTo(-0.2, 0); shape.lineTo(0.2, 0); shape.lineTo(0.17, 0.2);
  shape.quadraticCurveTo(0.29, 0.4, 0.25, 0.52); shape.lineTo(0.15, 0.59);
  shape.quadraticCurveTo(0.18, 0.74, 0.1, 0.79); shape.quadraticCurveTo(0, 0.82, -0.1, 0.79); shape.quadraticCurveTo(-0.18, 0.74, -0.15, 0.59);
  shape.lineTo(-0.25, 0.52); shape.quadraticCurveTo(-0.29, 0.4, -0.17, 0.2); shape.lineTo(-0.2, 0);
  for (const s of [-1, 1]) {
    const slotHole = new THREE.Path();
    slotHole.absellipse(s * 0.082, 0.6, 0.028, 0.016, 0, Math.PI * 2, true, 0);
    shape.holes.push(slotHole);
  }
  add(new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelThickness: 0.024, bevelSize: 0.018, bevelSegments: 4, curveSegments: 10 }), fabric, 0, 0, -0.03, back);
  const piping = shape.getPoints(5).map(p => V(p.x * 0.88, 0.41 + (p.y - 0.41) * 0.92, 0.058));
  for (const zed of [0.058, -0.058]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(piping.map(p => V(p.x, p.y, zed)), true, 'catmullrom', 0.2), 220, 0.0065, 8, true), cyan, 0, 0, 0, back);
  add(box(0.21, 0.095, 0.05, 0.028), pink, 0, 0.69, 0.072, back);
  add(box(0.25, 0.11, 0.055, 0.028), pink, 0, 0.21, 0.07, back);
  decal(words('RVL', { w: 256, h: 128, size: 100, color: '#14265e' }), 0.09, 0.045, 0, 0.69, 0.098, back);
  contact(x, -0.95, z, 0.85, 0.85);
}
chair(-1.63, 0.7, 128);

// an LED strip under the shelf unit so the floor and the chair do not fall to black
add(new THREE.BoxGeometry(2.06, 0.008, 0.008), ledBlue, -0.305, -0.492, 0.103, scene, false);

// ───────────── lights ─────────────
RectAreaLightUniformsLib.init();
const point = (color, intensity, x, y, z, distance = 4) => {
  const light = new THREE.PointLight(color, intensity, distance, 2);
  light.position.set(x, y, z);
  scene.add(light);
};
scene.add(new THREE.HemisphereLight(0x3f74d8, 0x03050b, 0.5));
for (const [x, y] of [[-0.42, 1.24], [-0.12, 1.2], [0.14, 1.15]]) point(0x3a86ff, 0.42, x, y, -0.03);
point(0x0a6cff, 1.9, 0.62, 0.98, -0.26);          // the bright wall behind the figure
point(0x0b76d8, 1.2, -0.55, 1.45, -0.2);
point(0x1b6f9e, 2.8, -2.0, 1.2, 0.5);             // teal fill on the left wall
point(0xff2456, 0.42, 0.6, 0.42, -0.2, 1.7);      // red rim down the right side of the big set
point(0xff2456, 0.12, 0.45, 0.86, -0.14, 1.2);
point(0x2a7bff, 0.5, -0.7, 0.62, 0.55, 2.2);
point(0xc070ff, 0.3, 0.62, 0.34, -0.26, 1.1);      // shelf lamps right of the big set
point(0x6fb6ff, 1.1, -1.95, 0.9, 0.95, 2.2);      // and on the left wall
point(0xff7ac8, 0.85, -1.15, 0.3, 1.15, 1.8);      // rim light on the chair
point(0x6fe8d0, 0.28, -1.45, 0.08, 0.35, 1.0);      // picks out the plant
point(0x4fa8ff, 0.3, -1.3, -0.6, 0.45, 1.4);       // spill from the strip under the shelf unit

const key = new THREE.SpotLight(0x86b4ff, 2.6, 6, 0.85, 0.9, 2);
key.position.set(0.15, 1.75, 1.35);
key.target.position.set(-0.45, 0.15, -0.05);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.012;
scene.add(key, key.target);

function screenLight(color, intensity, w, h, x, y, z) {   // picture tubes lighting the shelf
  const light = new THREE.RectAreaLight(color, intensity, w, h);
  light.position.set(x, y, z);
  light.lookAt(x, y - 0.05, z + 1);
  scene.add(light);
}
screenLight(0x4fd8c4, 2.6, SCREEN.w, SCREEN.h, SCREEN.x, SCREEN.y, 0.012);
screenLight(0x9fe870, 2.2, 0.26, 0.24, -0.976, 0.24, 0.03);
screenLight(0x5aa0ff, 1.1, 0.32, 0.24, 0.0, 0.8, 0.075);

// ───────────── post-processing: glow, then lens softness, vignette and grain ─────────────
const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.45, 0.92));
composer.addPass(new OutputPass());
const film = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, soft: { value: 1 }, bend: { value: 0.07 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, soft, bend; uniform vec2 res; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      float r = length((vUv - vec2(0.5, 0.48)) * vec2(min(res.x / res.y, 1.5), 1.0));
      vec2 d = vUv - 0.5, shape = vec2(res.x / res.y, 1.0);
      float r2 = dot(d * shape, d * shape) / dot(0.5 * shape, 0.5 * shape);
      vec2 uv = 0.5 + d * (1.0 + bend * r2) / (1.0 + bend);       // fisheye: corners stay put, centre swells
      vec2 fringe = d * r2 * bend * 0.035;
      vec3 c = vec3(texture2D(tDiffuse, uv + fringe).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - fringe).b);
      float k = soft * smoothstep(0.42, 0.95, r) * res.y * 0.0032;
      if (k > 0.3) {
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; c += texture2D(tDiffuse, uv + vec2(cos(a), sin(a)) * k / res).rgb; }
        c /= 9.0;
      }
      c *= mix(1.0, 0.45, smoothstep(0.4, 1.05, r));
      c += vec3(0.002, 0.009, 0.028) * (1.0 - c);
      c += (hash(vUv + fract(time)) - 0.5) * 0.02;
      gl_FragColor = vec4(c, 1.0);
    }`
});
composer.addPass(film);

// ───────────── camera: the photo's viewpoint, then walking up to the main screen ─────────────
const restTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(CAM.pitch * DEG, CAM.yaw * DEG, CAM.roll * DEG, 'YXZ'));
const frontTurn = new THREE.Quaternion();
const front = new THREE.Vector3();
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
let view, dirty = true;

function resize() {
  const w = room.clientWidth, h = room.clientHeight, a = w / h;
  const ratio = Math.min(devicePixelRatio, 1.6);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
  film.uniforms.res.value.set(w * ratio, h * ratio);

  // Which part of the 1333×2000 photo must stay in the window
  const px = 690, py = a > 1 ? 858 : 862;
  const hh = Math.max(a > 1 ? 900 : 970, 640 / a, a > 1 ? 1550 / a : 0), hw = hh * a;   // 1500: keep the wall signs on 4:3 screens
  const fw = hw + Math.abs(px - 666.5), fh = hh + Math.abs(py - 1000);   // full frustum around the lens axis
  view = {
    a,
    fov: 2 * Math.atan(fh / CAM.focal) / DEG,
    window: [2 * fw, 2 * fh, px - 666.5 + fw - hw, py - 1000 + fh - hh, 2 * hw, 2 * hh],
    // fill a wide window with the screen; on a phone show the whole set (0.683 m wide) instead of cropping it
    close: (a >= 1 ? 0.86 * Math.min(SCREEN.h, SCREEN.w / a) : 1.04 * 0.683 / a) / (2 * Math.tan(20 * DEG))
  };
  dirty = true;
}

function aim(p) {
  const t = clamp(p / 0.85);
  const e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
  const end = [1000 * view.a, 1000, 0, 0, 1000 * view.a, 1000];
  camera.fov = view.fov + (40 - view.fov) * e;
  camera.setViewOffset(...view.window.map((v, i) => v + (end[i] - v) * e));
  camera.position.lerpVectors(CAM.pos, front.set(SCREEN.x, SCREEN.y, SCREEN.z + view.close), e);
  camera.quaternion.slerpQuaternions(restTurn, frontTurn, e);
  // a little head movement with the pointer, so the room reads as deep
  const k = 1 - e;
  camera.translateX(pointer.sx * 0.03 * k);
  camera.translateY(-pointer.sy * 0.022 * k);
  camera.rotateY(pointer.sx * 0.02 * k);
  camera.rotateX(pointer.sy * 0.014 * k);
}

let eased = 0;
function render(ms) {
  requestAnimationFrame(render);
  const { zooming, visible } = state;
  const covered = document.documentElement.classList.contains('inside') || document.querySelector('dialog[open]');   // no drawing behind the terminal
  if (visible && !covered && tickClock()) dirty = true;   // the wall clock keeps time either way
  if (!visible || (!zooming && !dirty) || (!dirty && covered)) return;
  eased = zooming ? eased + (state.p - eased) * 0.2 : 0;   // the walk glides rather than stepping with each scroll event
  const p = eased;                                  // motion off: the camera stays put
  const t = zooming ? ms / 1000 : 2.2;              // motion off: one still picture
  pointer.sx += ((zooming ? pointer.x : 0) - pointer.sx) * 0.06;
  pointer.sy += ((zooming ? pointer.y : 0) - pointer.sy) * 0.06;
  screens.update(t, clamp((p - 0.5) / 0.32), !zooming);
  if (zooming) lamps.forEach(({ material, colour }, i) => material.color.copy(colour).multiplyScalar(1.5 + 0.4 * Math.sin(t * 2.4 + i * 1.9)));
  for (const material of crtMaterials) material.uniforms.time.value = t;
  film.uniforms.time.value = t;
  film.uniforms.soft.value = 1 - clamp(p * 2);
  film.uniforms.bend.value = 0.07 + 0.1 * clamp((p - 0.4) / 0.45);
  aim(p);
  composer.render();
  dirty = false;
  room.classList.add('ready');
}

// Click the neon sign to walk in. Every TV is a hidden way into the games.
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function bent(x, y) {                                   // same curve as the film shader (0..1, y up)
  const a = canvas.clientWidth / canvas.clientHeight, dx = x - 0.5, dy = y - 0.5;
  const k = film.uniforms.bend.value, s = (1 + k * 4 * (dx * dx * a * a + dy * dy) / (a * a + 1)) / (1 + k);
  return [0.5 + dx * s, 0.5 + dy * s];
}
function pick(event) {
  const [x, y] = bent(event.offsetX / canvas.clientWidth, 1 - event.offsetY / canvas.clientHeight);
  ndc.set(x * 2 - 1, y * 2 - 1);
  raycaster.setFromCamera(ndc, camera);
  let object = raycaster.intersectObjects(scene.children, true)[0]?.object;
  while (object && !object.userData.go) object = object.parent;
  return object?.userData;
}
canvas.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  pointer.x = event.offsetX / canvas.clientWidth * 2 - 1;
  pointer.y = event.offsetY / canvas.clientHeight * 2 - 1;
  canvas.style.cursor = pick(event) ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => { pointer.x = pointer.y = 0; });
canvas.addEventListener('click', event => {
  const hit = pick(event);
  // catch the portrait while it is on a set and you get the secret signal instead of the game
  if (hit) window.goTo(hit.feed && hit.feed === screens.cameo ? 'signal' : hit.go, hit.game);
});

addEventListener('resize', resize);
resize();
renderer.shadowMap.needsUpdate = true;
requestAnimationFrame(render);
