// Scroll-scrubbed image sequences: each scene is a <canvas> that draws the frame matching how far you have
// scrolled through it, from plain image files.
//
// Each <section class="scene" data-frames="frames/part1" data-count="100" data-ext="webp">
// expects files frames/part1/0001.webp … 0100.webp. If they're missing, a placeholder is drawn
// so you can still see the scroll mechanics working.
//
// Phones held upright get frames-phone/part1/… instead: the middle 608 px strip of each frame at full
// sharpness, about half the download (brand/room-3d/frames_to_webp.py --crop 608 --out frames-phone).
// A screen that narrow only ever shows that strip, so the picture is exactly the same.

const FRAME_W = 1280, FRAME_H = 1080, PHONE_W = 608;

const scenes = [...document.querySelectorAll('.scene')].map((el, i) => {
  const canvas = el.querySelector('canvas');
  return {
    el, canvas, ctx: canvas.getContext('2d'),
    base: el.dataset.frames, dir: null,
    count: +el.dataset.count,
    ext: el.dataset.ext || 'webp',
    label: `Scene ${i + 1}`,
    images: [], current: -1, loaded: 0,
  };
});

const pad = n => String(n).padStart(4, '0');

// The stage is 100vh tall, so its shape (not innerHeight, which shrinks under mobile toolbars) decides the set
const wantsPhoneSet = () => {
  const c = scenes[0]?.canvas;
  return !!c && c.clientWidth / c.clientHeight <= PHONE_W / FRAME_H;
};
let phone = wantsPhoneSet();
const framesDir = s => phone ? s.base.replace(/^frames(?=\/)/, 'frames-phone') : s.base;

function loadScene(s) {
  const dir = framesDir(s);
  if (s.dir === dir && s.images.length) return Promise.resolve();
  return new Promise(resolve => {
    // first load: frames show as they arrive; switching sets: keep the old frames up until the new ones are in
    const swap = s.images.length > 0, imgs = [];
    if (!swap) { s.images = imgs; s.dir = dir; }
    let pending = s.count, ok = 0;
    for (let i = 0; i < s.count; i++) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = img.onerror = () => {
        if (img.naturalWidth) ok++;
        if (s.images === imgs) s.loaded = ok;
        if (--pending) return;
        if (swap && framesDir(s) === dir) { s.images = imgs; s.dir = dir; s.loaded = ok; }
        s.current = -1;
        resolve();
      };
      img.src = `${dir}/${pad(i + 1)}.${s.ext}`;
      imgs.push(img);
    }
  });
}

function sizeCanvas(s) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { clientWidth: w, clientHeight: h } = s.canvas;
  s.canvas.width = w * dpr; s.canvas.height = h * dpr;
  s.current = -1; // force redraw
}

// Draw like CSS background-size: cover
function draw(s, index) {
  const { ctx, canvas } = s;
  const img = s.images[index];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (img && img.naturalWidth) {
    const scale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  } else {
    // Placeholder: a "camera push-in" so the scrub is visible before you have renders
    const t = index / Math.max(1, s.count - 1);
    const g = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 10, canvas.width / 2, canvas.height / 2, canvas.width * (0.2 + t));
    g.addColorStop(0, `hsl(${25 + t * 40}, 70%, ${20 + t * 35}%)`);
    g.addColorStop(1, '#000');
    ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255,251,227,.5)';
    ctx.font = `${16 * (canvas.width / canvas.clientWidth)}px DM Sans, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`${s.label} · frame ${index + 1}/${s.count} (add your renders to ${s.base}/)`, canvas.width / 2, canvas.height - 40);
  }
}

// Scroll progress through one scene: 0 when its top reaches the top of the screen, 1 when its bottom reaches the bottom
function progressOf(el) {
  const r = el.getBoundingClientRect();
  const distance = r.height - innerHeight;
  return Math.min(1, Math.max(0, -r.top / distance));
}

const hotspots = document.querySelector('.hotspots');
const heroLogo = document.getElementById('logo3d');
const brand = document.querySelector('.nav-brand');
const brandImg = brand?.querySelector('img');
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);
// logo3d.js frames the 4-unit-wide wordmark in 4.9 units, so the letters fill this share of the logo's box
const LETTERS = 4 / 4.9;

// Hotspots are pinned to points in the first frame (data-at: "x,y" fractions of the image, a few candidates in
// order of preference), so they stay on their objects however the cover fit crops the frame. Each one takes the
// first spot the big logo doesn't cover, stays on screen, reads to the right unless that would run off the edge,
// and steps down if it would land on another label.
const LETTER_H = 0.6;   // and of its height
function placeHotspots() {
  const s = scenes[0];
  if (!hotspots || !s) return;
  // measured on the full frame: the phone set is its centre, and shows the same picture
  const W = s.canvas.clientWidth, H = s.canvas.clientHeight;
  const scale = Math.max(W / FRAME_W, H / FRAME_H), w = FRAME_W * scale, h = FRAME_H * scale;
  const m = 24;
  let cover = null;
  if (heroLogo) {
    const lw = heroLogo.offsetWidth * LETTERS, lh = heroLogo.offsetHeight * LETTER_H;
    const cx = heroLogo.offsetLeft + heroLogo.offsetWidth / 2, cy = heroLogo.offsetTop + heroLogo.offsetHeight / 2;
    cover = { l: cx - lw / 2 - 12, r: cx + lw / 2 + 12, t: cy - lh / 2 - 12, b: cy + lh / 2 + 16 };
  }
  const placed = [];
  for (const a of hotspots.querySelectorAll('.hotspot[data-at]')) {
    const spots = a.dataset.at.trim().split(/\s+/).map(p => p.split(',').map(Number))
      .map(([fx, fy]) => [(W - w) / 2 + fx * w, (H - h) / 2 + fy * h]);
    const free = spots.find(([x, y]) => !cover || x < cover.l || x > cover.r || y < cover.t || y > cover.b);
    let [x, y] = free || spots[spots.length - 1];
    x = Math.min(W - m, Math.max(m, x)); y = Math.min(H - m, Math.max(m, y));
    const flip = x + a.offsetWidth > W - m;
    a.classList.toggle('flip', flip);
    const bw = a.offsetWidth, bh = a.offsetHeight;
    const box = () => ({ l: flip ? x - bw : x, r: flip ? x : x + bw, t: y - bh / 2, b: y + bh / 2 });
    for (let tries = 0; tries < 6; tries++) {
      const k = box(), hit = placed.find(o => k.l < o.r + 6 && k.r > o.l - 6 && k.t < o.b + 6 && k.b > o.t - 6);
      if (!hit) break;
      y = hit.b + 6 + bh / 2;
    }
    placed.push(box());
    a.style.left = `${x}px`;
    a.style.top = `${y}px`;
  }
}
const hint = document.getElementById('scrollHint');
const introStage = scenes[0]?.canvas;
const intro = document.querySelector('.intro');

// Scrolling carries the big chrome logo up into the nav: it glides and shrinks onto the nav logo, and once it
// is in place it hands over to it
function dockLogo() {
  if (!heroLogo || !brandImg) return;
  const d = smooth(clamp01(scrollY / (innerHeight * 0.5)));
  // offset* ignore transforms, so this is where the logo sits before it moves
  const fromW = heroLogo.offsetWidth * LETTERS;
  const fromX = heroLogo.offsetLeft + heroLogo.offsetWidth / 2, fromY = heroLogo.offsetTop + heroLogo.offsetHeight / 2;
  const to = brandImg.getBoundingClientRect();
  const k = 1 + (to.width / fromW - 1) * d;
  heroLogo.style.transform = `translate(${(to.left + to.width / 2 - fromX) * d}px, ${(to.top + to.height / 2 - fromY) * d}px) scale(${k})`;
  const swap = clamp01((scrollY - innerHeight * 0.5) / (innerHeight * 0.1));
  heroLogo.style.opacity = 1 - swap;
  heroLogo.style.visibility = swap >= 1 ? 'hidden' : '';
  // logo3d.js settles the logo flat as it docks (0..1), and stops drawing once the nav logo has taken over (2)
  heroLogo.dataset.dock = swap >= 1 ? '2' : d.toFixed(3);
  brand.style.opacity = swap;
  brand.classList.toggle('shown', swap > 0.5);
}

function update() {
  for (const s of scenes) {
    const r = s.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) continue; // off screen
    const p = progressOf(s.el);
    const index = Math.round(p * (s.count - 1));
    if (index !== s.current) { s.current = index; draw(s, index); }
  }
  // Opening: the room waits with the lights down so the chrome logo stands out; as you walk in, the logo flies
  // up into the nav, the labels and the opening lines step aside, and the studio lights come up
  const y = scrollY;
  hotspots?.classList.toggle('hidden', y > 40);
  hint?.classList.toggle('hidden', y > innerHeight * 0.3);
  dockLogo();
  if (introStage) {
    const p = progressOf(scenes[0].el);
    const k = smooth(Math.min(1, p / 0.3));
    introStage.style.filter = k >= 1 ? '' : `brightness(${0.5 + 0.5 * k}) saturate(${0.7 + 0.3 * k})`;
    if (intro) {
      const f = Math.min(1, p / 0.12);
      intro.style.opacity = 1 - f;
      intro.style.transform = `translateY(${f * 24}px)`;
      intro.style.visibility = f >= 1 ? 'hidden' : '';
    }
  }
  // Active nav link
  const sections = ['home', 'about', 'career', 'credits', 'contact'].map(id => document.getElementById(id));
  let active = sections[0];
  for (const sec of sections) if (sec && sec.getBoundingClientRect().top < innerHeight / 2) active = sec;
  document.querySelectorAll('.nav-links a').forEach(a => a.classList.toggle('active', a.hash === '#' + active.id));
}

let ticking = false;
addEventListener('scroll', () => {
  if (!ticking) { ticking = true; requestAnimationFrame(() => { update(); ticking = false; }); }
}, { passive: true });
addEventListener('resize', () => {
  scenes.forEach(sizeCanvas); placeHotspots(); update();
  // turned a phone sideways (or the reverse): fetch the other frame set, the scene on screen first
  if (wantsPhoneSet() !== phone) {
    phone = !phone;
    const away = s => { const r = s.el.getBoundingClientRect(); return r.bottom < 0 ? -r.bottom : Math.max(0, r.top); };
    (async () => { for (const s of [...scenes].sort((a, b) => away(a) - away(b))) { await loadScene(s); update(); } })();
  }
});

document.getElementById('year').textContent = new Date().getFullYear();
document.fonts?.ready.then(() => { placeHotspots(); update(); });

// Boot: size canvases, load scene 1 first (behind the preloader), then the others in the background
(async () => {
  scenes.forEach(sizeCanvas);
  placeHotspots();
  update();
  if (scenes[0]) await loadScene(scenes[0]);
  scenes[0] && (scenes[0].current = -1);
  placeHotspots();
  update();
  document.getElementById('preloader').classList.add('done');
  for (const s of scenes.slice(1)) { await loadScene(s); s.current = -1; update(); }
})();
