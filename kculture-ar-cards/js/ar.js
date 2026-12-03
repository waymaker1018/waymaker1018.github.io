// AR viewer: QR opens ar.html?id=001 -> camera tracks the card's front picture
// -> the picture pops up from the card with a name label and sparkles.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const card = window.getCard(params.get('id') || '001') || window.CARDS[0];
const cat = window.CATEGORIES[card.cat];
const brand = window.AR_CONFIG || {};
let lang = 'ko';

document.documentElement.style.setProperty('--cat', cat.color);
document.documentElement.style.setProperty('--cat-soft', cat.accent);
document.title = `${card.ko} | ${brand.BRAND_KO || 'AR 카드'}`;

// ---------- text / UI ----------
function fillText() {
  const ko = lang === 'ko';
  $('introCat').textContent = `${card.id} · ${ko ? cat.ko : cat.en}`;
  $('introName').textContent = ko ? card.ko : card.en;
  $('introEn').textContent = ko ? `${card.en} · ${card.rom}` : `${card.ko} · ${card.rom}`;
  $('introDesc').textContent = ko ? card.desc : card.descEn;
  $('hudName').textContent = ko ? card.ko : card.en;
  $('hudSub').textContent = ko ? `${card.en} · ${card.rom}` : `${card.ko} (${card.rom})`;
  $('hudDesc').textContent = ko ? card.desc : card.descEn;
  $('btnLang').textContent = ko ? 'EN' : '한';
}
fillText();

let arFailed = false;
const status = (t) => { $('status').textContent = arFailed ? '' : (t || ''); };
const hint = (show, text) => {
  if (text) $('hint').textContent = text;
  $('hint').classList.toggle('off', !show);
};

function speak() {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const ko = lang === 'ko';
  const u = new SpeechSynthesisUtterance(ko ? `${card.ko}. ${card.desc}` : `${card.en}. ${card.descEn}`);
  u.lang = ko ? 'ko-KR' : 'en-US';
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

$('btnSpeak').onclick = speak;
$('btnLang').onclick = () => { lang = lang === 'ko' ? 'en' : 'ko'; fillText(); };
$('btnBack').onclick = () => location.reload();

const art = await window.ARC.loadCardImage(card);
$('introImg').src = art.url;
$('hudThumb').src = art.url;

// ---------- 3D content shared by AR and preview ----------
function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function labelTexture() {
  return canvasTexture(1024, 280, (g, w, h) => {
    const r = 60;
    g.fillStyle = cat.color;
    g.beginPath();
    g.roundRect(8, 8, w - 16, h - 16, r);
    g.fill();
    g.lineWidth = 10; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 120px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText(card.ko, w / 2, h * 0.42);
    g.font = '600 54px "Segoe UI",sans-serif';
    g.fillText(card.en, w / 2, h * 0.78);
  });
}

function glyphTexture(ch, color) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color || '#fff';
    g.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    g.fillText(ch, w / 2, h / 2 + 6);
  });
}

function glowTexture() {
  return canvasTexture(256, 256, (g, w) => {
    const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grd.addColorStop(0, cat.accent);
    grd.addColorStop(0.5, cat.color + '88');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, w);
  });
}

// Drone show: thousands of glowing points lift off the card, fly into the shape of the
// card picture (with depth from brightness), then the real picture appears. After that the
// swarm keeps changing formation: picture -> burst sphere -> the card's Korean name -> picture.
// Everything is built from the card image itself, so it works for all 100 cards.
const GRID = 80;            // picture is sampled on an 80 x 80 grid (~6400 drones)
const DEPTH = 0.16;         // how far bright pixels come forward (relief)
const STAND = Math.PI * 0.42; // the formation stands up from the card like a pop-up page

function samplePicture(image, aspect) {
  const gx = GRID, gy = Math.max(8, Math.round(GRID * aspect));
  const cv = document.createElement('canvas');
  cv.width = gx; cv.height = gy;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, gx, gy);
  const px = g.getImageData(0, 0, gx, gy).data;
  const pts = [];
  for (let j = 0; j < gy; j++) {
    for (let i = 0; i < gx; i++) {
      const k = (j * gx + i) * 4;
      const r = px[k] / 255, gg = px[k + 1] / 255, b = px[k + 2] / 255;
      const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
      const sat = Math.max(r, gg, b) - Math.min(r, gg, b);
      pts.push({
        x: (i + 0.5) / gx - 0.5,
        y: (1 - (j + 0.5) / gy) * aspect,
        z: (lum - 0.5) * DEPTH + sat * DEPTH * 0.5,
        r, g: gg, b,
      });
    }
  }
  return pts;
}

// The card's Korean name written in light, like a drone show spelling a word.
// Long names with a space go on two lines. Returns points in a box of width 1
// (x -0.5..0.5, y 0..h) plus that height.
function sampleName(text) {
  const F = 110, PAD = 12;
  const font = `900 ${F}px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
  let lines = [text];
  if (text.length > 5 && text.includes(' ')) {
    const mid = text.length / 2;
    let cut = -1;
    for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) cut = i;
    lines = [text.slice(0, cut), text.slice(cut + 1)];
  }
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const W = Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width))) + PAD * 2;
  const LH = F * 1.15, H = Math.ceil(LH * lines.length) + PAD * 2;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  lines.forEach((l, n) => g.fillText(l, W / 2, PAD + LH * (n + 0.5)));
  const px = g.getImageData(0, 0, W, H).data;
  const pts = [];
  for (let j = 0; j < H; j += 2) {
    for (let i = 0; i < W; i += 2) {
      if (px[(j * W + i) * 4 + 3] > 140) pts.push({ x: i / W - 0.5, y: (H - j) / W });
    }
  }
  return pts.length > 60 ? { pts, h: H / W } : null; // no font at all: skip this formation
}

function buildContent(image, opts = {}) {
  const aspect = image.height / image.width; // target height when width = 1
  const root = new THREE.Group();
  const rand = window.ARC.rng(card.id + '-drones');
  const catColor = new THREE.Color(cat.color), catSoft = new THREE.Color(cat.accent);

  // Glow under the card.
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  glow.position.z = 0.002;
  root.add(glow);

  // "Stand" frame: x across, y up the standing page, z towards the viewer.
  const stand = new THREE.Group();
  stand.position.set(0, -aspect / 2, 0.02);
  stand.rotation.x = STAND;
  root.add(stand);
  stand.updateMatrix();
  const standM = stand.matrix;

  // The real picture, shown once the drones have drawn it.
  const tex = new THREE.Texture(image);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const picMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false });
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1, aspect), picMat);
  pic.position.set(0, aspect / 2, -0.01);
  stand.add(pic);

  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9 * 280 / 1024),
    new THREE.MeshBasicMaterial({ map: labelTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0 })
  );
  label.position.set(0, aspect + 0.22, 0.05);
  stand.add(label);

  // ---------- formations (all in the anchor frame, so the swarm can fly between them) ----------
  const picPts = samplePicture(image, aspect);
  const N = picPts.length;
  const v = new THREE.Vector3();
  const toAnchor = (x, y, z) => v.set(x, y, z).applyMatrix4(standM);

  const shapes = {};
  const make = () => ({ pos: new Float32Array(N * 3), col: new Float32Array(N * 3) });

  // Launch pad: scattered on the card surface.
  shapes.pad = make();
  for (let i = 0; i < N; i++) {
    shapes.pad.pos.set([(rand() - 0.5) * 1.05, (rand() - 0.5) * aspect * 1.05, 0.01 + rand() * 0.02], i * 3);
    const c = rand() < 0.5 ? catColor : catSoft;
    shapes.pad.col.set([0.55 + c.r * 0.45, 0.55 + c.g * 0.45, 0.55 + c.b * 0.45], i * 3);
  }

  // The picture, with relief.
  shapes.picture = make();
  for (let i = 0; i < N; i++) {
    const p = picPts[i];
    toAnchor(p.x, p.y, p.z);
    shapes.picture.pos.set([v.x, v.y, v.z], i * 3);
    shapes.picture.col.set([p.r, p.g, p.b], i * 3);
  }

  // A burst sphere floating above the card (Fibonacci sphere, rainbow-ish in category colours).
  shapes.sphere = make();
  const golden = Math.PI * (3 - Math.sqrt(5));
  const sc = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = golden * i;
    const R = 0.5 + (rand() - 0.5) * 0.04;
    shapes.sphere.pos.set([Math.cos(th) * r * R, Math.sin(th) * r * R, 0.75 * aspect + y * R], i * 3);
    sc.setHSL((i / N + y * 0.15 + 1) % 1, 0.85, 0.62);
    shapes.sphere.col.set([sc.r, sc.g, sc.b], i * 3);
  }

  // The card's Korean name spelled in light, centred where the picture stands,
  // coloured from the category colour to warm gold across the word.
  const name = sampleName(card.ko);
  if (name) {
    shapes.name = make();
    const gold = new THREE.Color('#ffd76a'), nc = new THREE.Color();
    const W = 0.95, y0 = (aspect - name.h * W) / 2;
    for (let i = 0; i < N; i++) {
      const p = name.pts[Math.floor(rand() * name.pts.length)];
      const jx = (rand() - 0.5) * 0.006, jy = (rand() - 0.5) * 0.006;
      toAnchor((p.x + jx) * W, y0 + (p.y + jy) * W, (rand() - 0.5) * 0.03);
      shapes.name.pos.set([v.x, v.y, v.z], i * 3);
      nc.copy(catSoft).lerp(gold, p.x + 0.5).lerp(new THREE.Color(1, 1, 1), 0.25);
      shapes.name.col.set([nc.r, nc.g, nc.b], i * 3);
    }
  }

  // ---------- the swarm ----------
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(shapes.pad.pos);
  const col = new Float32Array(shapes.pad.col);
  const size = new Float32Array(N), phase = new Float32Array(N), delay = new Float32Array(N), lift = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    size[i] = (opts.night ? 0.017 : 0.02) + rand() * 0.006;
    phase[i] = rand() * Math.PI * 2;
    delay[i] = rand();
    lift[i] = 0.15 + rand() * 0.35;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.6), 2.5);

  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uHalfH: { value: 400 }, uAlpha: { value: 0 }, uSize: { value: 1 } },
    vertexShader: `
      attribute vec3 aColor; attribute float aSize; attribute float aPhase;
      uniform float uTime, uHalfH, uSize;
      varying vec3 vColor; varying float vTw;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float worldScale = length(modelViewMatrix[0].xyz);
        gl_PointSize = max(1.5, aSize * uSize * worldScale * projectionMatrix[1][1] * uHalfH / -mv.z);
        vColor = aColor;
        vTw = 0.75 + 0.25 * sin(uTime * 5.0 + aPhase);
      }`,
    fragmentShader: `
      uniform float uAlpha;
      varying vec3 vColor; varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.0, d);
        float halo = core * core;
        vec3 c = mix(vColor * 1.25, vec3(1.0), pow(core, 5.0) * 0.7);
        gl_FragColor = vec4(c, (0.35 * core + 0.65 * halo) * 1.6 * uAlpha * vTw);
      }`,
  });
  const swarm = new THREE.Points(geo, mat);
  swarm.frustumCulled = false;
  root.add(swarm);

  // Star sparkles rising from the card.
  const sparkles = [];
  const texStar = glyphTexture('✦', cat.accent);
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStar, transparent: true, depthWrite: false }));
    const a = rand() * Math.PI * 2, d = 0.3 + rand() * 0.45;
    s.userData = { x: Math.cos(a) * d, y: Math.sin(a) * d * aspect, speed: 0.15 + rand() * 0.25, phase: rand(), size: 0.06 + rand() * 0.04 };
    s.scale.setScalar(0.001);
    root.add(s);
    sparkles.push(s);
  }

  // ---------- choreography ----------
  const fromPos = new Float32Array(N * 3), fromCol = new Float32Array(N * 3);
  let flight = null;               // { to, start, dur, spread, arc }
  let picTarget = 0, alphaTarget = 0, sizeTarget = 1, labelOn = false;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  const clamp = (x) => Math.min(1, Math.max(0, x));

  function fly(name, t, dur, spread, arc) {
    const to = shapes[name] || shapes.sphere;
    fromPos.set(pos); fromCol.set(col);
    flight = { to, start: t, dur, spread, arc, done: false };
  }

  const intro = [
    [0.0, () => { alphaTarget = 1; sizeTarget = 1.25; }],
    [0.5, (t) => fly('picture', t, 1.7, 1.0, 0.45)],
    [3.4, () => { picTarget = 1; alphaTarget = 0.35; sizeTarget = 0.7; labelOn = true; }],
  ];
  const LOOP_START = 7, LOOP = 14;
  const loop = [
    [0.0, () => { picTarget = 0; alphaTarget = 1; sizeTarget = 1.1; labelOn = false; }],
    [0.5, (t) => fly('sphere', t, 1.5, 0.5, 0.3)],
    [3.5, (t) => fly(shapes.name ? 'name' : 'picture', t, 1.6, 0.6, 0.2)],
    [7.5, (t) => fly('picture', t, 1.8, 0.7, 0.35)],
    [10.6, () => { picTarget = 1; alphaTarget = 0.35; sizeTarget = 0.7; labelOn = true; }],
  ];

  let t0 = null, lastIntro = -1, lastLoop = -1, lastCycle = -1, prev = 0;

  function reset() {
    t0 = null; lastIntro = -1; lastLoop = -1; lastCycle = -1; flight = null;
    pos.set(shapes.pad.pos); col.set(shapes.pad.col);
    geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true;
    picTarget = 0; alphaTarget = 0; sizeTarget = 1; labelOn = false;
    picMat.opacity = 0; mat.uniforms.uAlpha.value = 0; label.material.opacity = 0;
  }
  reset();

  return {
    root,
    reset,
    setViewportHeight(h) { mat.uniforms.uHalfH.value = h / 2; },
    update(t) {
      if (t0 === null) { t0 = t; prev = t; }
      const e = t - t0, dt = Math.min(0.1, t - prev);
      prev = t;

      // Timeline
      for (let k = lastIntro + 1; k < intro.length && e >= intro[k][0]; k++) { intro[k][1](t); lastIntro = k; }
      if (e >= LOOP_START) {
        const cycle = Math.floor((e - LOOP_START) / LOOP), le = (e - LOOP_START) % LOOP;
        if (cycle !== lastCycle) { lastCycle = cycle; lastLoop = -1; }
        for (let k = lastLoop + 1; k < loop.length && le >= loop[k][0]; k++) { loop[k][1](t); lastLoop = k; }
      }

      // Flight between formations: staggered start, eased, arcing up and swirling.
      if (flight && !flight.done) {
        const { to, start, dur, spread, arc } = flight;
        let all = true;
        for (let i = 0; i < N; i++) {
          const p = clamp((t - start - delay[i] * spread) / dur);
          if (p < 1) all = false;
          const q = ease(p), bump = Math.sin(Math.PI * q);
          const i3 = i * 3;
          const sw = bump * 0.08 * Math.sin(phase[i] + q * 6);
          pos[i3] = fromPos[i3] + (to.pos[i3] - fromPos[i3]) * q + sw;
          pos[i3 + 1] = fromPos[i3 + 1] + (to.pos[i3 + 1] - fromPos[i3 + 1]) * q + bump * 0.08 * Math.cos(phase[i] + q * 6);
          pos[i3 + 2] = fromPos[i3 + 2] + (to.pos[i3 + 2] - fromPos[i3 + 2]) * q + bump * arc * lift[i];
          col[i3] = fromCol[i3] + (to.col[i3] - fromCol[i3]) * q;
          col[i3 + 1] = fromCol[i3 + 1] + (to.col[i3 + 1] - fromCol[i3 + 1]) * q;
          col[i3 + 2] = fromCol[i3 + 2] + (to.col[i3 + 2] - fromCol[i3 + 2]) * q;
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aColor.needsUpdate = true;
        if (all) flight.done = true;
      }

      // Smooth fades.
      const k = 1 - Math.exp(-dt * 3);
      picMat.opacity += (picTarget - picMat.opacity) * k;
      mat.uniforms.uAlpha.value += (alphaTarget - mat.uniforms.uAlpha.value) * k;
      mat.uniforms.uSize.value += (sizeTarget - mat.uniforms.uSize.value) * k;
      mat.uniforms.uTime.value = t;
      label.material.opacity += ((labelOn ? 1 : 0) - label.material.opacity) * k;
      label.scale.setScalar(0.6 + 0.4 * label.material.opacity);
      label.position.y = aspect + 0.22 + Math.sin(t * 2) * 0.02;
      glow.material.opacity = 0.55 + Math.sin(t * 3) * 0.2;

      for (const s of sparkles) {
        const u = s.userData;
        const f = (t * u.speed + u.phase) % 1;
        s.position.set(u.x + Math.sin(t + u.phase * 6) * 0.03, u.y, 0.05 + f * 1.1);
        s.material.opacity = Math.sin(Math.PI * f) * clamp(e / 0.6);
        s.scale.setScalar(u.size * (0.6 + 0.4 * Math.sin(Math.PI * f)));
      }
    },
  };
}

// ---------- Mode 1: camera AR (MindAR image tracking) ----------
async function targetSource() {
  // A precompiled target (targets/001.mind) loads instantly; otherwise compile now.
  const pre = `targets/${card.id}.mind`;
  try {
    const res = await fetch(pre, { method: 'HEAD' });
    if (res.ok) return pre;
  } catch (e) { /* compile below */ }
  const { Compiler } = await import('mindar-image');
  const compiler = new Compiler();
  await compiler.compileImageTargets([art.img], (p) => status(`카드 그림을 준비하는 중… ${Math.round(p)}%`));
  const data = await compiler.exportData();
  return URL.createObjectURL(new Blob([data]));
}

async function startAR() {
  $('intro').hidden = true;
  $('hud').hidden = false;
  hint(false);
  status('AR을 준비하는 중…');
  try {
    const [{ MindARThree }, src] = await Promise.all([import('mindar-image-three'), targetSource()]);
    const mind = new MindARThree({
      container: $('stage'),
      imageTargetSrc: src,
      uiLoading: 'no', uiScanning: 'no', uiError: 'no',
      filterMinCF: 0.0001, filterBeta: 0.001,
    });
    const { renderer, scene, camera } = mind;
    const content = buildContent(art.img);
    // Make the show bigger than the printed picture (cards are small, often only a few cm),
    // keeping its base on the picture's bottom edge.
    const AR_SCALE = 1.8;
    const aspect = art.img.height / art.img.width;
    content.root.scale.setScalar(AR_SCALE);
    content.root.position.y = (AR_SCALE - 1) * aspect / 2;
    const anchor = mind.addAnchor(0);
    anchor.group.add(content.root);
    content.root.visible = false;
    anchor.onTargetFound = () => { content.reset(); content.root.visible = true; hint(false); status(''); };
    anchor.onTargetLost = () => { hint(true, '카드 그림을 다시 비춰 주세요'); };
    status('카메라를 켜는 중…');
    await mind.start();
    status('');
    hint(true, '카드 앞면 그림을 화면 가운데에 맞춰 주세요');
    const clock = new THREE.Clock();
    const size = new THREE.Vector2();
    renderer.setAnimationLoop(() => {
      content.setViewportHeight(renderer.getDrawingBufferSize(size).y);
      content.update(clock.getElapsedTime());
      renderer.render(scene, camera);
    });
    // Tap the screen to replay the show.
    $('stage').addEventListener('click', () => { if (content.root.visible) content.reset(); });
  } catch (err) {
    console.error(err);
    status('');
    arFailed = true;
    hint(true, '카메라를 쓸 수 없어서 3D 보기로 전환했어요');
    startPreview(true);
  }
}

// ---------- Mode 2: preview without camera ----------
function startPreview(fromAR) {
  $('intro').hidden = true;
  $('hud').hidden = false;
  if (!fromAR) hint(true, '화면을 끌어서 돌려 보세요');
  setTimeout(() => hint(false), 3500);
  const stage = $('stage');
  stage.innerHTML = '';
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1026');
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.01, 50);
  const placeCamera = () => {
    const portrait = innerWidth / innerHeight < 1;
    const d = portrait ? 4.8 : 3.4;
    camera.position.set(0, d * 0.55, d * 0.85);
    camera.lookAt(0, portrait ? 0.35 : 0.5, 0);
  };
  placeCamera();

  const world = new THREE.Group();
  world.position.y = -0.1;
  scene.add(world);

  const table = new THREE.Mesh(new THREE.CircleGeometry(2.2, 64), new THREE.MeshBasicMaterial({ color: '#1a2444' }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.003;
  world.add(table);

  // The printed card lying on the table (what the camera would see).
  const aspect = art.img.height / art.img.width;
  const baseTex = new THREE.Texture(art.img);
  baseTex.colorSpace = THREE.SRGBColorSpace; baseTex.needsUpdate = true;
  const cardBase = new THREE.Group();
  cardBase.rotation.x = -Math.PI / 2;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(1.24, aspect * 1.6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  paper.position.set(0, -aspect * 0.2, -0.001);
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(1, aspect), new THREE.MeshBasicMaterial({ map: baseTex, transparent: true, opacity: 0.35 }));
  cardBase.add(paper, flat);
  world.add(cardBase);

  const content = buildContent(art.img, { night: true });
  content.root.rotation.x = -Math.PI / 2;
  world.add(content.root);

  // A few stars in the night sky.
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(600 * 3);
  const srand = window.ARC.rng('stars');
  for (let i = 0; i < 600; i++) {
    const a = srand() * Math.PI * 2, y = 0.2 + srand() * 0.8, r = 12;
    starPos.set([Math.cos(a) * r * Math.sqrt(1 - y * y), y * r, Math.sin(a) * r * Math.sqrt(1 - y * y)], i * 3);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.04, transparent: true, opacity: 0.8 })));

  let drag = null, rotY = 0, auto = true;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = e.clientX; auto = false; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', (e) => {
    if (drag === null) return;
    rotY += (e.clientX - drag) * 0.01;
    drag = e.clientX;
  });
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    placeCamera();
    renderer.setSize(innerWidth, innerHeight);
  });

  const clock = new THREE.Clock();
  const size = new THREE.Vector2();
  let tapStart = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { tapStart = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    // A tap (not a drag) replays the show.
    if (tapStart && Math.hypot(e.clientX - tapStart[0], e.clientY - tapStart[1]) < 6) content.reset();
    tapStart = null;
  });
  renderer.setAnimationLoop(() => {
    content.setViewportHeight(renderer.getDrawingBufferSize(size).y);
    const t = clock.getElapsedTime();
    if (auto) rotY = Math.sin(t * 0.4) * 0.5;
    world.rotation.y = rotY;
    content.update(t);
    renderer.render(scene, camera);
  });
}

$('btnAR').onclick = startAR;
$('btnPreview').onclick = () => startPreview(false);
if (params.get('mode') === 'preview') startPreview(false);
