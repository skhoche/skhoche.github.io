// ─────────────────────────────────────────────────────────────
//  "An idea by a friend": a one-room animated short.
//  Everything on screen is driven by plain state objects that
//  GSAP timelines tween; one ticker writes them to the SVG.
// ─────────────────────────────────────────────────────────────
import { playPortalIn, portalTo } from '../shared/portal.js';
import '@fontsource/dm-serif-display/400.css';
import '@fontsource/dm-serif-display/400-italic.css';
import '@fontsource/space-mono/400.css';
import '@fontsource/space-mono/700.css';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/fraunces/wght-italic.css';
import './style.css';
import { gsap } from 'gsap';
import { defsSVG, roomSVG, lightSVG, burstsSVG, bangsSVG, womanSVG, roachSVG, RIG, C } from './art.js';
import { createWoman, createRoach } from './rig.js';
import { createMorph } from './morph.js';

const portalIn = playPortalIn(); // first thing: only plays if the visitor came through the portal

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PAINTING = '/ideabyafriend/the-scream.jpg';

// Performance: the scene is re-described every frame, but most attributes don't
// change frame to frame. Skipping identical writes avoids needless SVG
// invalidation and repaint.
{
  const set = Element.prototype.setAttribute;
  SVGElement.prototype.setAttribute = function (name, value) {
    value = String(value);
    if (this.getAttribute(name) !== value) set.call(this, name, value);
  };
}
const $ = (s, r = document) => r.querySelector(s);
const lerp = (a, b, t) => a + (b - a) * t;

// ── film grain texture ──
{
  const c = document.createElement('canvas'); c.width = c.height = 180;
  const g = c.getContext('2d'), img = g.createImageData(180, 180);
  for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}

// ── build the scene ──
const svg = $('#scene');
svg.innerHTML = defsSVG().replace('</defs>', `
    <linearGradient id="munchGrad" x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0" stop-color="#f2a33a"/><stop offset=".3" stop-color="#d9481f"/><stop offset=".48" stop-color="#f0b443"/>
      <stop offset=".66" stop-color="#3d6b8c"/><stop offset="1" stop-color="#1c2b4a"/>
    </linearGradient>
    <clipPath id="doorClip" clipPathUnits="userSpaceOnUse"><rect id="doorClipRect" x="218" y="-1000" width="4000" height="3200"/></clipPath>
  </defs>`) + `
  <g id="view">
    <g id="world">
      ${roomSVG()}
      <g id="womanClip" clip-path="url(#doorClip)"><g id="womanWrap">${womanSVG()}</g></g>
      ${lightSVG()}
      ${roachSVG()}
      ${bangsSVG()}
    </g>
  </g>`;

const q = (id) => svg.querySelector('#' + id);
const E = {
  world: q('world'), door: q('doorPanel'), doorShade: q('doorShade'), knob: q('doorKnob'),
  hole: q('mHole'), spill: q('mSpill'), spillFloor: q('doorSpillFloor'), moon: q('mMoon'), night: q('night'),
  glow: q('lampGlow'), shade: q('lampShade'), sw: q('switchToggle'), eyes: q('roachEyes'),
  burstW: (() => { const d = document.createElement('div'); d.className = 'burst burst-w'; svg.parentNode.insertBefore(d, svg); return d; })(),
  burstR: (() => { const d = document.createElement('div'); d.className = 'burst burst-r'; svg.parentNode.insertBefore(d, svg); return d; })(),
  room: q('room'), bangW: q('bangW'), bangR: q('bangR'),
  tone: q('toneMatrix'), womanWrap: q('womanWrap'), womanClip: q('womanClip'), clipRect: q('doorClipRect'),
  wave: q('wave'), turb: q('waveTurb'), disp: q('waveDisp'), tint: (() => { const d = document.createElement('div'); d.className = 'munch-tint'; svg.parentNode.appendChild(d); return d; })(), clockH: q('clockH'), clockM: q('clockM'),
  lights: [...svg.querySelectorAll('.citylight')],
};
const woman = createWoman(svg), roach = createRoach(svg);
const farArm = q('wFarU'), nearArm = q('wNearU'), farArmHome = farArm.nextSibling;
const Wst = woman.W, R = roach.R;

const film = $('#film'), titleCard = $('.title-card'), dim = $('.dim');
const capEl = $('.caption'), srEl = $('#sr'), skipBtn = $('#skip');
const quiz = $('.quiz'), card = $('.quiz-card'), qTitle = $('#quiz-q'), qNudge = $('.quiz-nudge');
const qButtons = [...quiz.querySelectorAll('button')];
const finale = $('.finale'), painting = $('.painting'), frame = $('.frame'), canvas = $('.morph'), munchFade = $('.munch-fade');

// ── state ──
const st = {
  cam: { cx: 800, cy: 440, z: 1, fR: 0, shake: 0 },
  door: 0, knob: 0, night: 1, inDoor: 1, clip: 1, lamp: 0, sw: 0, eyes: 0, eyesBlink: 1,
  burstW: 0, burstR: 0, bangW: 0, bangR: 0, munch: 0, wave: 0,
  morph: { on: false, time: 0, swirl: 0, reveal: 0, disp: 1, alpha: 1 },
};
const snap = (o) => JSON.parse(JSON.stringify(o));
const INIT = { st: snap(st), W: snap(Wst), R: snap(R) };
function deepAssign(dst, src) { for (const k in src) { if (src[k] && typeof src[k] === 'object') deepAssign(dst[k], src[k]); else dst[k] = src[k]; } }
function resetState() {
  deepAssign(st, INIT.st); deepAssign(Wst, INIT.W); deepAssign(R, INIT.R);
  woman.reset(); roach.reset();
}

// ── camera ──
let VW = 1, VH = 1;
let lastCamT = '', camStill = 0, camPromoted = false;
function resize() {
  const r = svg.getBoundingClientRect();
  VW = Math.max(1, r.width); VH = Math.max(1, r.height);
  svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
}
new ResizeObserver(resize).observe(svg);
resize();
const portrait = () => VW / VH < 1.2;
const headAt = (x = 720, y = 725, sc = 1) => [x + RIG.head[0] * sc, y + RIG.head[1] * sc];

// shots: framed differently for the wide desktop gate and the tall phone gate
const SHOT = {
  estA: () => (portrait() ? { cx: 790, cy: 470, z: 1.05 } : { cx: 800, cy: 440, z: 1.14 }),
  estB: () => (portrait() ? { cx: 470, cy: 480, z: 1 } : { cx: 770, cy: 450, z: 1 }),
  door: () => (portrait() ? { cx: 420, cy: 470, z: 1.08 } : { cx: 650, cy: 450, z: 1.16 }),
  walk: () => (portrait() ? { cx: 770, cy: 480, z: 1.02 } : { cx: 820, cy: 450, z: 1.05 }),
  under: () => (portrait() ? { cx: 1156, cy: 612, z: 3.4 } : { cx: 1156, cy: 606, z: 3.8 }),
  two: () => (portrait() ? { cx: 830, cy: 610, z: 1.45 } : { cx: 830, cy: 570, z: 1.6 }),
  face: () => { const [x, y] = headAt(); return portrait() ? { cx: x + 4, cy: y + 4, z: 5 } : { cx: x + 4, cy: y + 6, z: 4.3 }; },
  roachClose: (rx = 940, ry = 738) => (portrait() ? { cx: rx + 4, cy: ry - 12, z: 6.2 } : { cx: rx + 4, cy: ry - 14, z: 5.6 }),
  quiz: () => (portrait() ? { cx: 840, cy: 745, z: 1.75 } : { cx: 1065, cy: 575, z: 1.6 }),
  scream: () => { const [x, y] = headAt(); return portrait() ? { cx: x, cy: y + 30, z: 3.6 } : { cx: x, cy: y + 34, z: 3.1 }; },
  screamWide: () => (portrait() ? { cx: 760, cy: 600, z: 1.7 } : { cx: 780, cy: 590, z: 1.75 }),
};

function cam(tl, shot, dur, at, ease = 'power2.inOut') {
  if (RM || !dur) tl.set(st.cam, shot, at);
  else tl.to(st.cam, { ...shot, duration: dur, ease }, at);
}

// ── per-frame render ──
const TONE_NIGHT = [0.058, 0.093, 0.168], TONE_SIL = [0.07, 0.06, 0.075];
let shakeX = 0, shakeY = 0, shakeR = 0, frameN = 0, lightT = 0;
const f2 = (n) => Math.round(n * 100) / 100;

function renderScene(t, dt) {
  frameN++;
  // door + doorway light
  const sx = 1 - 0.86 * st.door, left = 218 + 184 * sx;
  E.door.setAttribute('transform', `translate(218 0) scale(${f2(sx)} 1) translate(-218 0)`);
  E.doorShade.setAttribute('opacity', f2(st.door * 0.4));
  E.knob.setAttribute('transform', `rotate(${f2(st.knob)} 384 452)`);
  E.hole.setAttribute('x', f2(left)); E.hole.setAttribute('width', f2(402 - left));
  const pts = `${f2(left)},640 402,640 ${f2(402 + 240 * st.door)},1100 ${f2(left - 120 * st.door)},1100`;
  E.spill.setAttribute('points', pts); E.spill.setAttribute('opacity', f2(st.door * 0.8));
  E.spillFloor.setAttribute('points', pts); E.spillFloor.setAttribute('opacity', f2(st.door * 0.22 * st.night));
  E.clipRect.setAttribute('x', st.clip ? f2(left) : -2000);
  E.night.setAttribute('opacity', f2(0.74 * st.night));
  E.night.style.display = st.night < 0.002 ? 'none' : '';
  E.glow.setAttribute('opacity', f2(st.lamp));
  E.shade.setAttribute('fill', st.lamp > 0.5 ? '#ffd765' : C.mustard);
  E.sw.setAttribute('y', f2(418 + 11 * st.sw));
  E.eyes.setAttribute('opacity', f2(st.eyes));
  E.eyes.setAttribute('transform', `translate(0 620) scale(1 ${f2(st.eyesBlink)}) translate(0 -620)`);

  // (she is drawn beneath the night layer, so the room's light and dark fall on her
  //  naturally; a per-frame SVG colour filter here was too expensive to rasterise)

  // reaction bursts and "!" marks
  const [hx, hy] = woman.world(RIG.head);
  const tq = Math.floor(t * 12) / 12; // sunbursts rotate in cel-animation steps
  E.bangW.setAttribute('opacity', st.bangW > 0.01 ? 1 : 0);
  E.bangW.setAttribute('transform', `translate(${f2(hx + 46 * Wst.sc)} ${f2(hy - 30 * Wst.sc)}) rotate(14) scale(${f2(st.bangW * 0.62)})`);
  E.bangR.setAttribute('opacity', st.bangR > 0.01 ? 1 : 0);
  E.bangR.setAttribute('transform', `translate(${f2(R.x + 14)} ${f2(R.y - 18)}) rotate(10) scale(${f2(st.bangR * 0.3)})`);

  // the clock keeps time: it is 11:47-ish
  E.clockM.setAttribute('transform', `rotate(${f2(282 + t * 1.2)} 1170 318)`);
  E.clockH.setAttribute('transform', `rotate(${f2(353 + t * 0.1)} 1170 318)`);
  lightT -= dt;
  if (lightT < 0 && E.lights.length) { lightT = 0.4 + Math.random() * 0.9; const l = E.lights[(Math.random() * E.lights.length) | 0]; l.setAttribute('opacity', l.getAttribute('opacity') === '0' ? 1 : 0); }

  // the Scream: colours bleed, everything goes wavy
  E.tint.style.opacity = f2(st.munch * 0.62);
  E.tint.style.display = st.munch > 0.001 ? '' : 'none';
  if (st.wave > 0.001 && !RM && frameN % 2 === 0) { // the wobble animates "on twos" (30fps)
    // her figure goes wavy, Munch-like: a sway-and-stretch wobble pivoting at her feet.
    // (Transforms are cheap; an SVG turbulence filter here recomputed every pixel on the CPU.)
    const [fx, fy] = woman.world([0, 0]);
    const w = st.wave;
    const skew = Math.sin(t * 7.3) * 14 * w, sy = 1 + Math.sin(t * 4.1) * 0.07 * w, sx = 1 - Math.sin(t * 5.2 + 1) * 0.05 * w;
    E.womanWrap.setAttribute('transform', `translate(${f2(fx)} ${f2(fy)}) skewX(${f2(skew)}) scale(${f2(sx)} ${f2(sy)}) translate(${f2(-fx)} ${f2(-fy)})`);
    // no group opacity and no clip while she wobbles: either forces an off-screen redraw every frame
    if (E.womanClip.hasAttribute('clip-path')) E.womanClip.removeAttribute('clip-path');
  } else if (st.wave <= 0.001 && E.womanWrap.hasAttribute('transform')) {
    E.womanWrap.removeAttribute('transform');
    E.womanClip.setAttribute('clip-path', 'url(#doorClip)');
  }

  // camera (with shake, updated at ~30fps so it reads as a jolt, not a buzz)
  const P = portrait();
  const s0 = P ? Math.min(VH / 900, VW / 1000) : Math.min(VH / 900, VW / 1500);
  const s = s0 * st.cam.z;
  const cx = lerp(st.cam.cx, R.x, st.cam.fR), cy = lerp(st.cam.cy, R.y - 20, st.cam.fR);
  const sh = RM ? 0 : st.cam.shake;
  if (frameN % 2 === 0) {
    shakeX = sh ? (Math.random() * 2 - 1) * sh * VH * 0.014 : 0;
    shakeY = sh ? (Math.random() * 2 - 1) * sh * VH * 0.014 : 0;
    shakeR = sh ? (Math.random() * 2 - 1) * sh * 0.8 : 0;
  }
  // The camera is a CSS transform on the <svg> element, so the browser composites it on the
  // GPU instead of re-rasterising the whole room every frame. While it moves the layer is
  // promoted (will-change); once it settles we drop that so the browser re-renders it crisp.
  const camT = `translate(${f2(VW / 2 + shakeX)}px, ${f2(VH / 2 + shakeY)}px) rotate(${f2(shakeR)}deg) scale(${s.toFixed(4)}) translate(${f2(-cx)}px, ${f2(-cy)}px)`;
  // The camera is a CSS transform on the <svg>. While it moves, the svg is promoted to its
  // own GPU layer (will-change), so motion is composited instead of re-rasterising the room;
  // once it settles we drop that so the browser re-renders it crisp at the new zoom.
  // Sunbursts are CSS conic gradients behind the SVG, spun by the GPU. (As SVG, a full-screen
  // shape changing every frame forced Firefox to re-rasterise the whole scene: ~250ms/frame.)
  // While one is up, the room behind her is hidden: the burst is her backdrop.
  const toScreen = (wx, wy) => [VW / 2 + shakeX + (wx - cx) * s, VH / 2 + shakeY + (wy - cy) * s];
  const anyBurst = st.burstW > 0.001 || st.burstR > 0.001;
  E.room.style.display = anyBurst ? 'none' : '';
  const rays = (el, on, x, y, deg, a, b, n) => {
    if (!on) { el.style.display = 'none'; return; }
    const w = 360 / n;
    el.style.display = 'block';
    el.style.background = `repeating-conic-gradient(from ${f2(deg)}deg at ${f2(x)}px ${f2(y)}px, ${a} 0deg ${f2(w)}deg, ${b} ${f2(w)}deg ${f2(w * 2)}deg)`;
  };
  { const [bx, by] = toScreen(hx, hy); rays(E.burstW, st.burstW > 0.001, bx, by, tq * 14, '#e3a72f', '#e5654c', 28); }
  { const [bx, by] = toScreen(R.x, R.y); rays(E.burstR, st.burstR > 0.001, bx, by, -tq * 18, '#1f7a72', '#155650', 22); }

  if (camT !== lastCamT) {
    svg.style.transform = camT;
    lastCamT = camT;
    camStill = 0;
    if (!camPromoted) { svg.style.willChange = 'transform'; camPromoted = true; }
  } else if (camPromoted && (camStill += dt) > 0.3) {
    svg.style.willChange = 'auto';
    camPromoted = false;
  }
}

// ── the Scream morph (WebGL) ──
let morph = null;
// created in warmFinale(), not at page load: compiling it here stalled the arrival whirl
function ensureMorph() { if (!morph && !RM) { try { morph = createMorph(canvas, PAINTING); } catch { morph = null; } } return morph; }
// Pre-warm everything the Scream finale needs while the story is still playing, so
// that moment never hitches: decode the big painting, lay out the (invisible)
// finale screen, and run the flood shader once off-screen so the GPU compiles it.
// It runs when the question appears: the story is paused waiting for a click, so
// nothing is moving and this one-time work can't cause a visible stutter.
let warmed = false;
function warmFinale() {
  if (warmed) return;
  warmed = true;
  ensureMorph();
  painting.decode?.().catch(() => {});
  if (finale.hidden) { finale.hidden = false; finale.style.visibility = 'hidden'; }
  if (morph) morph.ready.then(() => { try { morph.draw({ time: 0, swirl: 0, reveal: 0, disp: 0, alpha: 0 }, { x: 0, y: 0, w: 1, h: 1 }); } catch {} });
}

let rectCache = null, rectAge = 0;
addEventListener('resize', () => { rectCache = null; });
function paintingRect() {
  // measuring forces a layout; the painting barely moves, so re-measure only every few frames
  if (!rectCache || ++rectAge > 8) { const r = painting.getBoundingClientRect(); rectCache = { x: r.left, y: r.top, w: r.width, h: r.height }; rectAge = 0; }
  return rectCache;
}

gsap.ticker.lagSmoothing(400, 33);
gsap.ticker.add((time, deltaMs) => {
  const dt = Math.min(0.05, deltaMs / 1000);
  // once the painting has taken over, the room underneath is hidden: stop drawing it
  if (film.style.visibility === 'hidden' && !st.morph.on) return;
  woman.render(time, dt);
  roach.render(time, dt);
  renderScene(time, dt);
  if (st.morph.on && morph) { st.morph.time += dt; morph.draw(st.morph, paintingRect()); }
});

// ── captions ──
let capTween = null;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function caption(text, { big = false, sr = text, speed = 0.034 } = {}) {
  capTween?.kill();
  capEl.classList.toggle('big', big);
  if (sr) srEl.textContent = sr;
  if (!text) { capEl.innerHTML = ''; return; }
  const o = { n: 0 };
  const draw = () => { capEl.innerHTML = esc(text.slice(0, Math.round(o.n))) + '<span class="cursor"></span>'; };
  capTween = gsap.to(o, { n: text.length, duration: RM ? 0 : Math.min(1.4, text.length * speed), ease: 'none', onUpdate: draw, onComplete: draw });
}
const say = (tl, text, at, opts) => tl.call(() => caption(text, opts), null, at);

// ── little helpers that return nested timelines ──
function walk(to, dur) {
  const t = gsap.timeline();
  t.to(Wst, { walk: 1, duration: 0.35, ease: 'sine.out' }, 0);
  t.to(Wst, { ...to, duration: dur, ease: 'power1.inOut' }, 0);
  t.to(Wst, { walk: 0, duration: 0.42, ease: 'sine.inOut' }, dur - 0.32);
  return t;
}
function scuttle(points) {
  const t = gsap.timeline();
  for (const p of points) {
    if (p.pause) { t.to(R, { look: p.look ?? 0, duration: p.pause, ease: 'power1.inOut' }); continue; }
    t.to(R, { x: p.x, y: p.y, duration: p.d, ease: p.ease || 'power2.inOut' });
  }
  return t;
}
const pop = (target, vars, at, tl, d = 0.3) => tl.to(target, { ...vars, duration: RM ? 0.01 : d, ease: 'back.out(3)' }, at);

// ── the opening ──
function titleIn() {
  const t = gsap.timeline();
  const o = { transformOrigin: '50% 50%' };
  t.set(titleCard, { autoAlpha: 1, scale: 1 });
  t.set('.tc-text', { scale: 1 });
  t.fromTo('.tc-sun', { scale: 0, ...o }, { scale: 1, duration: 1, ease: 'back.out(1.5)' }, 0.1);
  t.fromTo('.tc-boom', { x: -320, rotation: -100, opacity: 0, ...o }, { x: 0, rotation: 0, opacity: 1, duration: 1.1, ease: 'expo.out' }, 0.2);
  t.fromTo('.tc-star', { scale: 0, rotation: -200, ...o }, { scale: 1, rotation: 0, duration: 1.1, ease: 'back.out(1.8)' }, 0.35);
  t.fromTo('.tc-dots circle', { scale: 0, ...o }, { scale: 1, stagger: 0.04, duration: 0.3, ease: 'back.out(3)' }, 0.45);
  t.fromTo('.tc-kidney', { y: 140, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease: 'expo.out' }, 0.3);
  t.fromTo('.tc-kicker', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.6 }, 0.5);
  t.fromTo('.tc-l1 > span', { yPercent: 115 }, { yPercent: 0, duration: 0.95, ease: 'expo.out' }, 0.55);
  t.fromTo('.tc-l2 em', { yPercent: 115, rotation: 5 }, { yPercent: 0, rotation: 0, duration: 0.95, ease: 'expo.out' }, 0.72);
  t.fromTo('.tc-foot', { opacity: 0 }, { opacity: 0.75, duration: 0.6 }, 1.15);
  t.to('.tc-star', { rotation: 50, duration: 3, ease: 'none' }, 1.45);
  t.to('.tc-sun', { x: -14, duration: 3, ease: 'sine.inOut' }, 1.1);
  return t;
}
function titleOut() {
  const t = gsap.timeline();
  if (RM) return t.to(titleCard, { autoAlpha: 0, duration: 0.6 });
  t.to('.tc-text', { scale: 0.92, duration: 0.9, ease: 'power2.in' }, 0);
  // a GPU zoom-and-fade (an animated clip-path iris was fully repainted every frame in Firefox)
  t.to(titleCard, { scale: 1.18, autoAlpha: 0, duration: 0.9, ease: 'power3.in' }, 0.05);
  t.set(titleCard, { autoAlpha: 0 });
  return t;
}

// ── beats 1–5 ──
const ROACH_END = { x: 942, y: 738 };
function buildIntro() {
  const tl = gsap.timeline({ paused: true });
  tl.add(titleIn(), 0);
  tl.addLabel('room', 3.7);
  tl.add(titleOut(), 'room');

  // establishing: a slow drift across the room at night
  cam(tl, SHOT.estA(), 0, 0);
  cam(tl, SHOT.estB(), 4.4, 'room', 'sine.inOut');
  say(tl, 'INT. LIVING ROOM — NIGHT', 'room+=0.7', { sr: 'A living room at night: a door, a window with a crescent moon, a coral sofa, a rug, a snake plant and a floor lamp.' });

  // the door: a jiggle, then light floods in around her silhouette
  tl.addLabel('door', 'room+=3.4');
  cam(tl, SHOT.door(), 2.6, 'door', 'sine.inOut');
  tl.to(st, { knob: -32, duration: 0.1, yoyo: true, repeat: 3, ease: 'power1.inOut' }, 'door');
  say(tl, '11:47 PM. Keys. Finally.', 'door', { sr: 'The door opens. A woman stands silhouetted in the hallway light.' });
  tl.to(st, { door: 1, duration: 1, ease: 'back.out(1.3)' }, 'door+=0.65');
  tl.to(Wst, { headTilt: -6, duration: 0.5, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 'door+=1.3');
  tl.add(walk({ x: 420, y: 700, sc: 1 }, 1.8), 'door+=1.9');
  tl.to(st, { inDoor: 0, duration: 0.7, ease: 'sine.inOut' }, 'door+=2.1');
  tl.set(st, { clip: 0 }, 'door+=2.9');
  tl.to(st, { door: 0, duration: 0.8, ease: 'power2.in' }, 'door+=3.3');

  // the switch
  tl.addLabel('light', 'door+=3.75');
  tl.set(Wst.near, { tx: 81, ty: -276, bend: -1 }, 'light');
  tl.to(Wst.near, { ik: 1, duration: 0.45, ease: 'power2.out' }, 'light');
  tl.to(st, { sw: 1, duration: 0.06 }, 'light+=0.42');
  tl.to(st, { keyframes: { night: [1, 0.2, 0.65, 0.12, 0] }, duration: RM ? 0.01 : 0.45, ease: 'none' }, 'light+=0.44');
  tl.to(st, { lamp: 1, duration: 0.25 }, 'light+=0.5');
  say(tl, 'Click.', 'light+=0.44', { sr: 'She flicks on the lamp.' });
  tl.to(Wst.near, { ik: 0, duration: 0.55, ease: 'power2.inOut' }, 'light+=0.95');

  // to the middle of the room, and a well-earned stretch
  tl.addLabel('walk', 'light+=1.3');
  cam(tl, SHOT.walk(), 2.6, 'walk', 'sine.inOut');
  tl.add(walk({ x: 720, y: 725 }, 2.2), 'walk');
  say(tl, 'Home. Sofa. Bliss.', 'walk+=0.4', { sr: 'She walks to the middle of the room and stretches.' });
  tl.set(Wst.far, { tx: -16, ty: -332, bend: 1 }, 'walk+=2.3');
  tl.set(Wst.near, { tx: 28, ty: -332, bend: -1 }, 'walk+=2.3');
  tl.to([Wst.far, Wst.near], { ik: 1, duration: 0.6, ease: 'power2.out' }, 'walk+=2.3');
  tl.to(Wst, { squint: 0.9, smile: 0, oh: 0.75, squash: 0.03, duration: 0.5 }, 'walk+=2.35');
  tl.to([Wst.far, Wst.near], { ik: 0, duration: 0.7, ease: 'power2.inOut' }, 'walk+=3.9');
  tl.to(Wst, { squint: 0, smile: 1, oh: 0, squash: 0, duration: 0.4 }, 'walk+=3.9');

  // beat 4: under the sofa, two little eyes
  tl.addLabel('roach', 'walk+=2.7');
  cam(tl, SHOT.under(), 0, 'roach');
  say(tl, 'She is not, it turns out, alone.', 'roach+=0.2', { sr: 'Under the sofa, two little eyes blink in the dark.' });
  tl.to(st, { eyes: 1, duration: 0.3 }, 'roach+=0.5');
  tl.to(st, { eyesBlink: 0.1, duration: 0.06, yoyo: true, repeat: 1 }, 'roach+=1.1');
  tl.to(st, { eyesBlink: 0.1, duration: 0.06, yoyo: true, repeat: 1 }, 'roach+=1.6');
  tl.set(R, { x: 1156, y: 630, heading: 150, op: 0 }, 'roach+=2');
  tl.to(st, { eyes: 0, duration: 0.12 }, 'roach+=2.1');
  tl.to(R, { op: 1, duration: 0.2 }, 'roach+=2.1');
  tl.add(scuttle([
    { x: 1104, y: 662, d: 0.5, ease: 'power2.out' },
    { pause: 0.35, look: -22 }, { pause: 0.25, look: 18 }, { pause: 0.15, look: 0 },
    { x: 1036, y: 690, d: 0.42 },
    { x: 1058, y: 716, d: 0.24, ease: 'power1.inOut' },
    { pause: 0.45, look: 0 },
    { x: ROACH_END.x, y: ROACH_END.y, d: 0.72, ease: 'power3.inOut' },
  ]), 'roach+=2.1');
  tl.to(st.cam, { fR: 1, z: portrait() ? 2.5 : 2.7, duration: RM ? 0 : 0.7, ease: 'power2.inOut' }, 'roach+=2.15');
  say(tl, 'Meet the other tenant.', 'roach+=2.8', { sr: 'A cockroach skitters out from under the sofa, across the floor, towards her.' });

  // beat 5: she notices. Everyone freezes.
  tl.addLabel('notice', 'roach+=5.15');
  tl.set(st.cam, { fR: 0, ...SHOT.two() }, 'notice');
  tl.call(() => caption(''), null, 'notice');
  tl.to(Wst, { headTilt: 12, duration: 0.3, ease: 'power2.out' }, 'notice+=0.25');
  tl.addLabel('freeze', 'notice+=0.95');
  cam(tl, SHOT.face(), 0.42, 'freeze', 'expo.out');
  pop(st, { burstW: 1 }, 'freeze', tl, 0.35);
  pop(Wst, { wide: 1, brow: 1, oh: 0.75, smile: 0, headTilt: 0 }, 'freeze', tl, 0.22);
  tl.to(Wst, { keyframes: { hair: [0, 1, 0.35] }, duration: 0.5, ease: 'power2.out' }, 'freeze');
  pop(st, { bangW: 1 }, 'freeze+=0.05', tl, 0.3);
  tl.to(Wst, { bagDrop: 1, duration: 0.6, ease: 'bounce.out' }, 'freeze+=0.1');
  tl.call(() => caption('', { sr: 'She sees the cockroach. Her eyes go wide.' }), null, 'freeze');

  tl.addLabel('rfreeze', 'freeze+=1.45');
  cam(tl, SHOT.roachClose(ROACH_END.x, ROACH_END.y), 0, 'rfreeze');
  tl.set(st, { burstW: 0, bangW: 0 }, 'rfreeze');
  pop(st, { burstR: 1 }, 'rfreeze', tl, 0.3);
  pop(R, { stiff: 1, wide: 1 }, 'rfreeze', tl, 0.18);
  pop(st, { bangR: 1 }, 'rfreeze+=0.05', tl, 0.3);
  tl.call(() => caption('', { sr: 'The cockroach freezes too.' }), null, 'rfreeze');

  tl.addLabel('ask', 'rfreeze+=1.45');
  tl.set(st, { burstR: 0, bangR: 0 }, 'ask');
  tl.set(st.cam, SHOT.quiz(), 'ask');
  tl.set(Wst, { tremble: 0.18 }, 'ask');
  tl.call(openQuiz, null, 'ask+=0.05');
  return tl;
}

// ── the question ──
let phase = 'intro', tried = new Set(), quizOpen = false, current = null;
const NUDGES = ['', '…would she, though?', 'Look at her face. Really look.', 'One option left. You know the one.'];

function openQuiz() {
  if (quizOpen) return;
  quizOpen = true; phase = 'quiz';
  skipBtn.hidden = true;
  dim.classList.add('on');
  gsap.to(st.cam, { ...SHOT.quiz(), duration: RM ? 0 : 0.6, ease: 'power2.inOut' });
  const n = tried.size;
  qNudge.textContent = NUDGES[Math.min(n, 3)];
  quiz.querySelector('.quiz-num').textContent = `Q.${n + 1}`;
  qButtons.forEach((b) => b.classList.toggle('tried', tried.has(b.dataset.choice)));
  const scream = quiz.querySelector('[data-choice="scream"]');
  scream.classList.toggle('nudge', n >= 2);
  quiz.hidden = false;
  setTimeout(warmFinale, 450); // after the card has popped in
  srEl.textContent = 'What would the lady do? Choose an answer.';
  if (!RM) {
    gsap.fromTo(card, { y: -40, scaleY: 0.7, scaleX: 1.06, rotation: -3, opacity: 0 }, { y: 0, scaleY: 1, scaleX: 1, rotation: 0, opacity: 1, duration: 0.6, ease: 'elastic.out(1, 0.6)' });
    gsap.fromTo(qButtons, { x: 24, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, stagger: 0.06, delay: 0.15, ease: 'power3.out' });
    if (n >= 1) gsap.fromTo(scream, { rotation: 0 }, { keyframes: { rotation: [0, -2.5, 2.5, -1.5, 1.5, 0] }, duration: 0.6, delay: 0.7, ease: 'none' });
  } else gsap.set([card, ...qButtons], { clearProps: 'all' });
  const target = n >= 3 ? scream : qButtons.find((b) => !tried.has(b.dataset.choice)) || qButtons[0];
  setTimeout(() => target.focus({ preventScroll: true }), RM ? 0 : 250);
}

function closeQuiz() {
  quizOpen = false;
  dim.classList.remove('on');
  if (RM) { quiz.hidden = true; return; }
  gsap.to(card, { y: 30, opacity: 0, scale: 0.96, duration: 0.25, ease: 'power2.in', onComplete: () => { quiz.hidden = true; gsap.set(card, { clearProps: 'transform,opacity' }); } });
}

quiz.addEventListener('click', (e) => { const b = e.target.closest('button[data-choice]'); if (b && quizOpen) choose(b.dataset.choice); });
quiz.addEventListener('keydown', (e) => {
  const i = qButtons.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); qButtons[(i + 1) % 4].focus(); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); qButtons[(i + 3) % 4].focus(); }
  else if (e.key === 'Tab') { e.preventDefault(); qButtons[(i + (e.shiftKey ? 3 : 1) + 4) % 4].focus(); }
  else {
    const k = 'abcd'.indexOf(e.key.toLowerCase()), d = '1234'.indexOf(e.key);
    const idx = k >= 0 ? k : d;
    if (idx >= 0 && quizOpen) { e.preventDefault(); choose(qButtons[idx].dataset.choice); }
  }
});

function choose(choice) {
  if (!quizOpen) return;
  closeQuiz();
  current?.kill();
  if (choice === 'scream') return scream();
  tried.add(choice);
  phase = 'outcome';
  current = OUTCOMES[choice]();
  current.call(openQuiz, null, '+=0.15');
  current.play();
}

// ── non-scream outcomes: a quick gag, then back to the question ──
const OUTCOMES = {
  slipper() {
    const tl = gsap.timeline({ paused: true });
    cam(tl, SHOT.two(), 0.5, 0);
    say(tl, 'She reaches for a slipper…', 0.1, { sr: 'She raises a slipper, trembling.' });
    tl.set(Wst.near, { tx: 34, ty: -322, bend: -1 }, 0.2);
    tl.to(Wst.near, { ik: 1, duration: 0.45, ease: 'back.out(1.6)' }, 0.2);
    pop(Wst, { slipper: 1 }, 0.35, tl, 0.35);
    tl.to(Wst, { tremble: 1, brow: 0.6, duration: 0.8 }, 0.6);
    tl.to(R, { stiff: 0, wide: 0.2, duration: 0.2 }, 1.2);
    tl.add(scuttle([{ x: R.x - 16, y: R.y + 2, d: 0.22, ease: 'power2.out' }]), 1.35);
    tl.to(R, { look: -10, duration: 0.3, yoyo: true, repeat: 1 }, 1.6);
    say(tl, 'The slipper is raised. The courage is not.', 1.7);
    tl.to(Wst.near, { ik: 0, duration: 0.9, ease: 'power2.inOut' }, 2.6);
    tl.to(Wst, { slipper: 0, duration: 0.3, ease: 'back.in(2)' }, 2.9);
    tl.to(Wst, { tremble: 0.18, brow: 1, duration: 0.4 }, 3.2);
    tl.to(R, { stiff: 1, wide: 1, duration: 0.2 }, 3.2);
    tl.to({}, { duration: 0.6 }, 3.4);
    return tl;
  },
  ignore() {
    const tl = gsap.timeline({ paused: true });
    cam(tl, SHOT.two(), 0.5, 0);
    say(tl, 'She did not see it. Nobody saw anything.', 0.1, { sr: 'She turns away, whistling, pretending not to see it.' });
    tl.to(Wst, { headTurn: -1, duration: 0.3, ease: 'power2.inOut' }, 0.3);
    tl.to(Wst, { wide: 0, brow: 0.3, squint: 0.85, oh: 0.45, tremble: 0, duration: 0.3 }, 0.4);
    tl.to(Wst, { notes: 1, duration: 0.3 }, 0.6);
    tl.to(R, { stiff: 0, wide: 0, duration: 0.2 }, 0.7);
    const nx = Math.max(800, R.x - 80);
    tl.add(scuttle([{ x: nx + 40, y: 744, d: 0.4 }, { pause: 0.3, look: 15 }, { pause: 0.2, look: 0 }, { x: nx, y: 746, d: 0.35 }]), 0.9);
    tl.to(Wst, { notes: 0, duration: 0.2 }, 2.4);
    tl.to(Wst, { headTurn: 1, duration: 0.18, ease: 'power3.out' }, 2.5);
    pop(Wst, { squint: 0, wide: 1, brow: 1, oh: 0.8 }, 2.6, tl, 0.22);
    tl.to(Wst, { keyframes: { hair: [0.35, 1.1, 0.35] }, duration: 0.5 }, 2.6);
    pop(R, { stiff: 1, wide: 1 }, 2.6, tl, 0.2);
    tl.set(Wst, { tremble: 0.18 }, 2.8);
    say(tl, 'She did not see it. It definitely saw her.', 2.6);
    tl.to({}, { duration: 1.2 }, 2.9);
    return tl;
  },
  gerald() {
    const tl = gsap.timeline({ paused: true });
    cam(tl, portrait() ? { cx: R.x, cy: R.y - 40, z: 3.4 } : { cx: R.x - 20, cy: R.y - 50, z: 3.3 }, 0.6, 0);
    say(tl, 'She names it Gerald.', 0.1, { sr: 'She names the cockroach Gerald. Gerald gets a little name tag and a hat, and does a happy spin.' });
    tl.to(R, { stiff: 0, wide: 0.35, duration: 0.2 }, 0.5);
    pop(R, { tag: 1 }, 0.7, tl, 0.45);
    pop(R, { hat: 1 }, 0.9, tl, 0.3);
    tl.to(R, { spin: '+=360', duration: RM ? 0.01 : 0.8, ease: 'power2.inOut' }, 1.2);
    say(tl, 'Gerald is delighted. Gerald is moving in.', 1.9);
    tl.to(R, { look: 16, duration: 0.2, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 2.2);
    cam(tl, SHOT.two(), 0.5, 3.1);
    tl.to(R, { stiff: 1, wide: 1, duration: 0.2 }, 3.2);
    tl.to({}, { duration: 0.7 }, 3.3);
    return tl;
  },
};

// ── beat 6: SCREAM ──
function scream() {
  warmFinale(); // no-op if the question already warmed it
  phase = 'scream';
  skipBtn.textContent = 'Skip ⏭';
  skipBtn.hidden = false;
  const tl = gsap.timeline();
  current = tl;
  srEl.textContent = 'She screams.';
  cam(tl, SHOT.scream(), 0.6, 0, 'power3.inOut');
  // the inhale
  // both palms to the cheeks, elbows out: the far arm comes in front of her hair for this
  tl.call(() => farArm.parentNode.insertBefore(farArm, nearArm), null, 0.1);
  tl.set(Wst.far, { tx: -24, ty: -250, bend: -1 }, 0.1);
  tl.set(Wst.near, { tx: 32, ty: -250, bend: 1 }, 0.1);
  tl.to([Wst.far, Wst.near], { ik: 1, duration: 0.5, ease: 'back.out(1.4)' }, 0.25);
  tl.to(Wst, { squash: 0.05, squint: 1, oh: 0.3, brow: 0.2, tremble: 0, duration: 0.55, ease: 'power2.in' }, 0.3);
  tl.addLabel('aah', 1.0);
  tl.to(Wst, { squash: -0.04, squint: 0, wide: 1, scream: 1, oh: 0, brow: 1.2, duration: RM ? 0.01 : 0.18, ease: 'back.out(2.5)' }, 'aah');
  tl.to(Wst, { keyframes: { hair: [0.4, 1.4, 0.9] }, duration: 0.4 }, 'aah');
  pop(st, { burstW: 1 }, 'aah', tl, 0.3);
  tl.set(Wst, { tremble: 1 }, 'aah');
  if (!RM) tl.to(st.cam, { shake: 1, duration: 0.25 }, 'aah');
  tl.call(() => caption('AAAAAAAAAAAAAAAAAAAAH!', { big: true, sr: '', speed: 0.05 }), null, 'aah');

  if (RM || !morph) {
    // a calm crossfade through Munch's colours
    tl.to(st, { munch: 1, duration: 1.2 }, 'aah+=0.6');
    tl.to(munchFade, { opacity: 1, duration: 0.9, ease: 'power1.in' }, 'aah+=1.6');
    tl.call(() => prepareFinale(), null, 'aah+=2.5');
    tl.to(munchFade, { opacity: 0, duration: 1.2, ease: 'power1.out' }, 'aah+=2.6');
    tl.call(() => finishFinale(), null, 'aah+=3.4');
    return;
  }

  // One continuous motion, all in one shader: her scream leaves her mouth as rings of
  // Munch's colours, the rings bend into his swirling sky, and the painting surfaces
  // through that sky into its frame while the rest melts away into the gallery wall.
  tl.addLabel('rings', 'aah+=0.12');
  tl.call(() => {
    prepareFinale();
    const m = svg.querySelector('#wScream').getBoundingClientRect();
    Object.assign(st.morph, { on: true, time: 0, ring: 0, swirl: 0, reveal: 0, disp: 1, alpha: 1, ox: m.left + m.width / 2, oy: m.top + m.height / 2 });
    canvas.style.display = 'block';
  }, null, 'rings');
  tl.to(st.morph, { ring: 1, duration: 2.0, ease: 'power2.in' }, 'rings');       // rings ripple out until they fill the screen
  tl.to(st.morph, { swirl: 1, duration: 1.9, ease: 'sine.inOut' }, 'rings+=0.6'); // ...and bend into his sky
  tl.to(st.cam, { shake: 0.2, duration: 1.3, ease: 'power1.out' }, 'aah+=0.3');   // her shudder fades as the sky takes over
  tl.addLabel('under', 'rings+=2.0');
  tl.call(() => { finale.style.visibility = 'visible'; film.style.visibility = 'hidden'; caption(''); }, null, 'under');
  tl.set(st.cam, { shake: 0 }, 'under');
  tl.to(st.morph, { reveal: 1, duration: 2.6, ease: 'power2.inOut' }, 'under+=0.25');
  tl.to(st.morph, { disp: 0, duration: 3.0, ease: 'power3.out' }, 'under+=0.25');
  tl.call(() => finishFinale(), null, 'under+=2.75');
}

function prepareFinale() {
  finale.hidden = false;
  finale.style.visibility = RM || !morph ? 'visible' : 'hidden';
  gsap.set(painting, { opacity: RM || !morph ? 1 : 0 });
  gsap.set(finale.querySelectorAll('.plaque, .gazette'), { opacity: 0, y: 18 });
  finale.querySelector('.gazette').scrollTop = 0;
  document.body.classList.add('is-finale');
}

let finaleDone = false;
function finishFinale() {
  if (finaleDone) return;
  finaleDone = true;
  phase = 'finale';
  skipBtn.hidden = true;
  finale.style.visibility = 'visible';
  film.style.visibility = 'hidden';
  gsap.set(painting, { opacity: 1 });
  srEl.textContent = 'The scene dissolves into The Scream by Edvard Munch, 1893, National Gallery of Norway. An idea by a friend.';
  gsap.to(canvas, { opacity: 0, duration: RM ? 0 : 0.45, onComplete: () => { st.morph.on = false; canvas.style.display = 'none'; canvas.style.opacity = ''; } });
  // the plaque, then the gazette, settle in beside the painting (transform + opacity only)
  gsap.to(finale.querySelector('.plaque'), { opacity: 1, y: 0, duration: RM ? 0 : 0.7, ease: 'power3.out', delay: RM ? 0 : 0.1 });
  gsap.to(finale.querySelector('.gazette'), { opacity: 1, y: 0, duration: RM ? 0 : 0.9, ease: 'power3.out', delay: RM ? 0 : 0.3 });
  setTimeout(() => $('#replay').focus({ preventScroll: true }), RM ? 0 : 600);
}

// ── skip / replay ──
let intro = null;
skipBtn.addEventListener('click', () => {
  if (phase === 'intro' && intro) {
    intro.progress(1);
    capTween?.kill(); caption('', { sr: 'Skipped ahead.' });
    openQuiz();
  } else if (phase === 'scream' && current) {
    current.progress(1);
    prepareFinale(); finishFinale();
  }
});

function startFilm() {
  current?.kill(); intro?.kill();
  gsap.killTweensOf([st, st.cam, st.morph, Wst, Wst.far, Wst.near, R]);
  resetState();
  farArm.parentNode.insertBefore(farArm, farArmHome);
  tried = new Set(); quizOpen = false; finaleDone = false; phase = 'intro';
  quiz.hidden = true; dim.classList.remove('on');
  skipBtn.innerHTML = 'Skip to the question <span aria-hidden="true">⏭</span>';
  skipBtn.hidden = false;
  film.style.visibility = 'visible';
  caption('');
  intro = buildIntro();
  intro.play(0);
}

$('#replay').addEventListener('click', () => {
  document.body.classList.remove('is-finale');
  gsap.to(finale, {
    opacity: 0, duration: RM ? 0 : 0.5, onComplete: () => {
      finale.style.visibility = 'hidden'; gsap.set(finale, { clearProps: 'opacity' }); // stays laid out (invisible) so a replay's finale is hitch-free too
      startFilm();
      skipBtn.focus({ preventScroll: true });
    },
  });
});

// ── portal out ──
document.querySelectorAll('[data-portal]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  let x = e.clientX, y = e.clientY;
  if (!x && !y) { const r = a.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
  portalTo('/', { x: x / innerWidth, y: y / innerHeight });
}));

// ── go ──
// Paint the first frame of the title card now (so the portal opens onto it),
// then roll film once the portal has torn open or straight away.
intro = buildIntro();
intro.progress(0).pause();
let rolling = false;
const roll = () => { if (rolling) return; rolling = true; intro.play(0); };
const fontsReady = Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 700))]);
// start the film while the arrival swirl is still settling, so the title card comes in as part of
// the same motion (not after it); if there was no swirl, start right away
Promise.race([portalIn, new Promise((r) => setTimeout(r, 520))]).then(() => fontsReady.then(roll));
setTimeout(() => fontsReady.then(roll), 950); // when arriving through the portal, start under the opening vortex
