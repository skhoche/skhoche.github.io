// ─────────────────────────────────────────────────────────────
//  The drawings: one room, one lady, one roach.
//  Flat mid-century shapes, all styling as SVG attributes so the
//  scene renders the same anywhere. World units: 1600 × 900,
//  floor line at y = 640.
// ─────────────────────────────────────────────────────────────

export const C = {
  ink: '#1e1a17', cream: '#f3e5c4', mustard: '#e3a72f', mustardD: '#c98c22',
  teal: '#1f7a72', tealD: '#155650', coral: '#e5654c', coralD: '#c9513b', coralL: '#ee7c63',
  skin: '#f1c4a0', skinD: '#d9a37f', floor: '#c08530', floorD: '#a96f25',
  wall: '#f1e2bf', wallP: '#e6d0a3', ceil: '#e2cc9c', sky: '#173845', skyD: '#0f2830', hall: '#ffe2a3',
  roach: '#4b2a19', roachL: '#6e3f23', roachD: '#33190d',
};

const r = (n) => Math.round(n * 10) / 10;

// ── room ─────────────────────────────────────────────────────

function floorPlanks() {
  const ys = [640, 664, 694, 732, 780, 840, 914, 1004, 1120, 1260, 1540];
  let s = '';
  for (let i = 1; i < ys.length; i++) s += `<line x1="-500" y1="${ys[i]}" x2="2100" y2="${ys[i]}" stroke="${C.floorD}" stroke-width="${1.5 + i * 0.5}"/>`;
  for (let i = 0; i < ys.length - 1; i++) {
    const step = 150 + i * 70, off = (i * 97) % step;
    for (let x = -500 + off; x < 2100; x += step) s += `<line x1="${x}" y1="${ys[i] + 2}" x2="${x}" y2="${ys[i + 1] - 2}" stroke="${C.floorD}" stroke-width="${1.5 + i * 0.5}"/>`;
  }
  return s;
}

function sparkle(cx, cy, s, fill) {
  return `<path d="M${cx} ${cy - s} L${r(cx + s * 0.22)} ${r(cy - s * 0.22)} L${cx + s} ${cy} L${r(cx + s * 0.22)} ${r(cy + s * 0.22)} L${cx} ${cy + s} L${r(cx - s * 0.22)} ${r(cy + s * 0.22)} L${cx - s} ${cy} L${r(cx - s * 0.22)} ${r(cy - s * 0.22)}Z" fill="${fill}"/>`;
}

function skyline() {
  // little night city in the window (clipped to the glass)
  const b = [[592, 392, 26], [618, 372, 30], [648, 402, 22], [670, 360, 34], [704, 386, 24], [728, 352, 28], [756, 396, 30], [786, 376, 22], [808, 404, 22]];
  let s = '';
  b.forEach(([x, y, w], i) => {
    s += `<rect x="${x}" y="${y}" width="${w}" height="${448 - y}" fill="${C.skyD}"/>`;
    for (let yy = y + 8; yy < 440; yy += 12) for (let xx = x + 5; xx < x + w - 4; xx += 8) {
      if ((xx * 7 + yy * 13 + i * 5) % 5 === 0) s += `<rect class="citylight" x="${xx}" y="${yy}" width="3" height="4" fill="${C.mustard}"/>`;
    }
  });
  return s;
}

function rugDots() {
  let s = '';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const x = 800 + Math.cos(a) * 342, y = 770 + Math.sin(a) * 42;
    s += `<path d="M${r(x)} ${r(y - 6)} L${r(x + 9)} ${r(y)} L${r(x)} ${r(y + 6)} L${r(x - 9)} ${r(y)}Z" fill="${C.coral}"/>`;
  }
  return s;
}

function clock() {
  let s = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, c = Math.cos(a), si = Math.sin(a);
    const L = i % 3 === 0 ? 66 : 54;
    s += `<line x1="${r(1170 + c * 28)}" y1="${r(318 + si * 28)}" x2="${r(1170 + c * L)}" y2="${r(318 + si * L)}" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/>`;
    s += `<circle cx="${r(1170 + c * (L + 5))}" cy="${r(318 + si * (L + 5))}" r="${i % 3 === 0 ? 6 : 4}" fill="${i % 3 === 0 ? C.coral : C.mustard}"/>`;
  }
  return `<g data-c="clock">${s}
    <circle cx="1170" cy="318" r="26" fill="${C.cream}" stroke="${C.ink}" stroke-width="4"/>
    <line id="clockH" x1="1170" y1="318" x2="1170" y2="302" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/>
    <line id="clockM" x1="1170" y1="318" x2="1170" y2="296" stroke="${C.coral}" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="1170" cy="318" r="3" fill="${C.ink}"/></g>`;
}

function plant() {
  const leaf = (x1, y1, cx, tip, w, fill) => `<path d="M${x1 - w} ${y1} Q${cx - w * 2} ${(y1 + tip[1]) / 2} ${tip[0]} ${tip[1]} Q${cx + w * 2} ${(y1 + tip[1]) / 2} ${x1 + w} ${y1}Z" fill="${fill}"/>`;
  return `<g data-c="plant">
    <line x1="886" y1="604" x2="878" y2="640" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <line x1="924" y1="604" x2="932" y2="640" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <line x1="905" y1="606" x2="905" y2="638" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    ${leaf(890, 566, 880, [856, 430], 9, C.tealD)}
    ${leaf(920, 566, 930, [962, 444], 9, C.tealD)}
    ${leaf(898, 566, 896, [884, 380], 10, C.teal)}
    ${leaf(912, 566, 916, [934, 400], 10, C.teal)}
    ${leaf(905, 566, 905, [906, 350], 9, C.tealD)}
    <path d="M876 560 L934 560 L926 608 L884 608Z" fill="${C.cream}"/>
    <rect x="878" y="572" width="54" height="9" fill="${C.coral}"/>
    <path d="M876 560 L934 560 L926 608 L884 608Z" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/></g>`;
}

function sofa() {
  return `<g data-c="sofa">
    <path d="M1000 640 L1012 596 L1024 596 L1006 640Z" fill="${C.ink}"/>
    <path d="M1340 640 L1316 596 L1328 596 L1346 640Z" fill="${C.ink}"/>
    <rect x="1000" y="596" width="340" height="40" fill="#2b1f17" opacity=".82"/>
    <rect id="sofaBack" x="1000" y="462" width="340" height="92" rx="20" fill="${C.coral}"/>
    <circle cx="1056" cy="500" r="4" fill="${C.coralD}"/><circle cx="1170" cy="500" r="4" fill="${C.coralD}"/><circle cx="1284" cy="500" r="4" fill="${C.coralD}"/>
    <g transform="rotate(-12 1048 512)"><rect x="1018" y="486" width="62" height="52" rx="12" fill="${C.mustard}"/><line x1="1049" y1="490" x2="1049" y2="534" stroke="${C.mustardD}" stroke-width="3"/></g>
    <g transform="rotate(10 1296 514)"><rect x="1268" y="490" width="56" height="48" rx="12" fill="${C.teal}"/><circle cx="1296" cy="514" r="7" fill="${C.cream}"/></g>
    <rect x="990" y="536" width="360" height="62" rx="12" fill="${C.coralD}"/>
    <rect x="996" y="530" width="348" height="28" rx="11" fill="${C.coralL}"/>
    <line x1="1112" y1="532" x2="1112" y2="556" stroke="${C.coralD}" stroke-width="3"/>
    <line x1="1228" y1="532" x2="1228" y2="556" stroke="${C.coralD}" stroke-width="3"/>
    <rect x="966" y="500" width="44" height="98" rx="16" fill="${C.coral}"/>
    <rect x="1330" y="500" width="44" height="98" rx="16" fill="${C.coral}"/>
    <rect x="966" y="500" width="44" height="14" rx="7" fill="${C.coralL}"/>
    <rect x="1330" y="500" width="44" height="14" rx="7" fill="${C.coralL}"/>
    <path d="M980 598 L990 640 L998 640 L994 598Z" fill="${C.ink}"/>
    <path d="M1360 598 L1350 640 L1342 640 L1346 598Z" fill="${C.ink}"/></g>`;
}

function lamp() {
  return `<g data-c="lamp">
    <line x1="1452" y1="560" x2="1424" y2="640" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <line x1="1452" y1="560" x2="1482" y2="640" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <line x1="1452" y1="560" x2="1456" y2="640" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <line x1="1452" y1="566" x2="1452" y2="392" stroke="${C.ink}" stroke-width="5"/>
    <path id="lampShade" d="M1410 318 L1494 318 L1520 396 L1384 396Z" fill="${C.mustard}"/>
    <path d="M1384 396 L1520 396" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <path d="M1410 318 L1494 318" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <line x1="1430" y1="326" x2="1418" y2="388" stroke="${C.mustardD}" stroke-width="3"/>
    <line x1="1474" y1="326" x2="1486" y2="388" stroke="${C.mustardD}" stroke-width="3"/></g>`;
}

export function roomSVG() {
  return `
  <g id="room">
    <rect data-c="wall" x="-500" y="-700" width="2600" height="1340" fill="${C.wall}"/>
    <rect x="-500" y="-700" width="2600" height="1340" fill="url(#wallpaper)"/>
    <rect data-c="ceil" x="-500" y="-700" width="2600" height="712" fill="${C.ceil}"/>
    <rect x="-500" y="8" width="2600" height="8" fill="${C.ink}"/>

    <!-- window -->
    <rect x="580" y="180" width="260" height="280" fill="${C.ink}"/>
    <g clip-path="url(#glassClip)">
      <rect x="592" y="192" width="236" height="256" fill="${C.sky}"/>
      ${sparkle(624, 222, 6, C.cream)}${sparkle(690, 250, 4, C.cream)}${sparkle(650, 300, 3, C.cream)}${sparkle(804, 316, 4, C.cream)}${sparkle(716, 214, 3, C.cream)}
      <circle cx="770" cy="248" r="24" fill="${C.cream}"/>
      <circle cx="759" cy="240" r="22" fill="${C.sky}"/>
      ${skyline()}
    </g>
    <rect x="706" y="192" width="8" height="256" fill="${C.ink}"/>
    <rect x="592" y="316" width="236" height="8" fill="${C.ink}"/>
    <rect x="566" y="452" width="288" height="14" rx="3" fill="${C.ink}"/>
    <path data-c="curtain" d="M528 168 L606 168 L602 474 Q590 486 578 474 Q566 486 554 474 Q542 486 530 474Z" fill="${C.teal}"/>
    <path d="M552 172 L548 470 M578 172 L578 472" stroke="${C.tealD}" stroke-width="3"/>
    <path data-c="curtain" d="M814 168 L892 168 L890 474 Q878 486 866 474 Q854 486 842 474 Q830 486 818 474Z" fill="${C.teal}"/>
    <path d="M842 172 L842 472 M868 172 L872 470" stroke="${C.tealD}" stroke-width="3"/>
    <line x1="512" y1="166" x2="908" y2="166" stroke="${C.ink}" stroke-width="6" stroke-linecap="round"/>
    <circle cx="510" cy="166" r="8" fill="${C.mustard}"/><circle cx="910" cy="166" r="8" fill="${C.mustard}"/>

    <!-- door: frame, lit hallway, panel -->
    <rect x="204" y="220" width="212" height="420" fill="${C.ink}"/>
    <rect x="218" y="234" width="184" height="406" fill="${C.hall}"/>
    <path d="M218 640 L402 640 L380 598 L240 598Z" fill="#efc463"/>
    <rect x="276" y="318" width="64" height="48" fill="none" stroke="#e1b65a" stroke-width="5"/>
    <g id="doorPanel">
      <rect x="218" y="234" width="184" height="406" fill="${C.mustard}"/>
      <rect x="240" y="258" width="140" height="150" rx="5" fill="none" stroke="${C.mustardD}" stroke-width="5"/>
      <rect x="240" y="430" width="140" height="184" rx="5" fill="none" stroke="${C.mustardD}" stroke-width="5"/>
      <g id="doorKnob"><circle cx="384" cy="452" r="9" fill="${C.ink}"/><circle cx="381" cy="449" r="2.5" fill="${C.cream}"/></g>
      <rect id="doorShade" x="218" y="234" width="184" height="406" fill="${C.ink}" opacity="0"/>
    </g>

    <!-- light switch -->
    <rect x="490" y="412" width="22" height="34" rx="4" fill="${C.cream}" stroke="${C.ink}" stroke-width="2.5"/>
    <rect id="switchToggle" x="497" y="418" width="8" height="10" rx="2" fill="${C.ink}"/>

    ${clock()}
    <rect x="-500" y="618" width="2600" height="22" fill="${C.ink}"/>
    <rect data-c="floor" x="-500" y="640" width="2600" height="900" fill="${C.floor}"/>
    ${floorPlanks()}
    <polygon id="doorSpillFloor" points="218,640 402,640 402,640 218,640" fill="${C.hall}" opacity="0"/>

    <!-- rug -->
    <ellipse data-c="rug" cx="800" cy="770" rx="420" ry="64" fill="${C.teal}"/>
    <ellipse cx="800" cy="770" rx="392" ry="54" fill="none" stroke="${C.cream}" stroke-width="4"/>
    ${rugDots()}
    <ellipse cx="800" cy="770" rx="250" ry="30" fill="none" stroke="${C.mustard}" stroke-width="3" stroke-dasharray="12 10"/>

    ${plant()}
    <ellipse cx="1172" cy="640" rx="200" ry="9" fill="${C.ink}" opacity=".35"/>
    ${sofa()}
    <ellipse cx="1452" cy="641" rx="44" ry="5" fill="${C.ink}" opacity=".3"/>
    ${lamp()}
    <g id="roachEyes" opacity="0">
      <g id="reL"><ellipse cx="1150" cy="620" rx="4" ry="4.6" fill="#fff"/><circle cx="1151.5" cy="621" r="1.6" fill="${C.ink}"/></g>
      <g id="reR"><ellipse cx="1162" cy="620" rx="4" ry="4.6" fill="#fff"/><circle cx="1163.5" cy="621" r="1.6" fill="${C.ink}"/></g>
    </g>
  </g>`;
}

export function defsSVG() {
  return `<defs>
    <pattern id="wallpaper" width="96" height="96" patternUnits="userSpaceOnUse">
      ${sparkle(24, 24, 10, C.wallP)}${sparkle(72, 72, 6, C.wallP)}
      <circle cx="72" cy="24" r="2.6" fill="${C.wallP}"/><circle cx="24" cy="72" r="2.6" fill="${C.wallP}"/>
    </pattern>
    <clipPath id="glassClip"><rect x="592" y="192" width="236" height="256"/></clipPath>
    <mask id="nightMask" maskUnits="userSpaceOnUse" x="-500" y="-700" width="2600" height="2240">
      <rect x="-500" y="-700" width="2600" height="2240" fill="#fff"/>
      <rect id="mHole" x="402" y="234" width="0" height="406" fill="#000"/>
      <polygon id="mSpill" points="0,0" fill="#000" opacity="0"/>
      <rect x="592" y="192" width="236" height="256" fill="#000" opacity=".5"/>
      <circle cx="770" cy="248" r="25" fill="#000"/>
      <polygon id="mMoon" points="640,640 840,640 1000,900 700,900" fill="#000" opacity=".2"/>
    </mask>
    <filter id="womanTone" x="-60%" y="-30%" width="220%" height="160%" color-interpolation-filters="sRGB">
      <feColorMatrix id="toneMatrix" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/>
    </filter>
    <filter id="wave" x="-40%" y="-20%" width="180%" height="140%" color-interpolation-filters="sRGB">
      <feTurbulence id="waveTurb" type="fractalNoise" baseFrequency="0.012 0.06" numOctaves="2" seed="4" result="n"/>
      <feDisplacementMap id="waveDisp" in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>`;
}

// the light layer: night darkness (masked) + lamp light
export function lightSVG() {
  return `
    <rect id="night" x="-500" y="-700" width="2600" height="2240" fill="#14203a" opacity=".74" mask="url(#nightMask)"/>
    <g id="lampGlow" opacity="0">
      <path d="M1390 396 L1514 396 L1560 640 L1376 640Z" fill="#fff1b8" opacity=".16"/>
      <circle cx="1452" cy="356" r="120" fill="#fff4c9" opacity=".16"/>
      <circle cx="1452" cy="356" r="230" fill="#fff4c9" opacity=".08"/>
    </g>`;
}

function burst(id, a, b, n = 28) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, R = 700; // big enough to fill every shot it appears in; huge radii are very slow to rasterise in Firefox
    s += `<path d="M0 0 L${r(Math.cos(a0) * R)} ${r(Math.sin(a0) * R)} L${r(Math.cos(a1) * R)} ${r(Math.sin(a1) * R)}Z" fill="${i % 2 ? a : b}"/>`;
  }
  return `<g id="${id}" opacity="0">${s}</g>`;
}

export function burstsSVG() { return burst('burstW', C.mustard, C.coral) + burst('burstR', C.teal, C.tealD, 22); }

const bangPath = `<path d="M-9 -58 Q0 -64 9 -58 L5 -16 Q0 -12 -5 -16Z" fill="${C.mustard}" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"/><circle cx="0" cy="0" r="7" fill="${C.mustard}" stroke="${C.ink}" stroke-width="4"/>`;
export function bangsSVG() {
  return `<g id="bangW" opacity="0">${bangPath}</g><g id="bangR" opacity="0">${bangPath}</g>`;
}

// ── the lady (local coords: feet at 0,0, facing +x, ~330 tall) ──
export const RIG = {
  farShoulder: [-11, -206], nearShoulder: [16, -206], upper: 52, fore: 47,
  farHip: [-5, -150], nearHip: [7, -150], thigh: 72, shin: 70,
  head: [4, -262], neck: [4, -234], mouth: [17, -245],
};

function arm(id, [sx, sy], col) {
  const { upper: u, fore: f } = RIG;
  return `<g id="${id}U">
      <line x1="${sx}" y1="${sy}" x2="${sx}" y2="${sy + u}" stroke="${col}" stroke-width="8" stroke-linecap="round"/>
      <g id="${id}F">
        <line x1="${sx}" y1="${sy + u}" x2="${sx}" y2="${sy + u + f}" stroke="${col}" stroke-width="7.5" stroke-linecap="round"/>
        <ellipse cx="${sx}" cy="${sy + u + f + 3}" rx="5.5" ry="7" fill="${col}"/>
      </g>
      <circle data-c="dress" cx="${sx}" cy="${sy + 4}" r="11" fill="${C.teal}"/>
    </g>`;
}

function leg(id, [hx, hy], col) {
  const { thigh: t, shin: s } = RIG, ky = hy + t, ay = ky + s;
  return `<g id="${id}T">
      <line x1="${hx}" y1="${hy}" x2="${hx}" y2="${ky}" stroke="${col}" stroke-width="9" stroke-linecap="round"/>
      <g id="${id}S">
        <line x1="${hx}" y1="${ky}" x2="${hx}" y2="${ay}" stroke="${col}" stroke-width="8" stroke-linecap="round"/>
        <path d="M${hx - 6} ${ay - 3} Q${hx - 8} ${ay + 8} ${hx - 1} ${ay + 8} L${hx + 17} ${ay + 8} Q${hx + 20} ${ay + 3} ${hx + 12} ${ay} L${hx + 4} ${ay - 4}Z" fill="${C.ink}"/>
      </g>
    </g>`;
}

export function womanSVG() {
  const { head: [hx, hy], mouth: [mx, my] } = RIG;
  const eye = (id, x) => `<g id="${id}"><ellipse cx="${x}" cy="${hy - 1}" rx="3.1" ry="4.3" fill="${C.ink}"/><path d="M${x + 2} ${hy - 5} L${x + 6} ${hy - 8}" stroke="${C.ink}" stroke-width="1.8" stroke-linecap="round"/></g>`;
  const wide = (id, x) => `<g id="${id}"><circle cx="${x}" cy="${hy - 2}" r="8.5" fill="#fff" stroke="${C.ink}" stroke-width="1.8"/><circle cx="${x + 1.2}" cy="${hy - 1.5}" r="2.4" fill="${C.ink}"/></g>`;
  const squint = (id, x, d) => `<path id="${id}" d="M${x - 5} ${hy - 4} L${x + 5 * d} ${hy - 1} L${x - 5} ${hy + 2}" fill="none" stroke="${C.ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `
  <g id="w">
    <ellipse id="wShadow" cx="2" cy="1" rx="46" ry="7" fill="${C.ink}" opacity=".2"/>
    <g id="wBody">
      <g id="wBag">
        <path d="M-8 8 Q0 -6 8 8" fill="none" stroke="${C.ink}" stroke-width="2.6"/>
        <rect data-c="bag" x="-13" y="6" width="26" height="20" rx="5" fill="${C.coral}"/>
        <rect x="-13" y="6" width="26" height="6" rx="3" fill="${C.coralD}"/>
        <rect x="-3" y="9" width="6" height="5" rx="1" fill="${C.mustard}"/>
      </g>
      ${arm('wFar', RIG.farShoulder, C.skinD)}
      ${leg('wFarL', RIG.farHip, C.skinD)}
      ${leg('wNearL', RIG.nearHip, C.skin)}
      <path data-c="dress" d="M-17 -172 L23 -172 L64 -84 Q4 -72 -58 -84Z" fill="${C.teal}"/>
      <path d="M-4 -166 L-18 -80 M10 -166 L14 -77 M20 -168 L42 -80" stroke="${C.tealD}" stroke-width="2.5"/>
      <path data-c="dress" d="M-22 -204 Q-22 -220 -8 -222 L16 -222 Q30 -220 29 -204 L22 -168 L-16 -168Z" fill="${C.teal}"/>
      <rect x="-18" y="-176" width="42" height="9" rx="2" fill="${C.mustard}"/>
      <rect x="10" y="-177" width="8" height="11" rx="1.5" fill="none" stroke="${C.ink}" stroke-width="2"/>
      <rect data-c="skin" x="-2" y="-238" width="13" height="20" fill="${C.skin}"/>
      <path d="M-12 -222 Q-14 -209 2 -208 Q4 -216 3 -222Z M4 -222 Q6 -209 21 -210 Q22 -216 20 -222Z" fill="${C.cream}"/>
      <g id="wHead">
        <g id="wHairBack">
          <ellipse cx="${hx + 2}" cy="${hy - 36}" rx="31" ry="18" fill="${C.ink}"/>
          <path d="M-30 -258 C-34 -296 -6 -312 10 -310 C34 -308 46 -290 42 -262 C40 -248 40 -242 49 -236 C40 -229 31 -232 28 -240 L-22 -240 C-26 -232 -38 -229 -45 -237 C-36 -241 -30 -247 -30 -258Z" fill="${C.ink}"/>
        </g>
        <ellipse id="wFace" data-c="skin" cx="${hx}" cy="${hy}" rx="27" ry="31" fill="${C.skin}"/>
        <ellipse cx="${hx - 7}" cy="${hy + 11}" rx="5.5" ry="3.2" fill="${C.coral}" opacity=".55"/>
        <ellipse cx="${hx + 18}" cy="${hy + 11}" rx="5.5" ry="3.2" fill="${C.coral}" opacity=".55"/>
        <path d="M27 -263 Q33 -255 26 -251" fill="none" stroke="${C.skinD}" stroke-width="2.4" stroke-linecap="round"/>
        ${eye('wEyeF', 0)}${eye('wEyeN', 18)}
        ${wide('wWideF', -1)}${wide('wWideN', 18)}
        ${squint('wSqF', 0, 1)}${squint('wSqN', 19, -1)}
        <g id="wBrows"><path d="M-6 -273 Q-1 -277 4 -275" fill="none" stroke="${C.ink}" stroke-width="2.4" stroke-linecap="round"/><path d="M13 -276 Q18 -278 24 -274" fill="none" stroke="${C.ink}" stroke-width="2.4" stroke-linecap="round"/></g>
        <path id="wSmile" d="M${mx - 6} ${my - 1} Q${mx} ${my + 4} ${mx + 6} ${my - 1}" fill="none" stroke="${C.ink}" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse id="wOh" cx="${mx}" cy="${my + 1}" rx="3.6" ry="4.6" fill="${C.ink}"/>
        <g id="wScream"><ellipse cx="${mx}" cy="${my + 4}" rx="9" ry="14" fill="${C.ink}"/><ellipse cx="${mx}" cy="${my + 12}" rx="5.5" ry="4" fill="${C.coral}"/></g>
        <g id="wHairFront">
          <path d="M-24 -268 C-26 -296 0 -305 14 -303 C30 -301 37 -287 33 -270 C26 -283 14 -287 2 -285 C-8 -284 -18 -279 -24 -268Z" fill="${C.ink}"/>
          <path d="M-25 -283 C-14 -300 18 -304 35 -285" fill="none" stroke="${C.coral}" stroke-width="5" stroke-linecap="round"/>
        </g>
      </g>
      ${arm('wNear', RIG.nearShoulder, C.skin)}
      <g id="wSlipper" opacity="0">
        <ellipse cx="0" cy="-26" rx="11" ry="28" fill="${C.coral}" stroke="${C.ink}" stroke-width="3"/>
        <path d="M-10 -40 Q0 -30 10 -40 L9 -24 Q0 -18 -9 -24Z" fill="${C.cream}" stroke="${C.ink}" stroke-width="2.5"/>
      </g>
      <g id="wNotes" opacity="0" font-family="'DM Serif Display', serif" font-size="26" fill="${C.ink}">
        <text id="wN1" x="40" y="-250">♪</text><text id="wN2" x="56" y="-276">♫</text><text id="wN3" x="44" y="-300">♪</text>
      </g>
    </g>
  </g>`;
}

// ── the roach (local: heading +x, ~56 long; drawn top-down) ──
export const LEGS = [
  // [attachX, attachY, path, tripod group]
  [12, -6, 'M0 0 L8 -8 L19 -11', 0], [2, -9, 'M0 0 L-1 -12 L-5 -23', 1], [-8, -9, 'M0 0 L-13 -13 L-27 -18', 0],
  [12, 6, 'M0 0 L8 8 L19 11', 1], [2, 9, 'M0 0 L-1 12 L-5 23', 0], [-8, 9, 'M0 0 L-13 13 L-27 18', 1],
];

export function roachSVG() {
  const legs = LEGS.map(([x, y, d], i) => `<g id="rl${i}"><path transform="translate(${x} ${y})" d="${d}" fill="none" stroke="${C.roachD}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('');
  const eye = (id, y) => `<g id="${id}"><circle cx="0" cy="0" r="3.6" fill="#fff" stroke="${C.roachD}" stroke-width=".8"/><circle id="${id}p" cx="1.2" cy="0" r="1.7" fill="${C.ink}"/></g>`;
  return `
  <g id="roach" opacity="0">
    <ellipse cx="-2" cy="0" rx="32" ry="16" fill="${C.ink}" opacity=".18" transform="translate(3 5)"/>
    ${legs}
    <path d="M-30 -2 L-38 -6 M-30 2 L-38 6" stroke="${C.roachD}" stroke-width="2" stroke-linecap="round"/>
    <ellipse data-c="roach" cx="-6" cy="0" rx="22" ry="13" fill="${C.roach}"/>
    <path d="M9 -1 Q-6 -15 -28 -3 Q-14 -1 9 -1Z" fill="${C.roachL}"/>
    <path d="M9 1 Q-6 15 -28 3 Q-14 1 9 1Z" fill="${C.roachL}"/>
    <line x1="9" y1="0" x2="-28" y2="0" stroke="${C.roachD}" stroke-width="1.4"/>
    <ellipse cx="-6" cy="-7" rx="10" ry="2.4" fill="${C.cream}" opacity=".4"/>
    <ellipse cx="13" cy="0" rx="8.5" ry="10.5" fill="#5b331f" stroke="#8a5634" stroke-width="1.6"/>
    <ellipse cx="22" cy="0" rx="5.5" ry="6.5" fill="${C.roachD}"/>
    <g id="rAntL"><path id="rAntLp" d="M25 -3 C38 -8 50 -18 66 -21" fill="none" stroke="${C.roachD}" stroke-width="1.7" stroke-linecap="round"/></g>
    <g id="rAntR"><path id="rAntRp" d="M25 3 C38 8 50 18 66 21" fill="none" stroke="${C.roachD}" stroke-width="1.7" stroke-linecap="round"/></g>
    ${eye('rEyeL', -4.6)}${eye('rEyeR', 4.6)}
    <g id="rHat" opacity="0"><circle cx="15" cy="0" r="10" fill="${C.ink}"/><circle cx="15" cy="0" r="6.4" fill="${C.coral}"/><circle cx="15" cy="0" r="5" fill="${C.ink}"/></g>
  </g>
  <g id="gerald" opacity="0">
    <line x1="0" y1="0" x2="0" y2="-24" stroke="${C.ink}" stroke-width="2"/>
    <g transform="rotate(-6 0 -44)">
      <rect x="-46" y="-64" width="92" height="42" rx="5" fill="${C.cream}" stroke="${C.ink}" stroke-width="3"/>
      <rect x="-46" y="-64" width="92" height="14" rx="4" fill="${C.coral}"/>
      <text x="0" y="-53.5" text-anchor="middle" font-family="'Space Mono', monospace" font-size="8.5" font-weight="700" fill="${C.cream}" letter-spacing="1">HELLO, I'M</text>
      <text x="0" y="-29" text-anchor="middle" font-family="'DM Serif Display', serif" font-style="italic" font-size="19" fill="${C.ink}">Gerald</text>
    </g>
  </g>`;
}
