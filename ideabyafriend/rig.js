// ─────────────────────────────────────────────────────────────
//  Rigs: plain state objects (tweened by GSAP) → SVG transforms,
//  written once per frame. The walk and the roach's gait are
//  procedural: legs advance with distance actually travelled,
//  so pauses, speed-ups and turns stay in sync for free.
// ─────────────────────────────────────────────────────────────
import { RIG, LEGS } from './art.js';

const D = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const f = (n) => Math.round(n * 100) / 100;

// direction of a limb rotated by a (deg, SVG clockwise, 0 = straight down)
const dir = (a) => [-Math.sin(a * D), Math.cos(a * D)];

// two-bone IK in the same convention → [upper, relative lower] in degrees
function ik(sx, sy, tx, ty, l1, l2, bend) {
  const dx = tx - sx, dy = ty - sy;
  const d = Math.min(Math.max(Math.hypot(dx, dy), 1), l1 + l2 - 0.01);
  const td = Math.atan2(-dx, dy);
  const al = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const be = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
  return [(td + bend * al) / D, (-bend * (Math.PI - be)) / D];
}

export function createWoman(svg) {
  const $ = (id) => svg.querySelector('#' + id);
  const el = {
    w: $('w'), body: $('wBody'), head: $('wHead'), hairB: $('wHairBack'), hairF: $('wHairFront'), face: $('wFace'),
    farU: $('wFarU'), farF: $('wFarF'), nearU: $('wNearU'), nearF: $('wNearF'),
    farT: $('wFarLT'), farS: $('wFarLS'), nearT: $('wNearLT'), nearS: $('wNearLS'),
    eyeF: $('wEyeF'), eyeN: $('wEyeN'), wideF: $('wWideF'), wideN: $('wWideN'), sqF: $('wSqF'), sqN: $('wSqN'),
    brows: $('wBrows'), smile: $('wSmile'), oh: $('wOh'), scream: $('wScream'),
    bag: $('wBag'), slipper: $('wSlipper'), notes: $('wNotes'), n: [$('wN1'), $('wN2'), $('wN3')], shadow: $('wShadow'),
  };

  const W = {
    x: 310, y: 640, sc: 0.9, walk: 0, phase: 0, _lx: null,
    lean: 0, squash: 0, tremble: 0, bodyY: 0,
    far: { a1: 5, a2: -10, ik: 0, tx: -20, ty: -250, bend: 1 },
    near: { a1: -5, a2: -12, ik: 0, tx: 30, ty: -250, bend: -1 },
    wide: 0, brow: 0, smile: 1, oh: 0, scream: 0, squint: 0,
    headTilt: 0, headTurn: 1, hair: 0, blink: 1, bagDrop: 0, slipper: 0, notes: 0,
  };

  let nextBlink = 1.5, blinkT = -1;

  function armAngles(a, [sx, sy], swing) {
    let a1 = a.a1 + swing, a2 = a.a2;
    if (a.ik > 0) {
      const [i1, i2] = ik(sx, sy, a.tx, a.ty, RIG.upper, RIG.fore, a.bend);
      a1 = lerp(a1, i1, a.ik); a2 = lerp(a2, i2, a.ik);
    }
    return [a1, a2];
  }
  function hand([sx, sy], a1, a2) {
    const [ex, ey] = dir(a1), [hx, hy] = dir(a1 + a2);
    return [sx + ex * RIG.upper + hx * (RIG.fore + 3), sy + ey * RIG.upper + hy * (RIG.fore + 3)];
  }

  function render(t, dt) {
    // walk phase follows the distance actually covered
    if (W._lx !== null) W.phase += (W.x - W._lx) / (35.7 * W.sc);
    W._lx = W.x;
    const A = W.walk, s = Math.sin(W.phase), c = Math.cos(W.phase);
    const hipF = A * 22 * s, hipN = -A * 22 * s;
    const kneeF = A * 42 * Math.pow(Math.max(0, c), 1.4), kneeN = A * 42 * Math.pow(Math.max(0, -c), 1.4);
    const drop = 142 * (1 - Math.cos(22 * A * Math.abs(s) * D)) - A * 2.5 * (1 - Math.abs(s));

    // blink
    nextBlink -= dt;
    if (nextBlink < 0) { blinkT = 0; nextBlink = 2.2 + Math.random() * 3.2; }
    let blink = 1;
    if (blinkT >= 0) { blinkT += dt; blink = blinkT < 0.07 ? 1 - blinkT / 0.07 : blinkT < 0.16 ? (blinkT - 0.07) / 0.09 : 1; if (blinkT > 0.16) blinkT = -1; blink = Math.max(0.08, blink); }

    const tr = W.tremble;
    const jx = tr ? (Math.random() - 0.5) * 3 * tr : 0, jy = tr ? (Math.random() - 0.5) * 2 * tr : 0;

    el.w.setAttribute('transform', `translate(${f(W.x)} ${f(W.y)}) scale(${f(W.sc)})`);
    el.body.setAttribute('transform', `translate(${f(jx)} ${f(drop + W.bodyY + jy)}) rotate(${f(W.lean)}) scale(1 ${f(1 + W.squash)})`);
    el.shadow.setAttribute('rx', f(46 + A * 10 * Math.abs(s)));

    const [hfx, hfy] = RIG.farHip, [hnx, hny] = RIG.nearHip, ky = RIG.farHip[1] + RIG.thigh;
    el.farT.setAttribute('transform', `rotate(${f(-hipF)} ${hfx} ${hfy})`);
    el.farS.setAttribute('transform', `rotate(${f(kneeF)} ${hfx} ${ky})`);
    el.nearT.setAttribute('transform', `rotate(${f(-hipN)} ${hnx} ${hny})`);
    el.nearS.setAttribute('transform', `rotate(${f(kneeN)} ${hnx} ${ky})`);

    const [f1, f2] = armAngles(W.far, RIG.farShoulder, A * 17 * s);
    const [n1, n2] = armAngles(W.near, RIG.nearShoulder, -A * 17 * s);
    const [fsx, fsy] = RIG.farShoulder, [nsx, nsy] = RIG.nearShoulder;
    el.farU.setAttribute('transform', `rotate(${f(f1)} ${fsx} ${fsy})`);
    el.farF.setAttribute('transform', `rotate(${f(f2 - A * 8)} ${fsx} ${fsy + RIG.upper})`);
    el.nearU.setAttribute('transform', `rotate(${f(n1)} ${nsx} ${nsy})`);
    el.nearF.setAttribute('transform', `rotate(${f(n2 - A * 8)} ${nsx} ${nsy + RIG.upper})`);

    // props
    const [bx, by] = hand(RIG.farShoulder, f1, f2 - A * 8);
    const bd = W.bagDrop, restX = -44, restY = -26 - drop - W.bodyY;
    el.bag.setAttribute('transform', `translate(${f(lerp(bx, restX, bd))} ${f(lerp(by - 4, restY, bd))}) rotate(${f(lerp(Math.sin(t * 3) * 3 * A, -8, bd))})`);
    const [sx2, sy2] = hand(RIG.nearShoulder, n1, n2);
    el.slipper.setAttribute('opacity', W.slipper > 0.01 ? 1 : 0);
    el.slipper.setAttribute('transform', `translate(${f(sx2)} ${f(sy2 + 6)}) rotate(${f(18 + Math.sin(t * 40) * 5 * W.tremble)}) scale(${f(W.slipper)})`);

    // head
    const [hx, hy] = RIG.head, [nx, ny] = RIG.neck;
    el.head.setAttribute('transform', `rotate(${f(W.headTilt)} ${nx} ${ny}) translate(${hx} 0) scale(${f(W.headTurn)} 1) translate(${-hx} 0)`);
    const hairT = `translate(${hx} -240) scale(${f(1 - W.hair * 0.05)} ${f(1 + W.hair * 0.22)}) translate(${-hx} 240)`;
    el.hairB.setAttribute('transform', hairT);
    el.hairF.setAttribute('transform', hairT);
    el.face.setAttribute('ry', f(31 + W.scream * 4));
    el.face.setAttribute('cy', f(hy + W.scream * 4));

    const n = Math.max(0, 1 - W.wide - W.squint);
    const eyeT = (x, sx, sy) => `translate(${x} ${hy - 1}) scale(${f(sx)} ${f(sy)}) translate(${-x} ${-(hy - 1)})`;
    el.eyeF.setAttribute('transform', eyeT(0, n, n * blink));
    el.eyeN.setAttribute('transform', eyeT(18, n, n * blink));
    const wd = W.wide * (1 - W.squint);
    el.wideF.setAttribute('transform', eyeT(-1, wd, wd * (blink < 1 ? 0.6 + 0.4 * blink : 1)));
    el.wideN.setAttribute('transform', eyeT(18, wd, wd * (blink < 1 ? 0.6 + 0.4 * blink : 1)));
    el.sqF.setAttribute('opacity', f(W.squint));
    el.sqN.setAttribute('opacity', f(W.squint));
    el.brows.setAttribute('transform', `translate(0 ${f(-W.brow * 9 + W.squint * 3)})`);
    const [mx, my] = RIG.mouth;
    const mT = (k) => `translate(${mx} ${my}) scale(${f(k)}) translate(${-mx} ${-my})`;
    el.smile.setAttribute('transform', mT(W.smile));
    el.oh.setAttribute('transform', mT(W.oh));
    el.scream.setAttribute('transform', mT(W.scream));

    // whistle notes
    if (W.notes > 0.001) {
      el.notes.setAttribute('opacity', f(Math.min(1, W.notes * 3)));
      el.n.forEach((e, i) => {
        const k = (t * 0.7 + i / 3) % 1;
        e.setAttribute('transform', `translate(${f(Math.sin(k * 6 + i) * 6)} ${f(-k * 40)})`);
        e.setAttribute('opacity', f(Math.sin(k * Math.PI)));
      });
    } else el.notes.setAttribute('opacity', 0);
  }

  // world position of a local point (for camera / bursts)
  function world([lx, ly]) { return [W.x + lx * W.sc, W.y + (ly + W.bodyY) * W.sc]; }

  return { W, render, world, reset: () => { W._lx = null; } };
}

export function createRoach(svg) {
  const $ = (id) => svg.querySelector('#' + id);
  const el = {
    g: $('roach'), legs: LEGS.map((_, i) => $('rl' + i)), antL: $('rAntL'), antR: $('rAntR'),
    eyeL: $('rEyeL'), eyeR: $('rEyeR'), pL: $('rEyeLp'), pR: $('rEyeRp'), hat: $('rHat'), tag: $('gerald'),
  };
  const R = { x: 1150, y: 632, k: 1.15, op: 0, heading: 180, spin: 0, wide: 0, stiff: 0, phase: 0, move: 0, hat: 0, tag: 0, look: 0, _lx: null, _ly: null };
  const SQ = 0.6;
  let jolt = 0, joltV = 0, nextJolt = 0.6;

  function render(t, dt) {
    if (R._lx !== null && dt > 0) {
      const dx = R.x - R._lx, dy = (R.y - R._ly) / SQ, dist = Math.hypot(dx, dy);
      R.phase += dist * 0.3;
      const dl = Math.abs(R.look - (R._ll ?? R.look));
      R.phase += dl * 0.12;
      const moving = dist / dt > 25 || dl / dt > 30 ? 1 : 0;
      R.move += (moving - R.move) * Math.min(1, dt * (moving ? 20 : 8));
      if (dist > 0.15) {
        const target = Math.atan2(dy, dx) / D;
        let diff = ((target - R.heading + 540) % 360) - 180;
        R.heading += diff * Math.min(1, dt * 16);
      }
    }
    R._lx = R.x; R._ly = R.y; R._ll = R.look;

    el.g.setAttribute('opacity', f(R.op));
    el.g.setAttribute('transform', `translate(${f(R.x)} ${f(R.y)}) scale(${f(R.k)} ${f(R.k * SQ)}) rotate(${f(R.heading + R.spin + R.look)})`);

    const amp = 24 * R.move * (1 - R.stiff), s = Math.sin(R.phase);
    LEGS.forEach(([x, y, , grp], i) => {
      const side = y < 0 ? 1 : -1, sw = (grp ? -s : s) * amp;
      const splay = R.stiff * (i % 3 === 1 ? 0 : i % 3 === 0 ? -14 : 14) * side;
      el.legs[i].setAttribute('transform', `rotate(${f(sw * side + splay)} ${x} ${y})`);
    });

    // antennae: idle sway + random curious jolts; stiff = straight up & trembling
    nextJolt -= dt;
    if (nextJolt < 0) { joltV = (Math.random() - 0.5) * 60; nextJolt = 0.35 + Math.random() * 1.1; }
    jolt += (joltV - jolt) * Math.min(1, dt * 18); joltV *= Math.pow(0.02, dt);
    const sway = Math.sin(t * 5.3) * 6 + Math.sin(t * 11.7 + 1) * 3 + jolt * 0.4;
    const tremble = R.stiff * Math.sin(t * 70) * 2.5;
    const aL = lerp(sway + Math.sin(t * 8.1) * 4, -18 + tremble, R.stiff);
    const aR = lerp(sway - Math.sin(t * 7.3 + 2) * 4, 18 - tremble, R.stiff);
    el.antL.setAttribute('transform', `rotate(${f(aL)} 25 -3)`);
    el.antR.setAttribute('transform', `rotate(${f(aR)} 25 3)`);

    const e = 1 + R.wide * 0.8;
    el.eyeL.setAttribute('transform', `translate(23 -4.6) scale(${f(e)})`);
    el.eyeR.setAttribute('transform', `translate(23 4.6) scale(${f(e)})`);
    const px = f(1.2 - R.wide * 0.6);
    el.pL.setAttribute('cx', px); el.pR.setAttribute('cx', px);
    el.hat.setAttribute('opacity', f(R.hat));
    el.tag.setAttribute('opacity', f(Math.min(1, R.tag) * R.op));
    el.tag.setAttribute('transform', `translate(${f(R.x)} ${f(R.y - 14 * R.k)}) scale(${f(R.tag * R.k)})`);
  }

  return { R, render, reset: () => { R._lx = null; R._ly = null; } };
}
