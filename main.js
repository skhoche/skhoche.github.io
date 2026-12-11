import '@fontsource-variable/inter-tight';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/gochi-hand';
import './style.css';
import { setPortalHandoff, takePortalHandoff, saveSnapshot, clearArrivalCover, curve, SWIRL, prefetch } from './shared/portal.js';
import { worldFor, hexToRgb01 } from './shared/worlds.js';

// ─────────────────────────────────────────────────────────────
//  Homepage scene: an alpine meadow, hand-painted in oil pastel.
//
//  1. PAINT pass: thousands of oriented brush dabs. Sky strokes curl
//     around the sun, peaks are stroked down their slopes, forest is
//     dabbed vertically, the stream horizontally, and wildflowers sit
//     on top as individual pastel marks.
//     Where the cursor passes, grass bends away, and inside its soft,
//     fading trail individual dabs flip to the scene as a vision model
//     sees it (segmentation colours), dissolving back stroke by stroke.
//  2. COMPOSITE pass: paper tooth and grain over the painting.
// ─────────────────────────────────────────────────────────────

const canvas = document.querySelector('.scene');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

// Scene geometry shared by both passes, so the painting and the
// segmentation map always line up exactly.
const COMMON = `
precision highp float;
uniform float uTime;
uniform vec2 uMouse;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
// ── layer heights (fraction of screen height); x in aspect units ──
// The outlines (snow peaks, ridges, forest, meadow) are pure functions of x, so
// they are baked once into a lookup texture on resize (see bakeHeights in JS)
// instead of re-running ridged noise hundreds of times per pixel every frame.
// Each texel packs two 16-bit heights: uH1 = (meadow, forest), uH2 = (far ridge, peaks).
uniform sampler2D uH1;
uniform sampler2D uH2;
uniform vec2 uHMap;   // x0, 1/span: texture u = (x - x0) * invSpan
float unpack16(vec2 hl) { return (hl.x * 65280.0 + hl.y * 255.0) / 65535.0; }
float hNear(float x)   { return unpack16(texture2D(uH1, vec2((x - uHMap.x) * uHMap.y, 0.5)).rg); }
float hForest(float x) { return unpack16(texture2D(uH1, vec2((x - uHMap.x) * uHMap.y, 0.5)).ba); }
float hFar(float x)    { return unpack16(texture2D(uH2, vec2((x - uHMap.x) * uHMap.y, 0.5)).rg); }
float hMtn(float x, float a) { return unpack16(texture2D(uH2, vec2((x - uHMap.x) * uHMap.y, 0.5)).ba); }

// winding stream: narrow near the horizon, wide toward the viewer
float streamDist(vec2 q, float a, float top) {
  float t = clamp(q.y / top, 0.0, 1.0);            // 0 at the bottom, 1 at the meadow's far edge
  float xs = a * (0.36 + 0.10 * sin(t * 7.0 + 0.8) + 0.18 * (1.0 - t) * (1.0 - t));
  float w = mix(0.07, 0.004, pow(t, 0.7));
  return abs(q.x - xs) - w;
}

// id: 0 sky, 1 sun, 2 far ridge, 3 forest, 4 meadow, 5 flower, 6 snow peaks, 7 stream
float classify(vec2 q, vec2 par, float a, vec2 sunQ, float sunR, out float edge) {
  float xn = q.x + par.x * 0.10, xr = q.x + par.x * 0.055, xf = q.x + par.x * 0.03, xk = q.x + par.x * 0.012;
  float yn = hNear(xn) + par.y * 0.02;
  float yr = hForest(xr) + par.y * 0.012;
  float yf = hFar(xf) + par.y * 0.007;
  if (q.y < yn) {
    float sd = streamDist(vec2(xn, q.y), a, yn - 0.004);
    if (sd < 0.0) { edge = -sd; return 7.0; }
    edge = min(yn - q.y, sd);
    return 4.0;
  }
  if (q.y < yr) { edge = min(yr - q.y, q.y - yn); return 3.0; }
  if (q.y < yf) { edge = min(yf - q.y, q.y - max(yn, yr)); return 2.0; }
  float yk = hMtn(xk, a) + par.y * 0.003;
  if (q.y < yk) { edge = min(yk - q.y, q.y - yf); return 6.0; }
  float ds = length(q - sunQ) - sunR;
  if (ds < 0.0) { edge = -ds; return 1.0; }
  edge = min(q.y - max(yf, yk), ds);
  return 0.0;
}

// wildflowers: denser and larger toward the viewer
vec2 flowerCell(vec2 q, vec2 uv) { return floor(q * vec2(80.0, 30.0) * (1.25 - uv.y * 1.6)); }
bool isFlower(vec2 q, vec2 uv, vec2 par) {
  float top = hNear(q.x + par.x * 0.1);
  float depth = clamp(uv.y / top, 0.0, 1.0);
  float drift = fbm(q * vec2(3.0, 6.0) + 5.0);   // flowers grow in drifts, not evenly
  return hash(flowerCell(q, uv)) > mix(0.80, 0.96, depth) - (drift - 0.45) * 0.45 && uv.y < top - 0.02;
}

vec2 sunPos(float a, vec2 par) { return vec2(0.2 * a, 0.83) + par * vec2(0.08 * a, 0.05); }
float sunRadius(float a) { return 0.05 * clamp(a * 1.1, 0.6, 1.0); }
`;

// ── PAINT: oil-pastel dabs ────────────────────────────────────
const PAINT = COMMON + `
uniform vec2 uRes;
uniform float uS;          // brush cell size, px
uniform sampler2D uMask;   // soft cursor trail (canvas, rows top-down)
uniform vec2 uCursor;      // lightly smoothed cursor, 0..1, y up

// the model's view, mixed as pastels so it belongs to the painting
vec3 modelView(float id) {
  vec3 c;
  if (id < 0.5) c = vec3(0.27, 0.51, 0.71);        // sky
  else if (id < 1.5) c = vec3(0.98, 0.67, 0.12);   // sun
  else if (id < 2.5) c = vec3(0.60, 0.92, 0.60);   // terrain
  else if (id < 3.5) c = vec3(0.42, 0.56, 0.14);   // tree
  else if (id < 4.5) c = vec3(0.73, 0.33, 0.85);   // grass
  else if (id < 5.5) c = vec3(0.20, 0.95, 0.95);   // flower
  else if (id < 6.5) c = vec3(0.58, 0.40, 0.29);   // mountain
  else c = vec3(0.16, 0.27, 0.86);                 // water
  return mix(c, vec3(1.0, 0.98, 0.94), 0.12);
}

vec3 flowerColor(float h) {
  float k = fract(h * 13.7);
  if (k < 0.40) return mix(vec3(0.50, 0.38, 0.86), vec3(0.62, 0.50, 0.93), fract(h * 51.0)); // lupine
  if (k < 0.60) return vec3(0.90, 0.30, 0.33);                                               // paintbrush red
  if (k < 0.82) return vec3(0.98, 0.80, 0.22);                                               // buttercup yellow
  if (k < 0.92) return vec3(0.98, 0.97, 0.94);                                               // white daisy
  return vec3(0.95, 0.55, 0.75);                                                             // pink
}

// flat "pigment" per region; the strokes supply the texture
vec3 pigment(vec2 q, vec2 uv, float id, vec2 sunQ, float sunR, float a, vec2 par) {
  if (id < 0.5) {
    vec3 c = mix(vec3(0.70, 0.82, 0.94), vec3(0.42, 0.62, 0.89), smoothstep(0.5, 1.0, uv.y));
    float r = length(q - sunQ);
    c = mix(c, vec3(1.0, 0.98, 0.90), exp(-r * 7.0) * 0.7);
    float cloud = fbm(vec2(q.x * 1.8 - uTime * 0.01, q.y * 5.0));
    c = mix(c, vec3(0.99, 0.99, 0.98), smoothstep(0.56, 0.8, cloud) * 0.7 * smoothstep(0.6, 0.95, uv.y));
    return c;
  }
  if (id < 1.5) return mix(vec3(1.0, 0.92, 0.55), vec3(1.0, 0.80, 0.30), length(q - sunQ) / sunR);
  if (id < 2.5) return mix(vec3(0.42, 0.52, 0.66), vec3(0.56, 0.63, 0.76), fbm(q * 4.0));        // blue-violet haze ridge
  if (id < 3.5) return mix(vec3(0.10, 0.27, 0.22), vec3(0.18, 0.40, 0.28), fbm(q * 6.0 + 3.0));   // conifer forest
  if (id < 4.5) {
    vec3 c = mix(vec3(0.27, 0.47, 0.14), vec3(0.58, 0.74, 0.28), smoothstep(0.0, 0.3, uv.y));
    return c * (0.84 + 0.3 * fbm(q * vec2(6.0, 3.0)));
  }
  if (id < 5.5) return flowerColor(hash(flowerCell(q, uv)));
  if (id > 6.5) {
    // stream: reflects the sky, lighter ripples
    float t = q.y / 0.3;
    return mix(vec3(0.36, 0.55, 0.78), vec3(0.78, 0.88, 0.96), 0.35 + 0.4 * noise(vec2(q.x * 30.0, q.y * 120.0)) + 0.25 * t);
  }
  // snow peaks: mostly white, lit faces warm, shadow faces blue
  float xk = q.x + par.x * 0.012;
  float h = hMtn(xk, a);
  float slope = (hMtn(xk + 0.004, a) - hMtn(xk - 0.004, a)) / 0.008;
  float lit = smoothstep(-0.7, 0.7, slope);                 // the sun is on the left
  float snowLine = 0.575 + 0.035 * noise(vec2(q.x * 22.0, 4.0)) + 0.02 * noise(vec2(q.x * 70.0, q.y * 30.0));
  float snow = smoothstep(snowLine - 0.008, snowLine + 0.012, q.y);
  vec3 rock = mix(vec3(0.28, 0.32, 0.48), vec3(0.52, 0.55, 0.68), lit);
  vec3 snowCol = mix(vec3(0.70, 0.78, 0.92), vec3(1.0, 0.99, 0.97), lit);
  vec3 c = mix(rock, snowCol, snow);
  // exposed rock streaks running down through the snow
  c = mix(c, rock, step(0.78, noise(vec2(q.x * 60.0 + q.y * 20.0 * sign(slope), q.y * 6.0))) * snow * 0.6 * smoothstep(h - 0.01, h - 0.08, q.y));
  return mix(c, vec3(0.80, 0.86, 0.94), smoothstep(0.56, 0.47, q.y) * 0.3); // haze at the base
}

// the direction each brush stroke travels, by what it is painting
vec2 strokeDir(float id, vec2 q, vec2 sunQ, float a, vec2 par, float h) {
  vec2 d;
  if (id < 1.5) { vec2 r = q - sunQ; d = vec2(-r.y, r.x); }                  // curl around the sun
  else if (id < 2.5) d = vec2(1.0, 0.08);                                    // haze ridge: horizontal
  else if (id < 3.5) d = vec2(0.05, 1.0);                                    // conifers: vertical
  else if (id < 5.5) d = vec2(0.24 * sin(uTime * 1.1 + q.x * 7.0 + q.y * 9.0), 1.0); // grass + flowers sway
  else if (id > 6.5) d = vec2(1.0, 0.02);                                    // water: horizontal
  else { float xk = q.x + par.x * 0.012; d = vec2(1.0, (hMtn(xk + 0.004, a) - hMtn(xk - 0.004, a)) / 0.008); } // down the slope
  if (id > 2.5 && id < 5.5) {
    vec2 tc = q - vec2(uCursor.x * a, uCursor.y);
    float w = exp(-dot(tc, tc) / 0.014) * (id < 3.5 ? 0.35 : 1.0);
    d.x += sign(tc.x) * w * 1.7;                    // lean away, like a hand through the grass
  }
  float ang = (h - 0.5) * (id > 2.5 && id < 5.5 ? 0.45 : 0.7);
  d = normalize(d);
  return vec2(d.x * cos(ang) - d.y * sin(ang), d.x * sin(ang) + d.y * cos(ang));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float a = uRes.x / uRes.y;
  vec2 par = uMouse - 0.5;
  vec2 sunQ = sunPos(a, par);
  float sunR = sunRadius(a);

  // underpainting: flat pigment, a touch darker, showing between dabs
  vec2 uv0 = frag / uRes;
  vec2 q0 = vec2(uv0.x * a, uv0.y);
  float e0;
  float id0 = classify(q0, par, a, sunQ, sunR, e0);
  vec3 col = pigment(q0, uv0, id0, sunQ, sunR, a, par) * 0.9;

  float bestZ = -1.0;
  vec2 base = floor(frag / uS);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = base + vec2(float(i), float(j));
      float h1 = hash(cell), h2 = hash(cell + 17.31), h3 = hash(cell + 41.7);
      vec2 cen = (cell + 0.15 + 0.7 * vec2(h1, h2)) * uS;
      vec2 cuv = cen / uRes;
      vec2 cq = vec2(cuv.x * a, cuv.y);
      float e;
      float id = classify(cq, par, a, sunQ, sunR, e);
      if (id > 3.5 && id < 4.5 && isFlower(cq, cuv, par)) id = 5.0;

      // stroke size by region (half-length, half-width) in brush cells
      float L = 1.15, Wd = 0.42;
      if (id > 3.5 && id < 4.5) { L = 1.25; Wd = 0.26; }
      else if (id > 4.5 && id < 5.5) { float near = 1.0 - clamp(cuv.y / 0.3, 0.0, 1.0); L = 0.6 + 0.7 * near; Wd = 0.3 + 0.12 * near; }
      else if (id > 2.5 && id < 3.5) { L = 0.9; Wd = 0.3; }
      else if (id < 0.5) { L = 1.35; Wd = 0.46; }
      else if (id > 6.5) { L = 1.3; Wd = 0.22; }
      L *= uS * (0.85 + 0.35 * h3);
      Wd *= uS * (0.85 + 0.3 * h1);

      vec2 dir = strokeDir(id, cq, sunQ, a, par, h2);
      vec2 loc = frag - cen;
      float u = dot(loc, dir), v = dot(loc, vec2(-dir.y, dir.x));
      float un = u / L;
      float taper = 1.0 - 0.45 * un * un;                       // pointed ends, fat belly
      float shape = un * un + pow(v / (Wd * taper), 2.0);
      float rough = noise(vec2(v * 0.6, u * 0.09) + cell * 3.1); // waxy, broken edges
      float thr = 1.0 - 0.38 * rough;
      float z = h3 + (id > 3.5 && id < 5.5 ? 0.25 : 0.0) + (id > 4.5 && id < 5.5 ? 0.6 : 0.0); // flowers on top
      if (shape < thr && z > bestZ) {
        bestZ = z;
        vec3 c = pigment(cq, cuv, id, sunQ, sunR, a, par);
        float m = texture2D(uMask, vec2(cuv.x, 1.0 - cuv.y)).r;
        if (m > 0.08 + 0.6 * h3) c = modelView(id);   // each stroke has its own threshold, so the edge dissolves dab by dab
        float calm = id < 0.5 ? 0.45 : 1.0;                       // the sky is painted more quietly
        c *= 1.0 + (0.2 * h3 - 0.1) * calm;                      // each dab mixed a little differently
        c += (vec3(h1, h2, h3) - 0.5) * 0.045 * calm;
        float bristle = noise(vec2(v * 1.4, u * 0.06) + h1 * 40.0);
        c *= 1.0 + (0.22 * bristle - 0.14) * calm;               // bristle streaks along the stroke
        c = mix(c, c * 1.08, smoothstep(1.0, 0.2, shape));       // more pressure in the middle
        col = c;
      }
    }
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── COMPOSITE: painting + tile reveal + paper ─────────────────
const COMPOSITE = COMMON + `
uniform vec2 uRes;
uniform sampler2D uPaint;
uniform vec2 uPortalC;   // vortex eye, uv (y up)
uniform float uSpin;     // twist at the eye (radians)        — from the shared curve
uniform float uZoom;     // zoom into the eye                  — from the shared curve
uniform float uReach;    // how far the swirl reaches          — from the shared curve
uniform float uSmear;    // motion blur, follows speed
uniform vec3 uTint;      // the destination world's colour
uniform float uTintAmt;

vec2 twist(vec2 uv, float a, float extra) {
  vec2 d = (uv - uPortalC) * vec2(a, 1.0);
  float r = length(d);
  float fall = exp(-pow(r / uReach, 2.0));
  float ang = (uSpin + extra) * fall;
  float cs = cos(ang), sn = sin(ang);
  d = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs) * (1.0 - uZoom * fall);
  return uPortalC + d / vec2(a, 1.0);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  float a = uRes.x / uRes.y;
  vec3 col;
  if (uSpin > 0.001 || uZoom > 0.001) {
    // the painting is dragged into a swirl, smeared along its spin like wet paint
    col = (texture2D(uPaint, clamp(twist(uv, a, 0.0), 0.0, 1.0)).rgb
         + texture2D(uPaint, clamp(twist(uv, a, 0.06 * uSmear), 0.0, 1.0)).rgb
         + texture2D(uPaint, clamp(twist(uv, a, 0.12 * uSmear), 0.0, 1.0)).rgb) / 3.0;
    col = mix(col, uTint, uTintAmt);
  } else {
    col = texture2D(uPaint, uv).rgb;
  }
  // pastel paper tooth: tiny flecks where the pigment didn't catch
  float tooth = noise(frag * 0.55) * 0.6 + noise(frag * 1.7) * 0.4;
  col = mix(col, vec3(0.96, 0.94, 0.88), smoothstep(0.72, 0.92, tooth) * 0.3);
  float grain = hash(frag + fract(uTime) * 61.0);
  col += (grain - 0.5) * 0.04;
  float vig = smoothstep(1.25, 0.35, length((uv - 0.5) * vec2(a * 0.75, 1.0)));
  col *= mix(0.88, 1.0, vig);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ── landscape outlines, baked on the CPU (same maths the scene was designed with) ──
const fract = (x) => x - Math.floor(x);
function hash2(x, y) {
  let px = fract(x * 123.34), py = fract(y * 456.21);
  const d = px * (px + 45.32) + py * (py + 45.32);
  px += d; py += d;
  return fract(px * py);
}
function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}
function fbm2(x, y) {
  let v = 0, a = 0.5;
  for (let i = 0; i < 4; i++) { v += a * noise2(x, y); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; a *= 0.5; }
  return v;
}
function ridge(x) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < 5; i++) { const n = noise2(x * f, 31 + i * 5.7); v += a * (1 - Math.abs(2 * n - 1)); f *= 2.1; a *= 0.5; }
  return v;
}
const hash1 = (x) => fract(Math.sin(x * 127.1) * 43758.5453);
function trees(x, density, seed) {
  const c = Math.floor(x * density), t = fract(x * density);
  const h = hash1(c + seed), tri = 1 - Math.abs(2 * t - 1);
  return h > 0.25 ? tri * (0.45 + 0.55 * h) : 0.15 * tri;
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const OUTLINE = {
  mtn: (x, a) => {
    const xn = x / a, e = smoothstep(0.1, 0.5, Math.abs(xn - 0.5));
    const summit = 0.13 * Math.exp(-Math.pow((xn - 0.76) / 0.11, 2));
    return 0.5 + (0.06 + 0.2 * e) * 1.4 * Math.pow(ridge(x * 1.25 + 0.6), 1.35) + summit;
  },
  far: (x) => 0.445 + 0.045 * fbm2(x * 1.3, 2) + 0.012 * trees(x, 90, 3),
  forest: (x) => 0.37 + 0.05 * fbm2(x * 1.6, 7) + 0.034 * trees(x, 48, 11),
  near: (x) => 0.3 + 0.016 * Math.sin(x * 2.4 + 1) + 0.022 * fbm2(x * 1.7, 13),
};
function pack16(out, i, v) {
  const q = Math.round(Math.min(1, Math.max(0, v)) * 65535);
  out[i] = q >> 8;
  out[i + 1] = q & 255;
}

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(fragSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragSrc));
  gl.bindAttribLocation(p, 0, 'p');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}
function makeTex(filter) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function start() {
  const paint = program(PAINT);
  const comp = program(COMPOSITE);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const paintTex = makeTex(gl.LINEAR);    // painted below screen res; pastel tolerates it
  const fbo = gl.createFramebuffer();
  const maskTex = makeTex(gl.LINEAR);     // soft trail, smoothly filtered
  const h1Tex = makeTex(gl.NEAREST);      // baked outlines (packed 16-bit, so no filtering)
  const h2Tex = makeTex(gl.NEAREST);
  const HN = 2048;
  function bakeHeights(a) {
    const x0 = -0.3, span = a + 0.6;
    const t1 = new Uint8Array(HN * 4), t2 = new Uint8Array(HN * 4);
    for (let i = 0; i < HN; i++) {
      const x = x0 + ((i + 0.5) / HN) * span;
      pack16(t1, i * 4, OUTLINE.near(x));
      pack16(t1, i * 4 + 2, OUTLINE.forest(x));
      pack16(t2, i * 4, OUTLINE.far(x));
      pack16(t2, i * 4 + 2, OUTLINE.mtn(x, a));
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, h1Tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, HN, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, t1);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, h2Tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, HN, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, t2);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(paint.p);
    gl.uniform2f(paint.u.uHMap, x0, 1 / span);
  }

  // The trail lives in a small 2D canvas: soft round dabs along the cursor path,
  // gently fading every frame. Strokes in the painting read it to decide whether
  // they show the model's view.
  const mask = document.createElement('canvas');
  const mctx = mask.getContext('2d');
  const MS = 6; // CSS px per mask pixel

  let dpr, W, H, PW, PH;

  // Adaptive quality: if the GPU can't keep up, step the internal resolution down.
  // The painting is soft by nature and the text is HTML, so this is hard to notice.
  const LEVELS = [1, 0.8, 0.64, 0.5];
  let level = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.75) * LEVELS[level];
    W = Math.floor(innerWidth * dpr);
    H = Math.floor(innerHeight * dpr);
    canvas.width = W;
    canvas.height = H;
    const ps = (innerWidth < 700 ? 0.85 : 0.8) * LEVELS[level];
    PW = Math.max(2, Math.floor(innerWidth * ps));
    PH = Math.max(2, Math.floor(innerHeight * ps));
    gl.bindTexture(gl.TEXTURE_2D, paintTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, PW, PH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, paintTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    mask.width = Math.ceil(innerWidth / MS);
    mask.height = Math.ceil(innerHeight / MS);
    mctx.fillStyle = '#000';
    mctx.fillRect(0, 0, mask.width, mask.height);

    gl.useProgram(paint.p);
    gl.uniform2f(paint.u.uRes, PW, PH);
    gl.uniform1f(paint.u.uS, (innerWidth < 700 ? 9 : 12) * ps); // brush ≈ 12 CSS px
    gl.uniform1i(paint.u.uMask, 1);
    gl.uniform1i(paint.u.uH1, 2);
    gl.uniform1i(paint.u.uH2, 3);
    bakeHeights(PW / PH);
    gl.useProgram(comp.p);
    gl.uniform2f(comp.u.uRes, W, H);
    gl.uniform1i(comp.u.uPaint, 0);
  }
  resize();
  addEventListener('resize', resize);

  // ── pointer: soft dabs along the path ──
  const mouse = { x: 0.5, y: 0.55 }, smooth = { x: 0.5, y: 0.55 }, cursor = { x: 0.5, y: -1 }, cursorTarget = { x: 0.5, y: -1 };
  let last = null;
  const radius = () => (innerWidth < 700 ? 54 : 78) / MS;
  function dab(x, y, strength) {
    const r = radius() * (0.8 + Math.random() * 0.4);
    const mx = x / MS + (Math.random() - 0.5) * r * 0.3, my = y / MS + (Math.random() - 0.5) * r * 0.3;
    const g = mctx.createRadialGradient(mx, my, 0, mx, my, r);
    g.addColorStop(0, `rgba(255,255,255,${strength})`);
    g.addColorStop(0.55, `rgba(255,255,255,${strength * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = g;
    mctx.beginPath();
    mctx.arc(mx, my, r, 0, Math.PI * 2);
    mctx.fill();
  }
  let lastInput = performance.now(), trail = 0;
  function move(x, y) {
    lastInput = performance.now();
    trail = 1;
    mouse.x = x / innerWidth;
    mouse.y = 1 - y / innerHeight;
    cursorTarget.x = mouse.x;
    cursorTarget.y = mouse.y;
    mctx.globalCompositeOperation = 'lighter';
    if (last) {
      const d = Math.hypot(x - last.x, y - last.y);
      const steps = Math.min(40, Math.ceil(d / 14));
      for (let s = 1; s <= steps; s++) dab(last.x + ((x - last.x) * s) / steps, last.y + ((y - last.y) * s) / steps, 0.34);
    } else dab(x, y, 0.4);
    mctx.globalCompositeOperation = 'source-over';
    last = { x, y };
    document.documentElement.classList.add('has-moved');
  }
  addEventListener('pointermove', (e) => move(e.clientX, e.clientY), { passive: true });
  addEventListener('pointerdown', (e) => { last = null; move(e.clientX, e.clientY); }, { passive: true });
  document.addEventListener('pointerleave', () => { last = null; cursorTarget.y = -1; });
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') last = null; });

  // ── travel between worlds: one state (u) on the curve shared with every subpage ──
  //  hover   → u eases to a small eddy around the link
  //  click   → u runs 0 → 1 (accelerating), the frame at u = 1 is captured, then we navigate
  //  return  → arriving back from a subpage, u runs 1 → 0 (decelerating): the same move, reversed
  const HOVER_U = 0.18;
  const SNAP_U = 0.96; // grab the hand-off frame just before u = 1; it encodes in the background (~30ms)
  const travel = { u: 0, target: 0, mode: 'idle', x: 0.5, y: 0.5, tint: [0.43, 0.6, 0.29], url: null, t0: 0, from: 0 };
  const centreOf = (a) => {
    const r = (a.querySelector('.crayon-text') || a).getBoundingClientRect();
    return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
  };
  function aimAt(c) { travel.x = c.x; travel.y = 1 - c.y; }
  document.querySelectorAll('a[data-world]').forEach((a) => {
    const dest = new URL(a.href, location.href).pathname;
    const warm = () => prefetch(dest);
    a.addEventListener('pointerenter', () => {
      lastInput = performance.now();
      warm();
      if (travel.mode === 'idle' || travel.mode === 'hover') { aimAt(centreOf(a)); travel.mode = 'hover'; travel.target = HOVER_U; travel.tint = hexToRgb01(worldFor(dest).tint); }
    });
    a.addEventListener('focus', warm);
    a.addEventListener('pointerleave', () => { if (travel.mode === 'hover') travel.target = 0; });
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // let new-tab clicks through
      e.preventDefault();
      if (travel.mode === 'leave') return;
      const c = centreOf(a); // the swirl always starts from the link
      aimAt(c);
      setPortalHandoff(c.x, c.y);
      if (reduced) { location.href = a.href; return; }
      travel.tint = hexToRgb01(worldFor(dest).tint);
      travel.mode = 'leave';
      travel.url = a.href;
      travel.snapAsked = travel.snapReady = false;
      travel.from = travel.u;
      travel.t0 = performance.now();
      document.documentElement.classList.add('is-portaling');
    });
  });
  // arriving back from another world: pick up at u = 1 (matching the frame on screen) and unwind
  // arriving back from another world: pick up at u = 1 (matching the frame on screen) and unwind
  const back = takePortalHandoff();
  if (back && !reduced) {
    aimAt(back);
    if (back.tint) travel.tint = hexToRgb01(back.tint);
    travel.u = 1;
    travel.mode = 'return';
    travel.t0 = performance.now();
    canvas.style.transition = 'none';
  } else clearArrivalCover();
  // returning via the browser back button restores this page from cache: reset
  addEventListener('pageshow', (e) => {
    if (e.persisted) {
      travel.mode = 'idle'; travel.u = travel.target = 0;
      document.documentElement.classList.remove('is-portaling');
    }
  });
  function stepTravel(now, dt) {
    if (travel.mode === 'leave') {
      // linear in time on the shared curve: the curve itself supplies the acceleration
      travel.u = Math.min(1, travel.from + (now - travel.t0) / SWIRL.half);
      // grab the frame early and encode it in the background while the swirl keeps turning
      if (travel.u >= SNAP_U && !travel.snapAsked) { travel.snapAsked = true; travel.wantSnap = true; }
      if (travel.u >= 1) { travel.mode = 'gone'; travel.goWhenReady = travel.url; } // hand off exactly once
    } else if (travel.mode === 'return') {
      travel.u = Math.max(0, 1 - (now - travel.t0) / SWIRL.half);
      if (travel.u <= 0) travel.mode = 'idle';
    } else {
      travel.u += (travel.target - travel.u) * (1 - Math.pow(0.003, dt));
      if (travel.mode === 'hover' && travel.target === 0 && travel.u < 0.001) { travel.u = 0; travel.mode = 'idle'; }
    }
  }

  // ── loop ──
  let prev = performance.now(), raf, frames = 0, ema = 16, lastChange = performance.now();
  function frame(now) {
    const raw = now - prev;
    const dt = Math.min(raw / 1000, 0.05);
    prev = now;
    raf = requestAnimationFrame(frame);
    frames++;

    // watch real frame times; drop a quality level if we're consistently slow
    if (raw < 250) ema += (raw - ema) * 0.05;
    if (frames > 30 && ema > 24 && level < LEVELS.length - 1 && now - lastChange > 600) {
      level++;
      resize();
      lastChange = now;
      ema = 16;
    }

    // at rest (no input, trail gone, no portal) the meadow only sways: half rate is plenty
    const idle = now - lastInput > 2500 && trail < 0.01 && travel.u < 0.001 && travel.mode === 'idle';
    if (idle && frames % 2) return;
    const k = 1 - Math.pow(0.04, dt);
    smooth.x += (mouse.x - smooth.x) * k;
    smooth.y += (mouse.y - smooth.y) * k;
    const kc = 1 - Math.pow(0.0005, dt);
    cursor.x += (cursorTarget.x - cursor.x) * kc;
    cursor.y += (cursorTarget.y - cursor.y) * kc;
    const t = reduced ? 0 : now / 1000;

    // the trail fades gently (about a second and a half)
    const uploadTrail = trail > 0.01;
    if (uploadTrail) {
      const fade = 1 - Math.exp(-dt * 1.15);
      mctx.fillStyle = `rgba(0,0,0,${fade})`;
      mctx.fillRect(0, 0, mask.width, mask.height);
      trail *= 1 - fade;
      if (trail <= 0.01) { mctx.fillStyle = '#000'; mctx.fillRect(0, 0, mask.width, mask.height); }
    }

    // 1. paint
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, maskTex);
    if (uploadTrail || frames < 3) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, PW, PH);
    gl.useProgram(paint.p);
    gl.uniform1f(paint.u.uTime, t);
    gl.uniform2f(paint.u.uMouse, smooth.x, smooth.y);
    gl.uniform2f(paint.u.uCursor, cursor.x, cursor.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(comp.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, paintTex);
    gl.uniform1f(comp.u.uTime, t);
    stepTravel(now, dt);
    const c = curve(travel.u);
    gl.uniform2f(comp.u.uPortalC, travel.x, travel.y);
    gl.uniform1f(comp.u.uSpin, travel.u > 0.0005 ? c.spin : 0);
    gl.uniform1f(comp.u.uZoom, travel.u > 0.0005 ? c.zoom : 0);
    gl.uniform1f(comp.u.uReach, c.reach);
    gl.uniform1f(comp.u.uSmear, c.smear);
    gl.uniform3f(comp.u.uTint, travel.tint[0], travel.tint[1], travel.tint[2]);
    gl.uniform1f(comp.u.uTintAmt, c.tint);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (frames === 2) clearArrivalCover(); // first real frame is up: drop the first-paint cover
    if (travel.wantSnap) {
      // read the frame in the same task as the draw (so it's intact), then encode it asynchronously:
      // a synchronous JPEG encode here froze the swirl for ~270ms in Firefox
      travel.wantSnap = false;
      const snapU = travel.u, sx = travel.x, sy = 1 - travel.y;
      try {
        const snap = document.createElement('canvas');
        const sw = Math.min(900, innerWidth);
        snap.width = sw;
        snap.height = Math.round(sw * innerHeight / innerWidth);
        snap.getContext('2d').drawImage(canvas, 0, 0, snap.width, snap.height);
        snap.toBlob((blob) => {
          const fr = new FileReader();
          fr.onload = () => { saveSnapshot(fr.result, sx, sy, snapU); travel.snapReady = true; };
          fr.onerror = () => { travel.snapReady = true; };
          blob ? fr.readAsDataURL(blob) : (travel.snapReady = true);
        }, 'image/jpeg', 0.72);
      } catch { travel.snapReady = true; }
    }
    if (travel.goWhenReady && travel.snapReady) {
      const url = travel.goWhenReady;
      travel.goWhenReady = null;
      location.href = url;
    }
  }
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else { prev = performance.now(); raf = requestAnimationFrame(frame); }
  });
  canvas.classList.add('is-ready');
}

try {
  if (!gl) throw new Error('WebGL unavailable');
  start();
} catch (err) {
  console.warn(err);
  document.body.style.background = 'linear-gradient(#cfe0f2 0%, #eef2f3 50%, #8fae55 52%, #4f7a2a 100%)';
}

requestAnimationFrame(() => document.documentElement.classList.add('is-loaded'));
