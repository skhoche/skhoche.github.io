// ─────────────────────────────────────────────────────────────
//  The swirl: one continuous camera move between worlds (pages).
//
//  The whole trip is a single curve over u ∈ [0, 2]:
//    u = 0 … 1   leaving (the homepage twists its painting into a vortex,
//                zooming into the eye and tinting toward the destination)
//    u = 1       the page changes (the vortex is at full speed here)
//    u = 1 … 2   arriving (the same vortex keeps turning, decelerates and
//                dissolves into the new page)
//  Because both halves sample one smooth curve, speed is continuous across the
//  page change: it reads as one motion, not two transitions stacked together.
//  Going back plays the same curve in reverse (2 → 1 here, 1 → 0 on the home page).
//
//  Hand-off between pages (sessionStorage):
//    'portal'     { x, y, t, tint }  vortex centre (viewport fractions, y down)
//    'portalSnap' { src, x, y }       the homepage frame captured at u = 1
// ─────────────────────────────────────────────────────────────

import { worldFor, hexToRgb01 } from './worlds.js';

export const SWIRL = {
  spin: 7.0,      // total radians of twist at the eye, u: 0 → 2
  zoom: 0.5,      // total zoom into the eye, u: 0 → 2
  half: 950,      // ms for each half (leave, arrive): equal halves keep speed continuous
  arrive: 450,    // ms for the arrival half on the new page: same motion, played quicker, so its
                  // mostly-teal stretch passes before it can read as a freeze
};

const KEY = 'portal';
const SNAP = 'portalSnap';
const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

/** The shared curve. */
export function curve(u) {
  const s = smooth01(u / 2);                      // speed peaks exactly at u = 1
  return {
    spin: SWIRL.spin * s,
    zoom: SWIRL.zoom * s,
    reach: 0.14 + 2.4 * smooth01(u / 1.0),        // the swirl's reach widens to the whole screen by u = 1
    tint: 0.55 * smooth01((u - 0.35) / 0.65),     // colours lean toward the destination
    alpha: 1 - smooth01((u - 1.08) / 0.92),       // on arrival the vortex dissolves into the page
    smear: Math.sin(Math.PI * Math.min(1, Math.max(0, u / 2))), // motion blur follows speed
  };
}

// ── hand-off ──
export function setPortalHandoff(x, y, tint) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ x, y, t: Date.now(), tint })); } catch {}
}
export function takePortalHandoff() {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return Date.now() - v.t < 15000 ? v : null;
  } catch { return null; }
}
export function saveSnapshot(dataURL, x, y, u = 1) {
  try { sessionStorage.setItem(SNAP, JSON.stringify({ src: dataURL, x, y, u })); } catch {}
}
export function getSnapshot() {
  try { return JSON.parse(sessionStorage.getItem(SNAP) || 'null'); } catch { return null; }
}
export function clearArrivalCover() { document.documentElement.classList.remove('portal-arriving'); }

/**
 * Warm the destination so the page change (the one frozen moment) is as short as
 * possible: fetch its HTML, then preload the scripts and styles it will ask for.
 */
const warmed = new Set();
export function prefetch(url) {
  if (warmed.has(url)) return;
  warmed.add(url);
  const add = (rel, href, as) => {
    if (document.querySelector(`link[href="${href}"]`)) return;
    const l = document.createElement('link');
    l.rel = rel; l.href = href; if (as) l.as = as;
    document.head.appendChild(l);
  };
  fetch(url, { credentials: 'same-origin' }).then((r) => r.text()).then((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script[type="module"][src]').forEach((el) => add('modulepreload', new URL(el.getAttribute('src'), new URL(url, location.href)).href));
    doc.querySelectorAll('link[rel="stylesheet"][href], link[rel="modulepreload"][href]').forEach((el) => add(el.rel === 'stylesheet' ? 'preload' : 'modulepreload', new URL(el.getAttribute('href'), new URL(url, location.href)).href, el.rel === 'stylesheet' ? 'style' : undefined));
    doc.querySelectorAll('img[src]').forEach((el) => add('prefetch', new URL(el.getAttribute('src'), new URL(url, location.href)).href));
  }).catch(() => {});
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

// ── renderer: continues the vortex on top of the captured frame ──
const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = `
precision highp float;
uniform sampler2D uSnap;
uniform vec2 uRes;
uniform vec2 uC;          // vortex eye (uv, y up)
uniform float uSpin;      // twist to add on top of what the frame already has
uniform float uZoomTot;   // total zoom now
uniform float uZoomBase;  // zoom already baked into the captured frame
uniform float uReach;
uniform float uSmear;
uniform vec3 uTint;       // destination colour
uniform float uTintAmt;   // extra tint beyond what the frame already has
uniform float uAlpha;
vec3 sample(vec2 uv, float a, float extra) {
  vec2 d = (uv - uC) * vec2(a, 1.0);
  float r = length(d);
  float fall = exp(-pow(r / uReach, 2.0));
  float ang = (uSpin + extra) * fall;
  float cs = cos(ang), sn = sin(ang);
  d = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  d *= (1.0 - uZoomTot * fall) / max(1.0 - uZoomBase * fall, 0.05);
  vec2 s = clamp(uC + d / vec2(a, 1.0), 0.0, 1.0);
  return texture2D(uSnap, vec2(s.x, 1.0 - s.y)).rgb;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float a = uRes.x / uRes.y;
  vec3 col = (sample(uv, a, 0.0) + sample(uv, a, 0.07 * uSmear)) * 0.5;
  col = mix(col, uTint, uTintAmt);
  gl_FragColor = vec4(col * uAlpha, uAlpha);
}`;

function makeRenderer(img) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:100000;pointer-events:none;';
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.bindAttribLocation(prog, 0, 'p');
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const U = {};
  ['uRes', 'uC', 'uSpin', 'uZoomTot', 'uZoomBase', 'uReach', 'uSmear', 'uTint', 'uTintAmt', 'uAlpha'].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  canvas.width = innerWidth;   // standard density: it's a moving blur
  canvas.height = innerHeight;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(U.uRes, canvas.width, canvas.height);
  document.body.appendChild(canvas);
  return {
    /**
     * draw the vortex at curve position u. `from` is the curve position the picture on screen
     * already shows (the grabbed frame, plus any rigid turn `rot`/`scale` the CSS cover added).
     */
    draw(u, cx, cy, tint, { from = 1, snapU = 1 } = {}) {
      const c = curve(u), base = curve(from), snapC = curve(snapU);
      gl.uniform2f(U.uC, cx, 1 - cy);
      gl.uniform1f(U.uSpin, c.spin - base.spin);
      gl.uniform1f(U.uZoomTot, c.zoom);
      gl.uniform1f(U.uZoomBase, base.zoom);
      gl.uniform1f(U.uReach, c.reach);
      gl.uniform1f(U.uSmear, c.smear);
      gl.uniform3f(U.uTint, tint[0], tint[1], tint[2]);
      gl.uniform1f(U.uTintAmt, Math.max(0, c.tint - snapC.tint));
      gl.uniform1f(U.uAlpha, c.alpha);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() { canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}

/**
 * Arrive on a subpage: continue the vortex from the captured frame (u: 1 → 2),
 * decelerating and dissolving into this page. Call this first thing.
 */
export async function arrive({ force = false } = {}) {
  const h = takePortalHandoff();
  const snap = getSnapshot();
  if ((!h && !force) || reduced()) { clearArrivalCover(); return !!h; }
  const cx = snap?.x ?? h?.x ?? 0.5, cy = snap?.y ?? h?.y ?? 0.5;
  const tint = hexToRgb01(worldFor(location.pathname).tint);
  let r = null;
  let imgEl; try { imgEl = window.__portalImg && window.__portalImg.src ? await window.__portalImg.decode().then(() => window.__portalImg) : await loadImage(snap.src); } catch { try { imgEl = await loadImage(snap.src); } catch {} }
  try { if (imgEl) r = makeRenderer(imgEl); } catch { r = null; }
  if (!r) { clearArrivalCover(); return fadeVeil(0); }
  // continue from exactly the frame on screen (grabbed at snapU, a hair before u = 1)
  const snapU = snap.u ?? 1;
  const u0 = snapU;
  const opts = { from: snapU, snapU };
  r.draw(u0, cx, cy, tint, opts); // pixel-identical to the captured frame…
  clearArrivalCover();            // …so dropping the first-paint cover is invisible
  const t0 = performance.now();
  return new Promise((resolve) => {
    const tick = (now) => {
      const u = Math.min(2, u0 + (now - t0) / SWIRL.arrive);
      r.draw(u, cx, cy, tint, opts);
      if (u < 2) requestAnimationFrame(tick);
      else { r.destroy(); resolve(true); }
    };
    requestAnimationFrame(tick);
  });
}

/**
 * Leave a subpage for `url` (usually '/'): the vortex fades in over this page,
 * speeding up (the arrival curve played backwards, u: 2 → 1), then navigates.
 * The homepage picks up at u = 1 and unwinds to 0.
 */
export async function leave(url = '/') {
  const snap = getSnapshot();
  const here = worldFor(location.pathname);
  setPortalHandoff(snap?.x ?? 0.5, snap?.y ?? 0.5, here.tint);
  if (reduced()) { location.href = url; return; }
  prefetch(url);
  let r = null;
  try { if (snap?.src) r = makeRenderer(await loadImage(snap.src)); } catch { r = null; }
  if (!r) { await fadeVeil(1); location.href = url; return; }
  const tint = hexToRgb01(here.tint);
  const t0 = performance.now();
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / SWIRL.half);
    r.draw(2 - k, snap.x, snap.y, tint, { from: snap.u ?? 1, snapU: snap.u ?? 1 });
    if (k < 1) requestAnimationFrame(tick);
    else location.href = url;
  };
  requestAnimationFrame(tick);
}

// back-compat names
export const playPortalIn = arrive;
export const portalTo = (url) => leave(url);

// fallback when there is no captured frame (e.g. a direct visit): a quick soft fade
function fadeVeil(to) {
  const v = document.createElement('div');
  v.setAttribute('aria-hidden', 'true');
  v.style.cssText = 'position:fixed;inset:0;z-index:100000;pointer-events:none;background:linear-gradient(160deg,#6f9fe0,#9cc24a 60%,#5d8a2a);';
  document.body.appendChild(v);
  const anim = v.animate(to ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-in-out', fill: 'forwards' });
  return anim.finished.then(() => { if (!to) v.remove(); return true; });
}

/**
 * Inline this in each page's <head> (before any CSS): if we're arriving through
 * the swirl, the captured frame covers the page from the very first paint.
 */
export const ARRIVAL_SNIPPET = `(function(){try{var h=sessionStorage.getItem('portal'),s=sessionStorage.getItem('portalSnap');if(!h||!s)return;if(Date.now()-JSON.parse(h).t>15000)return;var src=JSON.parse(s).src;window.__portalImg=new Image();window.__portalImg.src=src;var d=document.documentElement;d.classList.add('portal-arriving');var st=document.createElement('style');st.textContent='html.portal-arriving::after{content:"";position:fixed;inset:0;z-index:2147483647;background:#7a9a52 url('+src+') center/100% 100% no-repeat;pointer-events:none}';document.head.appendChild(st);setTimeout(function(){d.classList.remove('portal-arriving')},6000);}catch(e){}})();`;
