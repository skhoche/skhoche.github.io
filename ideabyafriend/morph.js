// ─────────────────────────────────────────────────────────────
//  The showpiece: Munch's sky floods in as flowing ribbons, then
//  the painting surfaces through them, its brushwork displaced
//  like water, and settles exactly where the gallery frame is.
//  Output is premultiplied alpha over the page.
// ─────────────────────────────────────────────────────────────

const VERT = `attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform vec4 uRect;     // where the painting will hang (CSS px, y down)
uniform vec2 uOrigin;   // her open mouth (CSS px, y down): the scream starts here
uniform float uTime, uRing, uSwirl, uReveal, uDisp, uAlpha;
uniform sampler2D uTex;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 2; i++){ v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }

// Munch's palette, sampled from the painting: fjord blue, ochre, blood orange, vermilion
vec3 munch(float t){
  t = fract(t) * 5.;
  vec3 c0 = vec3(.13, .21, .38), c1 = vec3(.27, .47, .58), c2 = vec3(.96, .66, .24), c3 = vec3(.86, .31, .14), c4 = vec3(.97, .80, .36);
  if (t < 1.) return mix(c0, c1, smoothstep(0., 1., t));
  if (t < 2.) return mix(c1, c4, smoothstep(1., 2., t));
  if (t < 3.) return mix(c4, c2, smoothstep(2., 3., t));
  if (t < 4.) return mix(c2, c3, smoothstep(3., 4., t));
  return mix(c3, c0, smoothstep(4., 5., t));
}

void main(){
  vec2 px = vec2(vUv.x * uRes.x, (1. - vUv.y) * uRes.y);
  vec2 uv = px / uRes.y;
  float t = uTime;
  float w1 = fbm(uv * 1.5 + vec2(t * .12, -t * .08));

  // 1. the scream: sound-wave rings in Munch's colours, rippling out from her mouth
  vec2 rel = (px - uOrigin) / uRes.y;
  float d = length(rel);
  float ringBands = d * 5.2 - t * 1.1 + w1 * .5;
  vec3 ringC = munch(ringBands * .5);
  ringC *= .82 + .18 * sin(ringBands * 40. + w1 * 6.);       // brush-like ridges along each ring

  // 2. ...which bend into his sky: warped horizontal bands
  vec2 q = uv;
  q.y += .11 * sin(q.x * 3.6 + t * 1.1 + w1 * 4.);
  q.x += .05 * sin(q.y * 5.5 - t * .8);
  float bands = q.y * 4.2 + w1 * 1.9 + .2 * sin(q.x * 8. + t * 1.4);
  vec3 skyC = munch(bands * .42 - t * .04);
  skyC *= .82 + .18 * sin(bands * 46. + noise(q * 20.) * 4.);

  // the bands are continuous through the change: rings morph into the sky
  vec3 col = mix(ringC, skyC, smoothstep(0., 1., uSwirl));

  // the wave front: a wobbly circle that grows from the mouth until it fills the screen
  vec2 dir = rel / max(d, 1e-4);
  float front = uRing * 2.4 + (noise(dir * 3. + t * .7) - .5) * .16;
  float cov = smoothstep(front + .02, front - .1, d);

  // 3. the painting surfaces through the swirl, its brushwork still moving, then settles
  float w2 = fbm(px / uRes.y * 2.4 - t * .2);
  vec2 disp = uDisp * (vec2(sin(px.y * .018 + t * 2.1 + w2 * 7.), cos(px.x * .014 - t * 1.6 + w2 * 6.)) * 24.
            + vec2(w2 - .5, fbm(px / uRes.y * 3. + 9.) - .5) * 140.);
  vec2 tuv = (px + disp - uRect.xy) / uRect.zw;
  float inside = step(0., tuv.x) * step(0., tuv.y) * step(tuv.x, 1.) * step(tuv.y, 1.);
  vec3 paint = texture2D(uTex, clamp(tuv, 0., 1.)).rgb;
  // it surfaces from the centre of the frame outward, with a ragged painterly edge
  vec2 rc = (px - (uRect.xy + uRect.zw * .5)) / uRes.y;
  float rr = length(rc) - fbm(uv * 2.2 + t * .1) * .22;
  float rev = smoothstep(uReveal * 1.25 + .02, uReveal * 1.25 - .12, rr);

  vec4 skyLayer = vec4(col, 1.) * cov;
  vec4 paintLayer = vec4(mix(paint, col, .3 * uDisp), 1.) * inside;
  gl_FragColor = mix(skyLayer, paintLayer, rev) * uAlpha;
}`;

export function createMorph(canvas, src) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const sh = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  } catch { return null; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ['uRes', 'uRect', 'uOrigin', 'uTime', 'uRing', 'uSwirl', 'uReveal', 'uDisp', 'uAlpha', 'uTex'].forEach((k) => (U[k] = gl.getUniformLocation(prog, k)));

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 40, 60, 255]));
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((p) => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const ready = new Promise((res) => {
    const img = new Image();
    img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); res(true); };
    img.onerror = () => res(false);
    img.src = src;
  });

  function size() {
    const dpr = 0.5; // a soft painterly flood: reduced density is indistinguishable and far cheaper (the final painting is a real <img>)
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }

  function draw(s, rect) {
    size();
    gl.uniform2f(U.uRes, innerWidth, innerHeight);
    gl.uniform4f(U.uRect, rect.x, rect.y, rect.w, rect.h);
    gl.uniform1f(U.uTime, s.time);
    gl.uniform1f(U.uSwirl, s.swirl);
    gl.uniform1f(U.uRing, s.ring ?? 1);
    gl.uniform2f(U.uOrigin, s.ox ?? innerWidth / 2, s.oy ?? innerHeight / 2);
    gl.uniform1f(U.uReveal, s.reveal);
    gl.uniform1f(U.uDisp, s.disp);
    gl.uniform1f(U.uAlpha, s.alpha);
    gl.uniform1i(U.uTex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return { ready, draw };
}
