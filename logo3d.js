// Live chrome logo: a real 3D mesh (images/logo-3d.glb) that turns toward the pointer like an object
// you could hold, in the liquid-chrome style of the original Photoshop logo (brand/thiarajxtt-logo-cropped.png):
// puffy, bright silver letters with dark ripples running along every stroke, and star glints on the tips.
//  - images/logo-normal.webp "inflates" the flat front of each letter into a rounded, rippled surface
//    (baked by brand/logo-3d/puff_normals.py), so each stroke reflects a whole sweep of the room;
//  - the room is a high-contrast studio drawn here in code: bright sky and softboxes, a wavy black horizon,
//    a thin dark window line, dark pillars to the sides. Its edges are what draw the dark lines.
// A still of this logo (images/logo-chrome.jpg, inside #logo3d) is the fallback: it is shown when WebGL is
// missing, when the visitor prefers reduced motion, or until the 3D logo has drawn its first frame.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const host = document.getElementById('logo3d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// spike tips that get a star glint, as fractions of the wordmark's box (x from the left, y from the top)
const GLINTS = [[0.037, 0.99], [0.279, 0.041], [0.377, 0.647], [0.423, 0.0], [0.653, 0.033], [0.781, 0.72], [0.968, 0.998]];

function webglOK() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

if (host && !reduced && webglOK()) start();

// The studio the chrome reflects, as an equirectangular HDR. Directions: y up, z toward the viewer
// (what a letter facing you reflects), azimuth 0 = straight back at the viewer.
function studio(w = 1024, h = 512) {
  const data = new Float32Array(w * h * 4);
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const box = (a, e, a0, a1, e0, e1, k) =>
    k * clamp01((a - a0) / 0.03) * clamp01((a1 - a) / 0.03) * clamp01((e - e0) / 0.03) * clamp01((e1 - e) / 0.03);
  const dim = (a, a0, width, k) => { const d = Math.atan2(Math.sin(a - a0), Math.cos(a - a0)) / width; return 1 - k * Math.exp(-d * d); };
  for (let r = 0; r < h; r++) {
    const e = ((r + 0.5) / h - 0.5) * Math.PI;                    // elevation (three.js: row 0 = straight down)
    for (let c = 0; c < w; c++) {
      const phi = ((c + 0.5) / w - 0.5) * 2 * Math.PI;           // three.js: u = atan(z, x)
      const x = Math.cos(e) * Math.cos(phi), z = Math.cos(e) * Math.sin(phi);
      const a = Math.atan2(x, z);
      // a wavy horizon below eye level: above it bright sky, then a black band, then a dark floor
      const eh = -0.16 + 0.07 * Math.sin(2 * a + 0.5) + 0.035 * Math.sin(5 * a + 1.3) + 0.02 * Math.sin(11 * a + 0.2);
      const sky = 0.95 - 0.4 * clamp01(e / 1.2);
      const ground = 0.28 - 0.18 * clamp01(-(e - eh) / 0.9);
      const t1 = clamp01((e - eh) / 0.02), t2 = clamp01((eh - 0.16 - e) / 0.08);
      let L = sky * t1 + (1 - t1) * (0.015 * (1 - t2) + ground * t2);
      // a thin dark window line high up: upward-facing slopes get their own contour line
      const es = 0.42 + 0.05 * Math.sin(3 * a + 2.0) + 0.02 * Math.sin(8 * a);
      L *= 1 - 0.9 * Math.exp(-(((e - es) / 0.035) ** 2));
      // softboxes left and right behind the viewer, a strip overhead
      L += box(a, e, -0.95, -0.55, 0.15, 0.7, 3) + box(a, e, 0.55, 0.95, 0.15, 0.7, 3) + box(a, e, -0.25, 0.25, 0.95, 1.15, 2);
      // dark pillars to the sides, a dark wall behind the logo (seen by the steep edges)
      L *= dim(a, 1.55, 0.18, 0.92) * dim(a, -1.55, 0.18, 0.92) * dim(a, Math.PI, 0.9, 0.85);
      const i = (r * w + c) * 4;
      data[i] = L * 0.98; data[i + 1] = L * 0.99; data[i + 2] = L * 1.02; data[i + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// a four-point star with a soft core, like the glints on the original logo
function glintTexture() {
  const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const g = cv.getContext('2d'); g.translate(s / 2, s / 2); g.globalCompositeOperation = 'lighter';
  const core = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.22);
  core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.18, 'rgba(255,255,255,.55)'); core.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = core; g.fillRect(-s / 2, -s / 2, s, s);
  const ray = (angle, len, width, alpha) => {
    g.save(); g.rotate(angle);
    const lg = g.createLinearGradient(-len, 0, len, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, `rgba(255,255,255,${alpha})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lg; g.beginPath(); g.moveTo(-len, 0); g.lineTo(0, -width); g.lineTo(len, 0); g.lineTo(0, width); g.fill();
    g.restore();
  };
  ray(-0.55, s * 0.5, 3.2, 0.95); ray(0.55, s * 0.5, 3.2, 0.95);   // the long X
  ray(0, s * 0.26, 2, 0.6); ray(Math.PI / 2, s * 0.26, 2, 0.6);     // short cross
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;     // keeps the silver neutral, rolls the highlights off softly
  renderer.toneMappingExposure = 0.85;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(11.6, 2.4, 0.1, 100);
  camera.position.set(0, 0, 10);

  const [gltf, puff] = await Promise.all([
    new GLTFLoader().loadAsync('images/logo-3d.glb'),
    new THREE.TextureLoader().loadAsync('images/logo-normal.webp'),
  ]);

  // reflection only, never drawn as a background
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = studio();
  scene.environment = pmrem.fromEquirectangular(room).texture;
  room.dispose(); pmrem.dispose();

  puff.flipY = false;                        // row 0 of the image is the top of the wordmark
  puff.colorSpace = THREE.NoColorSpace;
  puff.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const chrome = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setRGB(0.95, 0.95, 0.96), metalness: 1, roughness: 0.04,
  });
  let mesh;
  gltf.scene.traverse(o => { if (o.isMesh) { o.material = chrome; mesh = o; } });
  // The mesh is the wordmark extruded along its local y (the front face is +y); x runs left to right and
  // z top to bottom, so the normal map lines up with the mesh's x / z bounds.
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox;
  chrome.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      uPuff: { value: puff },
      uPuffMin: { value: new THREE.Vector2(bb.min.x, bb.min.z) },
      uPuffSize: { value: new THREE.Vector2(bb.max.x - bb.min.x, bb.max.z - bb.min.z) },
    });
    const vary = 'varying vec3 vLogoPos, vLogoNrm, vAxX, vAxY, vAxZ;';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${vary}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vLogoPos = position; vLogoNrm = normal;
        vAxX = normalMatrix * vec3(1.0, 0.0, 0.0); vAxY = normalMatrix * vec3(0.0, 1.0, 0.0); vAxZ = normalMatrix * vec3(0.0, 0.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${vary}\nuniform sampler2D uPuff;\nuniform vec2 uPuffMin, uPuffSize;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // the puffy surface, on the front face only (the image's x is right, y is down, z is out of the face)
          vec2 puv = ( vLogoPos.xz - uPuffMin ) / uPuffSize;
          vec3 pn = texture2D( uPuff, puv ).xyz * 2.0 - 1.0;
          vec3 pv = normalize( pn.x * vAxX + pn.y * vAxZ + pn.z * vAxY );
          normal = normalize( mix( normal, pv, smoothstep( 0.5, 0.9, vLogoNrm.y ) ) );
        }`);
  };
  chrome.customProgramCacheKey = () => 'chrome-puff';

  // star glints on the spike tips; they ride with the letters
  const glintTex = glintTexture();
  const glints = GLINTS.map(([u, v], i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glintTex, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
    }));
    sp.position.set(bb.min.x + u * (bb.max.x - bb.min.x), bb.max.y + 0.02, bb.min.z + v * (bb.max.z - bb.min.z));
    sp.userData = { phase: i * 2.399, speed: 0.5 + (i % 3) * 0.16, rest: i % 2 ? 0.12 : 0.5 };
    sp.renderOrder = 2;
    mesh.add(sp);
    return sp;
  });

  const logo = new THREE.Group();
  logo.add(gltf.scene);
  scene.add(logo);

  // ---- sizing ----
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the 4-unit-wide logo (plus room to swing) inside the frame on any aspect
    const fitW = 4.9 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    camera.position.z = Math.max(10, fitW);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  // ---- pointer: the logo turns to face the cursor, with spring physics so it has weight ----
  const target = { x: 0, y: 0 };       // -1..1, where the pointer is relative to the logo
  let lastMove = -1e9;
  function aim(clientX, clientY) {
    const r = host.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    // normalise by the viewport so the pull is felt anywhere on screen, strongest near the logo
    target.x = THREE.MathUtils.clamp((clientX - cx) / (innerWidth * 0.5), -1, 1);
    target.y = THREE.MathUtils.clamp((clientY - cy) / (innerHeight * 0.5), -1, 1);
    lastMove = performance.now();
  }
  addEventListener('pointermove', e => aim(e.clientX, e.clientY), { passive: true });
  addEventListener('pointerdown', e => aim(e.clientX, e.clientY), { passive: true });
  document.addEventListener('pointerleave', () => { target.x = 0; target.y = 0; });
  addEventListener('blur', () => { target.x = 0; target.y = 0; });

  // critically-damped-ish springs on yaw / pitch / roll
  const spring = (k, d) => ({ v: 0, x: 0, k, d });
  const yaw = spring(38, 9), pitch = spring(38, 9), roll = spring(30, 8);
  const step = (s, goal, dt) => { s.v += ((goal - s.x) * s.k - s.v * s.d) * dt; s.x += s.v * dt; };

  // ---- loop, only while the logo is on screen ----
  let visible = true, running = false, shown = false, prev = performance.now();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(host);
  document.addEventListener('visibilitychange', kick);
  // scrub.js docks the logo into the nav as the page scrolls (data-dock 0..1): it settles flat on the way up,
  // and once the flat nav logo has taken over (data-dock 2) it stops drawing
  const docked = () => +host.dataset.dock || 0;
  new MutationObserver(kick).observe(host, { attributes: true, attributeFilter: ['data-dock'] });
  function kick() { if (!running && visible && !document.hidden && docked() <= 1) { running = true; prev = performance.now(); requestAnimationFrame(frame); } }

  function frame(now) {
    if (!visible || document.hidden || docked() > 1) { running = false; return; }
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    const t = now / 1000;
    // after 2.5 s without input the logo drifts on its own, like it is floating in the room
    const idle = Math.min(1, Math.max(0, (now - lastMove - 2500) / 1500));
    const gx = target.x * (1 - idle) + Math.sin(t * 0.55) * 0.55 * idle;
    const gy = target.y * (1 - idle) + Math.sin(t * 0.9 + 0.6) * 0.25 * idle;

    const free = 1 - Math.min(1, docked());
    step(yaw, gx * 0.42 * free, dt);      // up to ~24° toward the pointer
    step(pitch, gy * 0.26 * free, dt);    // up to ~15°
    step(roll, -yaw.v * 0.018, dt);       // a little lag-roll when it swings fast
    logo.rotation.set(pitch.x, yaw.x, roll.x);
    logo.position.y = Math.sin(t * 1.1) * 0.035 * free;
    logo.position.x = yaw.x * 0.12;
    // the room drifts a little, so the ripples flow even when nobody is moving the logo
    scene.environmentRotation.y = Math.sin(t * 0.21) * 0.22;
    scene.environmentRotation.x = Math.sin(t * 0.13 + 1.0) * 0.06;
    // glints: each one flares now and then, a few keep a faint shine
    for (const g of glints) {
      const { phase, speed, rest } = g.userData;
      const flare = Math.pow(Math.max(0, Math.sin(t * speed + phase)), 10);
      const k = Math.max(rest * (0.85 + 0.15 * Math.sin(t * 2.3 + phase)), flare);
      g.scale.setScalar(0.2 + 0.42 * k);
      g.material.opacity = Math.min(1, 0.2 + 0.9 * k);
      g.material.rotation = Math.sin(t * 0.35 + phase) * 0.25;
    }

    renderer.render(scene, camera);
    if (!shown) {
      shown = true; host.classList.add('is-3d');
    }
    requestAnimationFrame(frame);
  }
  kick();
}
