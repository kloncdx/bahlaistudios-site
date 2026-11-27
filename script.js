import * as THREE from 'three';

/* =========================================================
   BLUEPRINT SCENE
   1) Real paper footage (with the blueprint printed on it): a
      crumpled ball opens into a wrinkled flat sheet
   2) The wrinkles smooth out into the 3D blueprint (where coins land)
   ========================================================= */

/* ----- Settings ----- */
const PAPER_W = 16;               // blueprint width (3D units)
const PAPER_H = 16 / 1.3524;      // blueprint height (matches the real paper's shape)
const FRAME_MARGIN = 1.2;         // space around the flat paper (1 = edge to edge)
const PAPER_OFFSET_Y = -0.6;      // moves the paper down, away from the menu bar
const UNCRUMPLE_END = 0.8;        // share of the section's scroll used by the animation
const FOOTAGE_END = 0.82;         // share of the animation spent on the real paper footage
const ZOOM_START = 1.8;           // how close-up the ball starts (1 = no zoom)

// Measurements of the paper footage (pixels inside each frame image)
const FRAMES = {
  count: 11,
  folder: 'frames/',
  sheet: [251, 194, 1199, 895],   // where the flat sheet sits in the final frame
  ball: [715, 541],               // center of the crumpled ball in the first frame
};

const section = document.getElementById('blueprint');
const canvas = document.getElementById('blueprint-canvas');
const frameCanvas = document.getElementById('paper-frames');
const fctx = frameCanvas.getContext('2d');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ----- 3D renderer, scene, camera, lights ----- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(-7, 9, 8);
scene.add(sun);

// Where the flat 3D sheet sits on screen (in CSS pixels)
const sheetRect = { x: 0, y: 0, w: 0, h: 0 };

function resize() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const needH = Math.max(PAPER_H * FRAME_MARGIN, (PAPER_W * FRAME_MARGIN) / camera.aspect);
  const dist = needH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, 0, dist);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();

  // Find the sheet's corners on screen so the footage lines up with it
  const tl = new THREE.Vector3(-PAPER_W / 2, PAPER_H / 2 + PAPER_OFFSET_Y, 0).project(camera);
  const br = new THREE.Vector3(PAPER_W / 2, -PAPER_H / 2 + PAPER_OFFSET_Y, 0).project(camera);
  sheetRect.x = ((tl.x + 1) / 2) * w;
  sheetRect.y = ((1 - tl.y) / 2) * h;
  sheetRect.w = ((br.x - tl.x) / 2) * w;
  sheetRect.h = ((tl.y - br.y) / 2) * h;

  const dpr = Math.min(window.devicePixelRatio, 2);
  frameCanvas.width = Math.round(w * dpr);
  frameCanvas.height = Math.round(h * dpr);
  lastT = -1; // redraw
}

/* ----- Blueprint drawing (the paper's printed design) ----- */
function makeBlueprintTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = Math.round(2048 * (PAPER_H / PAPER_W));
  const g = c.getContext('2d');
  const W = c.width;
  const H = c.height;

  const bg = g.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.7);
  bg.addColorStop(0, '#24508C');
  bg.addColorStop(1, '#1B3A6B');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1;
  for (let x = 0; x <= W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  g.strokeStyle = 'rgba(255,255,255,0.13)';
  for (let x = 0; x <= W; x += 160) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 160) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 4;
  g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 1.5;
  g.strokeRect(56, 56, W - 112, H - 112);

  const cx = W / 2;
  const cy = H / 2 - 30;
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 420, 0, Math.PI * 2); g.stroke();
  g.setLineDash([8, 12]);
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.beginPath(); g.arc(cx, cy, 335, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.beginPath(); g.moveTo(cx - 520, cy); g.lineTo(cx + 520, cy); g.stroke();
  g.beginPath(); g.moveTo(cx, cy - 520); g.lineTo(cx, cy + 520); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 3;
  [[cx - 420, cy, 0], [cx + 420, cy, 0], [cx, cy - 420, 1], [cx, cy + 420, 1]].forEach(([x, y, v]) => {
    g.beginPath();
    if (v) { g.moveTo(x - 22, y); g.lineTo(x + 22, y); } else { g.moveTo(x, y - 22); g.lineTo(x, y + 22); }
    g.stroke();
  });

  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.font = '500 20px Inter, sans-serif';
  g.fillText('DWG NO. BAS-001', 84, 100);

  const bw = 560, bh = 170;
  const bx = W - 56 - bw, by = H - 56 - bh;
  g.fillStyle = 'rgba(13,29,54,0.35)';
  g.fillRect(bx, by, bw, bh);
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 2;
  g.strokeRect(bx, by, bw, bh);
  g.beginPath(); g.moveTo(bx, by + 108); g.lineTo(bx + bw, by + 108); g.stroke();
  g.beginPath(); g.moveTo(bx + 280, by + 108); g.lineTo(bx + 280, by + bh); g.stroke();
  g.fillStyle = '#FFFFFF';
  g.font = '600 30px Inter, sans-serif';
  g.letterSpacing = '6px';
  g.fillText('BAHL AI STUDIOS', bx + 28, by + 56);
  g.letterSpacing = '0px';
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.font = '500 20px Inter, sans-serif';
  g.fillText('CUSTOM AI SYSTEMS', bx + 28, by + 88);
  g.fillText('SHEET 01 / 01', bx + 28, by + 148);
  g.fillText('REV A', bx + 308, by + 148);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.9)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/* ----- Paper footage frames ----- */
const frames = [];
let framesReady = false;
let framesFailed = false;

function loadFrames() {
  const jobs = [];
  for (let i = 0; i < FRAMES.count; i++) {
    const img = new Image();
    img.src = `${FRAMES.folder}f${String(i).padStart(2, '0')}.webp`;
    frames.push(img);
    jobs.push(img.decode());
  }
  Promise.all(jobs)
    .then(() => { framesReady = true; lastT = -1; })
    .catch(err => { console.warn('Paper frames failed to load', err); framesFailed = true; lastT = -1; });
}

// Draws the real paper at animation point vt (0 = ball, 1 = flat sheet)
function drawFootage(vt, alpha) {
  const dpr = frameCanvas.width / frameCanvas.clientWidth;
  fctx.setTransform(1, 0, 0, 1, 0, 0);
  fctx.clearRect(0, 0, frameCanvas.width, frameCanvas.height);
  if (!framesReady || alpha <= 0) return;

  const f = vt * (FRAMES.count - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(i0 + 1, FRAMES.count - 1);
  const blend = f - i0;

  // Line the footage's final sheet up with the 3D sheet, then zoom in on the ball
  const [sx0, sy0, sx1] = FRAMES.sheet;
  const s = sheetRect.w / (sx1 - sx0);
  const zoom = lerp(ZOOM_START, 1, easeInOut(vt));
  const [bx, by] = FRAMES.ball;
  const cx = sheetRect.x + (bx - sx0) * s;
  const cy = sheetRect.y + (by - sy0) * s;
  const k = s * zoom;

  fctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (cx - bx * k), dpr * (cy - by * k));
  fctx.imageSmoothingQuality = 'high';
  fctx.globalAlpha = alpha;
  fctx.drawImage(frames[i0], 0, 0);
  if (blend > 0.001 && i1 !== i0) {
    fctx.globalAlpha = alpha * blend;
    fctx.drawImage(frames[i1], 0, 0);
  }
  fctx.globalAlpha = 1;
}

/* ----- 3D flat blueprint ----- */
let paper, shadow, sheetMat;

function setSheetOpacity(o) {
  const see = o < 0.999;
  if (sheetMat.transparent !== see) { sheetMat.transparent = see; sheetMat.needsUpdate = true; }
  sheetMat.opacity = o;
  paper.visible = o > 0.001;
  shadow.visible = paper.visible;
  shadow.material.opacity = 0.6 * o;
}

// t = 0 is the crumpled ball, t = 1 is the finished 3D blueprint
function applyShape(t) {
  if (!framesReady) {
    // Still loading: show nothing. Failed: show the blueprint on its own.
    drawFootage(0, 0);
    setSheetOpacity(framesFailed ? 1 : 0);
    return;
  }
  const vt = clamp(t / FOOTAGE_END, 0, 1);
  const blend = easeInOut(clamp((t - FOOTAGE_END) / (1 - FOOTAGE_END), 0, 1));
  drawFootage(vt, 1 - blend);
  setSheetOpacity(blend);
}

/* ----- Scroll tracking ----- */
function getProgress() {
  const r = section.getBoundingClientRect();
  const total = r.height - window.innerHeight;
  return total > 0 ? clamp(-r.top / total, 0, 1) : 1;
}

let current = 0;
let lastT = -1;
let flatFired = false;

function tick() {
  requestAnimationFrame(tick);
  const r = section.getBoundingClientRect();
  if (r.bottom < 0 || r.top > window.innerHeight) return;

  const target = reduceMotion ? 1 : clamp(getProgress() / UNCRUMPLE_END, 0, 1);
  current += (target - current) * 0.12;
  if (Math.abs(target - current) < 0.0005) current = target;

  if (current !== lastT) {
    applyShape(current);
    lastT = current;
  }
  renderer.render(scene, camera);

  // Tells the coins (next step) that the blueprint is fully flat
  if (current >= 1 && !flatFired) {
    flatFired = true;
    window.dispatchEvent(new Event('blueprint-flat'));
  }
}

/* ----- Start ----- */
async function init() {
  try {
    await document.fonts.load('600 30px Inter');
    await document.fonts.load('500 20px Inter');
  } catch (e) { /* fonts failed: fall back to default fonts */ }

  sheetMat = new THREE.MeshStandardMaterial({
    map: makeBlueprintTexture(),
    roughness: 0.75,
    metalness: 0,
  });
  paper = new THREE.Mesh(new THREE.PlaneGeometry(PAPER_W, PAPER_H), sheetMat);
  paper.position.y = PAPER_OFFSET_Y;
  scene.add(paper);

  shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(PAPER_W * 1.2, PAPER_H * 1.3),
    new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
  );
  shadow.position.set(0.3, PAPER_OFFSET_Y - 0.4, -0.6);
  scene.add(shadow);

  resize();
  window.addEventListener('resize', resize);
  loadFrames();
  requestAnimationFrame(tick);
}

init();
