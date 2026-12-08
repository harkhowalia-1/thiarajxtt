// Credits plaque wall.
// 1. Each plaque (a render of its 3D model, images/plaques/<id>.webp) tilts toward the pointer, with a glass glint.
// 2. Selecting one opens a viewer with the live 3D model (images/plaques/<id>.glb) that you can drag to turn,
//    lit by the same 360° studio render as the chrome logo, next to the certification details.
// Without JavaScript the plaques are plain links to the songs on Apple Music. Without WebGL the viewer shows the render.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// Music Canada Gold/Platinum database; roles from Apple Music / Qobuz / Shazam credits (see CREDITS-AND-CERTIFICATIONS.md)
const PLAQUES = {
  'no-love':     { level: 'Platinum', title: 'No Love',     artist: 'Shubh',                     date: 'January 15, 2025',  units: '80,000', role: 'Producer, mixing & mastering engineer' },
  'elevated':    { level: 'Platinum', title: 'Elevated',    artist: 'Shubh',                     date: 'January 15, 2025',  units: '80,000', role: 'Mixing & mastering engineer' },
  'we-rollin':   { level: 'Platinum', title: 'We Rollin',   artist: 'Shubh',                     date: 'January 17, 2025',  units: '80,000', role: 'Co-production, recording, mixing & mastering' },
  'kinni-kinni': { level: 'Gold',     title: 'Kinni Kinni', artist: 'Diljit Dosanjh, thiarajxtt', date: 'October 17, 2024',  units: '40,000', role: 'Producer & composer' },
  'spain':       { level: 'Gold',     title: 'Spain',       artist: 'Jassa Dhillon, thiarajxtt',  date: 'October 21, 2024',  units: '40,000', role: 'Mixing & mastering, programming, composer' },
  'afterhours':  { level: 'Gold',     title: 'Afterhours',  artist: 'Bir & thiarajxtt',           date: 'November 7, 2025',  units: '40,000', role: 'Producer & engineer' },
};

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cards = [...document.querySelectorAll('.plaque-card[data-plaque]')];
const dlg = document.querySelector('.plaque-viewer');

// ---------- 1. tilt + glint on the wall ----------
if (!reduced) {
  for (const card of cards) {
    const tilt = card.querySelector('.plaque-tilt');
    card.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.setProperty('--ry', `${(x * 18).toFixed(2)}deg`);
      tilt.style.setProperty('--rx', `${(-y * 13).toFixed(2)}deg`);
      tilt.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`);
      tilt.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`);
      tilt.style.setProperty('--s', '1.035');
      card.classList.add('is-tilting');
    });
    card.addEventListener('pointerleave', () => {
      for (const p of ['--rx', '--ry', '--gx', '--gy', '--s']) tilt.style.removeProperty(p);
      card.classList.remove('is-tilting');
    });
  }
}

// ---------- 2. the viewer ----------
if (dlg && typeof dlg.showModal === 'function') {
  const order = cards.map(c => c.dataset.plaque);
  const $ = s => dlg.querySelector(s);
  const stage = $('.pv-stage'), still = $('.pv-still');
  let current = null;
  let viewer = null;            // created on first open; null if WebGL is unavailable
  let viewerTried = false;

  function show(id) {
    const p = PLAQUES[id], card = cards.find(c => c.dataset.plaque === id);
    if (!p || !card) return;
    current = id;
    dlg.classList.remove('gold', 'platinum'); dlg.classList.add(p.level.toLowerCase());
    $('.pv-level').textContent = `${p.level} single · Music Canada`;
    $('#pv-title').textContent = p.title;
    $('.pv-artist').textContent = p.artist;
    $('.pv-role').textContent = p.role;
    $('.pv-date').textContent = p.date;
    $('.pv-units').textContent = `${p.units}+`;
    $('.pv-listen').href = card.href;
    still.src = `images/plaques/${id}.webp`;
    still.alt = card.querySelector('img').alt;
    if (viewer) viewer.load(id);
  }

  function step(d) { show(order[(order.indexOf(current) + d + order.length) % order.length]); }

  for (const card of cards) {
    card.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;   // let "open in new tab" through
      e.preventDefault();
      if (!viewerTried) { viewerTried = true; viewer = makeViewer(stage, dlg); }
      show(card.dataset.plaque);
      dlg.showModal();
      viewer?.start();
    });
  }
  $('.pv-close').addEventListener('click', () => dlg.close());
  $('.pv-prev').addEventListener('click', () => step(-1));
  $('.pv-next').addEventListener('click', () => step(1));
  dlg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  // click on the dimmed backdrop closes
  dlg.addEventListener('click', e => {
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
  dlg.addEventListener('close', () => viewer?.stop());
}

function makeViewer(stage, dlg) {
  let renderer;
  try {
    if (!document.createElement('canvas').getContext('webgl2')) return null;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch { return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
  const holder = new THREE.Group(); scene.add(holder);

  // reflections: the studio panorama + a soft gradient card behind the viewer, so a flat gold or silver face
  // facing you has something bright to reflect (same idea as the chrome logo)
  const envReady = new RGBELoader().loadAsync('images/studio-env.hdr').then(hdr => {
    const env = new THREE.Scene();
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    env.background = hdr; env.backgroundRotation.y = -Math.PI / 2;
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256;
    const g = cv.getContext('2d').createLinearGradient(0, 0, 0, 256);
    [[0, '#fffaf2'], [0.45, '#d9d2cc'], [0.7, '#6a6274'], [1, '#2a2430']].forEach(([o, c]) => g.addColorStop(o, c));
    const ctx = cv.getContext('2d'); ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    card.material.color.setScalar(1.8); card.position.set(0, 0.6, 4); card.rotation.y = Math.PI; env.add(card);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env, 0, 0.1, 100, { size: 256 }).texture;
    hdr.dispose(); tex.dispose(); pmrem.dispose();
  });

  const loader = new GLTFLoader();
  const cache = new Map();
  let token = 0, model = null, size = new THREE.Vector3(0.62, 0.83, 0.05);

  async function load(id) {
    const my = ++token;
    dlg.classList.remove('is-3d');
    if (!cache.has(id)) cache.set(id, loader.loadAsync(`images/plaques/${id}.glb`).then(prep));
    let obj;
    try { [obj] = await Promise.all([cache.get(id), envReady]); } catch { return; }   // keep showing the still
    if (my !== token) return;
    if (model) holder.remove(model);
    model = obj; holder.add(model);
    size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    yaw.x = -0.5; yaw.v = 0; pitch.x = 0.12; pitch.v = 0;   // swing in from the side
    fit();
    shown = false;
  }

  function prep(gltf) {
    const root = gltf.scene;
    root.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (/Face/.test(m.name)) {                 // gold / silver parts from the metal mask; print and mat satin
        m.roughnessMap = null; m.roughness = 0.26; m.metalness = 1; m.envMapIntensity = 1.15; m.needsUpdate = true;
      } else if (/Glass/.test(m.name)) {         // thin glass: mostly reflection, very little tint
        o.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.03, transmission: 1,
          thickness: 0.002, ior: 1.5, envMapIntensity: 0.8, specularIntensity: 0.6 });
      } else if (/Gold/.test(m.name)) {
        m.envMapIntensity = 1.2;
      }
    });
    root.position.sub(new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()));
    const g = new THREE.Group(); g.add(root); return g;
  }

  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const dh = (size.y * 1.22) / 2 / Math.tan(vfov / 2);
    const dw = (size.x * 1.5) / 2 / (Math.tan(vfov / 2) * camera.aspect);   // room to swing sideways
    camera.position.set(0, 0, Math.max(dh, dw));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(fit).observe(stage);

  // drag to turn, with inertia; after a pause it settles back into a slow sway
  const spring = (k, d) => ({ x: 0, v: 0, k, d });
  const yaw = spring(26, 7.5), pitch = spring(26, 7.5);
  const goal = { yaw: 0, pitch: 0 };
  let drag = null, lastInput = -1e9;
  stage.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, yaw: goal.yaw, pitch: goal.pitch };
    stage.setPointerCapture(e.pointerId); lastInput = performance.now();
  });
  stage.addEventListener('pointermove', e => {
    if (!drag) return;
    const s = 3.2 / stage.clientWidth;
    goal.yaw = THREE.MathUtils.clamp(drag.yaw + (e.clientX - drag.x) * s, -1.25, 1.25);
    goal.pitch = THREE.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * s * 0.6, -0.45, 0.45);
    lastInput = performance.now();
  });
  const end = () => { drag = null; lastInput = performance.now(); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);

  let running = false, shown = false, prev = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    const t = now / 1000;
    if (!drag) {
      const idle = Math.min(1, Math.max(0, (now - lastInput - 2500) / 2000));
      const swayY = reduced ? 0 : Math.sin(t * 0.45) * 0.28, swayP = reduced ? 0 : Math.sin(t * 0.7 + 1) * 0.06;
      goal.yaw += (swayY - goal.yaw) * idle * dt * 2;
      goal.pitch += (swayP - goal.pitch) * idle * dt * 2;
    }
    for (const [s, g] of [[yaw, goal.yaw], [pitch, goal.pitch]]) { s.v += ((g - s.x) * s.k - s.v * s.d) * dt; s.x += s.v * dt; }
    holder.rotation.set(pitch.x, yaw.x, 0);
    scene.environmentRotation.y = yaw.x * 0.9;     // the sheen slides across the gold as it turns
    renderer.render(scene, camera);
    if (model && !shown) { shown = true; dlg.classList.add('is-3d'); }
    requestAnimationFrame(frame);
  }

  return {
    load,
    start() { if (!running) { running = true; prev = performance.now(); requestAnimationFrame(t => { fit(); frame(t); }); } },
    stop() { running = false; },
  };
}
