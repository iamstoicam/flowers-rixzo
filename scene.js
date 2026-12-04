"use strict";

const aurora = {
  horizon: .465,
  reflection: .785,
  background: ["#080d20", "#101b33", "#080f20"],
  skyColors: ["#afffe4", "#52c7b1", "#6266ad"],
  water: ["#18263d", "#1b2b43", "#111d34", "#87a1c1"],
  foliage: ["#1b3040", "#426173", "#758d9b"],
  lotus: ["#814457", "#d99263", "#fff0ad"],
  distantLotus: ["#674555", "#ac7772", "#e7b598"],
  orchid: ["#3e315e", "#7763a1", "#b8a6df"],
  pollen: "#fff7c8",
  orchids: [[.812, .666, 1.18, -1], [.145, .801, .78, 1]],
  lotuses: [[.19, .655, .37], [.796, .764, .61], [.412, .858, 1.29, true]],
  pads: [[.155, .684, .62], [.817, .806, .85], [.436, .911, 1.31], [.915, .94, .70], [.12, .87, .78]],
};

const fish = [
  { orbit: [.495, .563, .31, .047], start: .52, laps: 2, size: 1.13,
    colors: ["#9a6178", "#dc9b91", "#ffe2cb"], rippleOffset: .94 },
  { orbit: [.596, .94, .274, .031], start: 2.44, laps: -3, size: .9,
    colors: ["#4e6b8d", "#86bed0", "#d4ffea"], rippleOffset: 2.23 },
];

const canvas = document.querySelector("#pond");
const display = canvas.getContext("2d");
const player = document.querySelector(".player");
const stage = document.querySelector(".stage");
const play = document.querySelector("#play");
const startWithSound = document.querySelector("#start-with-sound");
const seek = document.querySelector("#seek");
const expand = document.querySelector("#expand");
const sound = document.querySelector("#sound");
const soundtrack = document.querySelector("#soundtrack");
const soundStatus = document.querySelector("#sound-status");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const duration = Number(seek.max);
const tau = 2 * Math.PI;
const wakeLifetime = 2.5;
const ramp = ".,:;+=*sx%#@";
const reflectionRamp = ".,_-~=:";
const mono = '"SFMono-Regular", Consolas, "Liberation Mono", monospace';

const sample = document.createElement("canvas");
const scene = sample.getContext("2d", { willReadFrequently: true });
const plants = document.createElement("canvas");
const botanical = plants.getContext("2d", { willReadFrequently: true });
const emission = document.createElement("canvas");
const emitters = emission.getContext("2d");
const scattering = document.createElement("canvas");
const atmosphere = scattering.getContext("2d");
const blurBuffer = document.createElement("canvas").getContext("2d");
const nearBloom = document.createElement("canvas").getContext("2d");
const farBloom = document.createElement("canvas").getContext("2d");
const blurWeights = [.025, .085, .225, .33, .225, .085, .025];
let view;
let time = 0;
let playing = !motion.matches;
let seeking = false;
let soundEnabled = true;
let audioBlocked = false;
let soundRequest = 0;
let lastFrame;

function random(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function phase(cycles = 1) {
  return tau * cycles * time / duration;
}

function oval(ctx, x, y, rx, ry, fill, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
}

function scatterLight(x, y, rx, ry, angle, color, energy) {
  atmosphere.save();
  atmosphere.translate(x, y);
  atmosphere.rotate(angle);
  atmosphere.scale(rx, ry);
  const falloff = atmosphere.createRadialGradient(0, 0, 0, 0, 0, 1);
  falloff.addColorStop(0, color);
  falloff.addColorStop(.37, color + "70");
  falloff.addColorStop(1, color + "00");
  atmosphere.globalAlpha = energy;
  oval(atmosphere, 0, 0, 1, 1, falloff);
  atmosphere.restore();
}

function paintSky(ctx, {width, height, horizon, layout}, light) {
  const [bright, mid, violet] = layout.skyColors;
  const cycle = phase();
  for (let band = 1; band >= 0; band--) {
    let previous;
    for (let i = 0; i <= 122; i++) {
      const across = i / 122;
      const x = width * across;
      const fold = .5 + .5 * Math.sin(across * tau * 2.4 + cycle + band * 1.7);
      const arch = .24 + .27 * (1 - across) + .115 * Math.sin(across * tau + .65 + band * .63);
      const y = horizon * (arch + .028 + band * .128) + 18 * Math.sin(cycle - across * 4);
      const focus = Math.exp(-((across - light.x / width) ** 2) / .068);
      const taper = Math.sin(Math.PI * across) ** .56;
      const length = 24 + (52 + 84 * fold) * taper * (band ? .78 : 1);
      const dx = 23 + 27 * fold;
      const curtain = ctx.createLinearGradient(x, y, x + dx, y - length);
      curtain.addColorStop(0, (band ? violet : bright) + "d3");
      curtain.addColorStop(.23, (band ? violet : mid) + "a7");
      curtain.addColorStop(.65, (band ? violet : mid) + "48");
      curtain.addColorStop(1, violet + "00");
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * .30, y - length * .73, x + dx, y - length);
      ctx.lineWidth = band ? 5.7 : 5.2;
      ctx.globalAlpha = taper * (band ? .49 : .48 + focus * .44);
      ctx.strokeStyle = curtain;
      ctx.stroke();

      if (!band && previous) {
        const intensity = focus ** 2 * taper * (.31 + .52 * fold) * light.intensity;
        emitters.globalAlpha = intensity;
        emitters.strokeStyle = bright;
        emitters.lineWidth = 5.2;
        emitters.beginPath();
        emitters.moveTo(previous.x, previous.y - 2);
        emitters.lineTo(x, y - 2);
        emitters.stroke();
        if (i % 13 === 6) scatterLight(x, y - length * .28, 98, 42, -.51, mid, intensity * .29);
      }
      previous = {x, y};
    }
  }
  emitters.globalAlpha = 1;

  for (let i = 0; i < 69; i++) {
    const sx = random(i + 49) * width;
    const sy = 21 + random(i + 230) * (horizon - 48);
    ctx.globalAlpha = .24 + random(i + 81) * .35 + .09 * Math.sin(phase(2) + i);
    const size = i % 16 ? 2.5 : 4;
    oval(ctx, sx, sy, size, size * .82, "#cadbfc");
  }
  for (const [px, py] of [[.19, .09], [.83, .077]]) {
    const x = width * px;
    const y = height * py;
    ctx.globalAlpha = .62 + .12 * Math.cos(cycle + x);
    oval(ctx, x, y, 7, 1.7, "#e6eaff");
    oval(ctx, x, y, 2.2, 7.3, "#e6eaff");
  }
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(0, horizon + 15);
  for (let x = 0; x <= width + 12; x += 12) {
    ctx.lineTo(x, horizon + Math.sin(x / 71 + 1.6) * 9 + Math.sin(x / 24) * 4);
  }
  ctx.lineTo(width + 12, horizon + 24);
  ctx.lineTo(0, horizon + 24);
  ctx.fillStyle = "#1c2949";
  ctx.fill();
}

function reflectedLight({width, height, horizon, layout}) {
  const cycle = phase();
  const [heroX, heroY] = layout.lotuses.at(-1);
  return {
    x: width * (.56 + .095 * Math.sin(cycle + .38)),
    y: horizon + 26 * Math.cos(cycle),
    intensity: .84 + .15 * Math.cos(cycle + .55),
    color: layout.skyColors[0],
    lotusX: heroX * width,
    lotusY: heroY * height,
    warmth: .82 + .17 * Math.sin(phase(2) + .7),
  };
}

function water(ctx, {width, height, horizon, layout}, light, wakes) {
  const [near, middle, far, highlights] = layout.water;
  const wave = phase(3);
  const base = ctx.createLinearGradient(0, horizon, 0, height);
  base.addColorStop(0, near);
  base.addColorStop(.59, middle);
  base.addColorStop(1, far);
  ctx.fillStyle = base;
  ctx.fillRect(0, horizon + 12, width, height - horizon);
  ctx.lineCap = "round";
  for (let i = 0; i < 306; i++) {
    const depth = random(i + 1510);
    let y = horizon + 12 + depth * (height - horizon);
    let x = random(i + 628) * width;
    const wavelet = wave - depth * 39 + x / width * 11;
    const crossWave = wave * 2 + depth * 25 - x / width * 15;
    x += (Math.sin(wavelet) + .42 * Math.sin(crossWave)) * (5 + depth * 14);
    y += Math.sin(crossWave) * (1 + depth * 3);
    for (const wake of wakes) {
      if (wake.progress >= 1) continue;
      const distance = Math.hypot(x - wake.x, (y - wake.y) * 3.9);
      const ridge = (distance - wake.radius) / 19;
      const refraction = Math.exp(-ridge * ridge) * wake.strength;
      x += Math.sin(ridge * 2) * refraction * 10;
      y += refraction * (2.5 - 1.7 * ridge);
    }

    const length = (6 + random(i + 899) * 49) * (.32 + depth);
    const spread = width * (.045 + depth * .118);
    const reflectedX = light.x - width * .18 * depth + 27 * Math.sin(wavelet * .83);
    const reflection = Math.exp(-(((x - reflectedX) / spread) ** 2));
    const crest = (.5 + .5 * Math.cos(wavelet + .29 * Math.sin(crossWave))) ** 4;
    const cool = reflection * crest * light.intensity * (.91 - depth * .43);
    const warm = Math.exp(-(((x - light.lotusX) / 86) ** 2) - (((y - light.lotusY - 63) / 57) ** 2))
      * (.3 + .7 * crest) * .53 * light.warmth;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * .54, y - 1.3 - crest, x + length, y + .7 * Math.sin(wavelet));
    ctx.lineWidth = 1.3 + depth * 2.4;
    ctx.strokeStyle = highlights;
    ctx.globalAlpha = .055 + random(i + 1128) * .15;
    ctx.stroke();
    if (cool + warm > .08) {
      const color = warm > cool ? "#ffc977" : light.color;
      ctx.strokeStyle = color;
      ctx.globalAlpha = Math.max(cool, warm);
      ctx.stroke();
      if (cool > .37 || warm > .31) {
        emitters.beginPath();
        emitters.moveTo(x, y);
        emitters.lineTo(x + length, y);
        emitters.strokeStyle = color;
        emitters.globalAlpha = .35 * Math.max(cool, warm);
        emitters.lineWidth = 2.5;
        emitters.stroke();
      }
    }
  }
  for (let i = 0; i < 33; i++) {
    const depth = .035 + i / 32 * .61;
    const crest = wave - depth * 36;
    const y = horizon + depth * (height - horizon);
    const drape = light.x - depth * width * .22 + Math.sin(crest) * (8 + depth * 39);
    const spread = width * (.043 + depth * .055);
    const x = drape + (random(i + 3610) - .5) * spread * 2.5;
    const glint = (.5 + .5 * Math.cos(crest + random(i + 3680) * 1.8)) ** 3;
    const length = (9 + 34 * random(i + 3770)) * (.5 + depth);
    const brightness = (.105 + .53 * glint) * light.intensity * (1 - depth);
    ctx.globalAlpha = brightness;
    ctx.strokeStyle = i % 5 === 1 ? "#aaa9ec" : light.color;
    ctx.lineWidth = 2 + depth * 1.2;
    ctx.beginPath();
    ctx.moveTo(x - length, y + .5);
    ctx.quadraticCurveTo(x + length * .18, y - 2.2, x + length, y);
    ctx.stroke();
  }
  emitters.globalAlpha = ctx.globalAlpha = 1;
}

function illuminatePlants(ctx, {width, height}, light) {
  const glow = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, width * .46);
  glow.addColorStop(0, light.color);
  glow.addColorStop(1, light.color + "00");
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.globalAlpha = .24 * light.intensity;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function pad(ctx, x, y, size, rotation, light, [deep, middle, bright]) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(size, size * .29);
  const colors = ctx.createLinearGradient(-68, -45, 49, 49);
  colors.addColorStop(0, light ? bright : middle);
  colors.addColorStop(.51, middle);
  colors.addColorStop(1, deep);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 72, -.1, tau - .58);
  ctx.closePath();
  ctx.fillStyle = colors;
  ctx.fill();
  ctx.strokeStyle = light ? bright : bright + "a6";
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const a = .37 + i * .475;
    ctx.strokeStyle = light ? bright + "c7" : bright + "85";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a - .19) * 30, Math.sin(a - .19) * 30, Math.cos(a) * 68, Math.sin(a) * 68);
    ctx.stroke();
  }
  ctx.restore();
}

const lotusVeils = ["08", "2c", "08", "48", "00"];

function lotusPetal(ctx, angle, length, width, shift, [deep, middle, bright], tone) {
  ctx.save();
  ctx.rotate(angle * Math.PI / 180);
  const fill = ctx.createLinearGradient(-width * .28, -length, width * .36, 0);
  fill.addColorStop(0, bright);
  fill.addColorStop(.48, middle);
  fill.addColorStop(1, deep);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-width * .64, -length * .17, -width * .68, -length * .58, shift, -length);
  ctx.bezierCurveTo(shift + width * .52, -length * .81, width * .69, -length * .21, 0, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = deep + lotusVeils[tone];
  ctx.fill();
  ctx.strokeStyle = deep;
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.strokeStyle = tone % 2 ? middle : bright + "da";
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = bright + "6b";
  ctx.lineWidth = 1.8;
  for (const spread of [-.22, .03, .23]) {
    ctx.beginPath();
    ctx.moveTo(0, -length * .04);
    ctx.quadraticCurveTo(width * spread, -length * .53, shift + width * spread * .25, -length * .89);
    ctx.stroke();
  }
  ctx.restore();
}

const lotusBack = [
  [-48, 119, 49, -12, 1], [51, 124, 49, 13, 1],
  [-24, 145, 48, -8, 0], [31, 141, 48, 9, 0], [2, 154, 44, 4, 1],
  [-73, 140, 53, -10, 2], [74, 145, 50, 9, 2],
  [-47, 112, 53, -8, 0], [49, 108, 53, 5, 0],
];
const lotusFront = [
  [-89, 132, 45, -5, 3], [91, 130, 48, 8, 3],
  [-66, 95, 47, -9, 4], [69, 97, 48, 6, 2],
  [-108, 90, 38, 7, 2], [107, 91, 38, -5, 0],
  [-53, 55, 35, -5, 3], [54, 54, 32, 3, 3],
  [-119, 50, 32, 5, 2], [120, 57, 35, -4, 2],
];

function lotusFlower(ctx, x, y, size, offset, layout, focused, light) {
  const sway = Math.sin(phase(1) + offset);
  const bloom = .94 + .16 * Math.sin(phase(1) + offset);
  const palette = focused ? layout.lotus : layout.distantLotus;
  ctx.save();
  ctx.translate(x, y + 3 * sway);
  ctx.scale(size, size);
  ctx.rotate(sway * .026);
  ctx.strokeStyle = layout.foliage[1];
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(1, 39);
  ctx.quadraticCurveTo(10, 16, 0, -4);
  ctx.stroke();
  for (const [angle, length, width, shift, tone] of lotusBack) {
    lotusPetal(ctx, angle * bloom, length, width, shift, palette, tone);
  }
  oval(ctx, 0, -30, 31, 14, layout.pollen + "a8");
  for (let i = 0; i < 22; i++) {
    const sx = (random(i + 1900) - .5) * 58;
    const sy = -36 + (random(i + 1950) - .5) * 19;
    oval(ctx, sx, sy, 2.1, 2.5, i % 3 ? layout.pollen : layout.lotus[1]);
  }
  for (const [angle, length, width, shift, tone] of lotusFront) {
    lotusPetal(ctx, angle * bloom, length, width, shift, palette, tone);
  }
  ctx.restore();
  if (!focused) return;

  const heartY = y - size * 32 + 3 * sway;
  scatterLight(x - 26, heartY - 5, 102, 35, -.34, "#e9a550", .3 * light.warmth);
  scatterLight(x + 33, heartY - 9, 75, 29, .38, "#eaac68", .18 * light.warmth);
  scatterLight(x, y + 40, 132, 24, .02, "#e08e51", .11 * light.warmth);
  emitters.save();
  emitters.translate(x, heartY);
  emitters.scale(size, size);
  emitters.globalAlpha = .62 * light.warmth;
  for (const x of [-13, -3, 6, 16]) {
    oval(emitters, x, -Math.abs(x) * .17, 3.5, 2.8, layout.pollen);
  }
  for (const side of [-1, 1]) {
    emitters.beginPath();
    emitters.moveTo(side * 10, -4);
    emitters.quadraticCurveTo(side * 27, -26, side * 52, -30);
    emitters.strokeStyle = "#ffce7b";
    emitters.lineWidth = 3.6;
    emitters.stroke();
  }
  emitters.restore();
}

function orchidPetal(ctx, angle, length, width, asymmetry, light, middle, deep) {
  ctx.save();
  ctx.rotate(angle * Math.PI / 180);
  const color = ctx.createLinearGradient(0, 0, -width * .35, -length);
  color.addColorStop(0, deep);
  color.addColorStop(.52, middle);
  color.addColorStop(1, light);
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.bezierCurveTo(-width * .36, -length * .19, -width * .76, -length * .57, -width * .45, -length * .83);
  ctx.bezierCurveTo(-width * .27, -length * 1.11, width * .39, -length * 1.04, width * .52, -length * .71);
  ctx.bezierCurveTo(width * .66, -length * .46, width * asymmetry, -length * .17, 0, 1);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = deep;
  ctx.lineWidth = 5.5;
  ctx.stroke();
  ctx.strokeStyle = light;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = light + "7c";
  ctx.lineWidth = 1.5;
  for (const shift of [-.35, -.06, .24]) {
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(width * shift, -length * .40, width * shift * .83, -length * .84);
    ctx.stroke();
  }
  ctx.restore();
}

function orchid(ctx, x, y, size, angle, layout) {
  const [deep, middle, bright] = layout.orchid;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  orchidPetal(ctx, -10, 50, 28, .24, bright, middle, deep);
  orchidPetal(ctx, -143, 44, 30, .24, middle, middle, deep);
  orchidPetal(ctx, 139, 45, 27, .24, middle, middle, deep);
  orchidPetal(ctx, -76, 57, 54, .45, bright, middle, deep);
  orchidPetal(ctx, 76, 59, 54, .40, bright, middle, deep);
  orchidPetal(ctx, 176, 33, 31, .3, layout.lotus[2], middle, deep);
  oval(ctx, -6, 9, 8, 11, deep, -.4);
  oval(ctx, 6, 9, 8, 11, deep, .4);
  oval(ctx, 0, -2, 8, 7, layout.pollen);
  oval(ctx, 0, 5, 4, 7, "#fff5e5");
  ctx.restore();
}

function blade(ctx, x, y, dx, dy, width, [deep, middle, bright]) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + dx * .39 - width, y + dy * .72, x + dx, y + dy);
  ctx.quadraticCurveTo(x + dx * .72 + width, y + dy * .63, x, y);
  const green = ctx.createLinearGradient(x, y, x + dx, y + dy);
  green.addColorStop(0, deep);
  green.addColorStop(.6, middle);
  green.addColorStop(1, bright);
  ctx.fillStyle = green;
  ctx.fill();
  ctx.strokeStyle = bright + "96";
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

const orchidPositions = [
  {x: 96, y: -270, size: .31, angle: .35},
  {x: 60, y: -245, size: .47, angle: .17},
  {x: -1, y: -221, size: .75, angle: -.23},
  {x: 73, y: -167, size: .83, angle: .35},
  {x: -43, y: -139, size: 1, angle: -.34},
];

function orchids(ctx, x, y, size, facing, offset, layout) {
  const sway = Math.sin(phase(1) + offset) * 5;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size * facing, size);
  blade(ctx, 1, 5, -126, -75, 22, layout.foliage);
  blade(ctx, 2, 4, -54, -108, 17, layout.foliage);
  blade(ctx, 5, 8, 112, -66, 24, layout.foliage);
  blade(ctx, 5, 8, 120, -23, 14, layout.foliage);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-38, -157, 27, -264, 96 + sway, -270);
  ctx.strokeStyle = layout.foliage[2];
  ctx.lineWidth = 5;
  ctx.stroke();
  for (const flower of orchidPositions) {
    const fx = flower.x + sway * (-flower.y / 270);
    ctx.beginPath();
    ctx.moveTo(15, flower.y + 45);
    ctx.quadraticCurveTo((fx + 14) * .5, flower.y + 8, fx, flower.y);
    ctx.strokeStyle = layout.foliage[2];
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  for (const flower of orchidPositions) {
    const fx = flower.x + sway * (-flower.y / 270);
    orchid(ctx, fx, flower.y, flower.size, flower.angle + sway * .008, layout);
  }
  ctx.restore();
}

function fishPose(swimmer, {width, height}, at) {
  const [centerX, centerY, radiusX, radiusY] = swimmer.orbit;
  const orbit = swimmer.start + swimmer.laps * tau * at / duration;
  const turn = orbit + .17 * Math.sin(2 * orbit);
  const dx = -width * radiusX * Math.sin(turn) * swimmer.laps;
  const dy = height * radiusY * (Math.cos(turn) - .32 * Math.cos(2 * turn)) * swimmer.laps;
  return {
    x: width * (centerX + radiusX * Math.cos(turn)),
    y: height * (centerY + radiusY * (Math.sin(turn) - .16 * Math.sin(2 * turn))),
    angle: Math.atan2(dy, dx),
  };
}

function wakeState(swimmer, frame) {
  const interval = duration / 8;
  const age = (time + swimmer.rippleOffset) % interval;
  // La onda se queda donde el pez pasó.
  const origin = fishPose(swimmer, frame, time - age);
  const progress = age / wakeLifetime;
  return {
    ...origin, age, progress,
    radius: (15 + progress * 102) * swimmer.size,
    strength: Math.min(age * 8, 1) * Math.max(0, 1 - progress) ** 1.2,
  };
}

function paintWake(ctx, swimmer, frame, wake) {
  ctx.save();
  const waterline = "#c8eee9";
  ctx.strokeStyle = waterline;
  ctx.lineWidth = 4.8;
  for (const side of [-1, 1]) {
    let prior;
    for (let i = 0; i <= 12; i++) {
      const length = i / 12;
      const pose = fishPose(swimmer, frame, time - .17 - length * 1.36);
      const spread = side * (8 + length * 39) * swimmer.size;
      const x = pose.x - Math.sin(pose.angle) * spread;
      const y = pose.y + Math.cos(pose.angle) * spread * .63;
      if (prior) {
        const gloss = .58 + .42 * Math.sin(length * 8 - phase(8));
        ctx.globalAlpha = (1 - length) ** 1.1 * (.58 + .38 * gloss);
        ctx.beginPath();
        ctx.moveTo(prior.x, prior.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      prior = {x, y};
    }
  }

  for (const [delay, opacity] of [[0, .98], [.31, .68], [.61, .41]]) {
    const progress = (wake.age - delay) / wakeLifetime;
    if (progress < 0 || progress >= 1) continue;
    const radius = (15 + progress * 102) * swimmer.size;
    const gloss = opacity * Math.min(progress * 14, 1) * (1 - progress) ** .78;
    ctx.strokeStyle = "#0a172a";
    ctx.lineWidth = 6;
    ctx.globalAlpha = gloss * .76;
    ctx.beginPath();
    ctx.ellipse(wake.x, wake.y + 3.5, radius, 4 + radius * .23, 0, -.14, Math.PI * 1.03);
    ctx.stroke();
    ctx.strokeStyle = waterline;
    ctx.lineWidth = 5.1;
    ctx.globalAlpha = gloss;
    ctx.beginPath();
    ctx.ellipse(wake.x, wake.y, radius, 4 + radius * .23, 0, -.14, Math.PI * 1.03);
    ctx.stroke();
    ctx.globalAlpha *= .46;
    ctx.beginPath();
    ctx.ellipse(wake.x, wake.y, radius, 4 + radius * .23, 0, Math.PI * 1.16, tau - .32);
    ctx.stroke();
    if (delay === 0 && progress > .14 && progress < .65) {
      emitters.globalAlpha = gloss * .28 * Math.sin(Math.PI * (progress - .14) / .51);
      emitters.strokeStyle = waterline;
      emitters.lineWidth = 3;
      emitters.beginPath();
      emitters.ellipse(wake.x, wake.y, radius, 4 + radius * .23, 0, .26, 1.16);
      emitters.stroke();
      emitters.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function paintFish(ctx, swimmer, frame) {
  const {x, y, angle} = fishPose(swimmer, frame, time);
  const [shadow, middle, bright] = swimmer.colors;
  const sway = Math.sin(phase(Math.abs(swimmer.laps) * 13) + swimmer.start) * 8;
  const scale = swimmer.size * (.95 + .05 * Math.sin(phase() + swimmer.start));

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  ctx.globalAlpha = .76;
  ctx.fillStyle = middle;
  ctx.strokeStyle = bright + "a0";
  ctx.beginPath();
  ctx.moveTo(-19, -3);
  ctx.bezierCurveTo(-32, -3, -40, -15 + sway, -53, -14 + sway);
  ctx.quadraticCurveTo(-49, -2 + sway, -43, sway);
  ctx.quadraticCurveTo(-49, 4 + sway, -53, 15 + sway);
  ctx.bezierCurveTo(-38, 17 + sway, -31, 4, -19, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(12, side * 7);
    ctx.quadraticCurveTo(6, side * 22, -8, side * 20);
    ctx.quadraticCurveTo(-7, side * 14, 0, side * 8);
    ctx.fill();
  }
  ctx.globalAlpha = .93;
  const scales = ctx.createLinearGradient(0, -14, 0, 14);
  scales.addColorStop(0, bright);
  scales.addColorStop(.35, middle);
  scales.addColorStop(1, shadow);
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.bezierCurveTo(-13, -11, 6, -15, 20, -10);
  ctx.bezierCurveTo(37, -5, 36, 7, 19, 11);
  ctx.bezierCurveTo(3, 15, -19, 8, -30, 0);
  ctx.fillStyle = scales;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = bright + "b0";
  ctx.beginPath();
  ctx.moveTo(-18, -2);
  ctx.quadraticCurveTo(-3, -9, 16, -6);
  ctx.stroke();
  oval(ctx, 22, -4, 3.4, 3, "#18243d");
  ctx.restore();
}

function paintPlants({width, height, layout}, light) {
  const ctx = botanical;
  ctx.clearRect(0, 0, width, height);
  layout.pads.forEach(([x, y, size], i) => {
    const angle = (random(i + 18) - .5) * .2;
    pad(ctx, x * width, y * height + 1.6 * Math.sin(phase() + i), size, angle, size >= .94, layout.foliage);
  });

  layout.orchids.forEach(([x, y, size, facing], i) => {
    orchids(ctx, x * width, y * height, size, facing, .35 + i * 2.15, layout);
  });
  layout.lotuses.forEach(([x, y, size, focused], i) => {
    lotusFlower(ctx, x * width, y * height, size, i + .2, layout, focused, light);
  });
}

function paintFairyLights(ctx, {width, height, layout}) {
  const drift = phase();
  ctx.save();
  for (let i = 0; i < 15; i++) {
    const offset = tau * random(i + 2211);
    const y = height * (.37 + random(i + 2100) * .49) + 15 * Math.cos(drift * 2 + offset);
    const x = width * (.24 + random(i + 2050) * .46) + 28 * Math.sin(drift + offset);
    const pulsing = .5 + .5 * Math.sin(drift * (2 + i % 2) + offset);
    const sparkle = i === 3 || i === 12;
    const radius = (sparkle ? 4.2 : 2.2) + 1.55 * pulsing;
    const color = y > height * .65 ? layout.pollen : layout.skyColors[0];
    ctx.globalAlpha = .21 + .65 * pulsing;
    oval(ctx, x, y, radius, radius * .8, color);
    if (sparkle) {
      oval(ctx, x, y, radius * .37, radius * 1.55, "#f8f6ff");
      emitters.globalAlpha = .26 * pulsing;
      oval(emitters, x, y, 5, 6, color);
      emitters.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function reflectPlants(ctx, {rows, layout}) {
  const stride = sample.height / rows;
  const shoreline = Math.round(layout.reflection * sample.height);
  ctx.save();
  ctx.resetTransform();
  for (let y = shoreline; y < sample.height; y += stride) {
    const depth = (y - shoreline) / (sample.height - shoreline);
    const source = Math.max(0, Math.floor(shoreline - (y - shoreline) * 1.56));
    const offset = Math.round(Math.sin(depth * 46 + phase(2)) * (3 + 5 * depth));
    ctx.globalAlpha = (1 - depth) * (.19 + .17 * Math.sin(depth * 75 + phase(1)));
    ctx.drawImage(plants, 0, source, sample.width, stride, offset, y, sample.width, stride);
  }
  ctx.restore();
}

function frameGeometry(layout, screenWidth, screenHeight, density = 1) {
  const width = 640;
  const height = width * 16 / 9;
  const columns = Math.round(97 * density);
  const rows = Math.round(columns * height / width / 1.48);
  return {width, height, columns, rows, horizon: height * layout.horizon, layout, screenWidth, screenHeight};
}

function renderFrame(output, frame) {
  const {width, height, columns, rows} = frame;
  if (sample.width !== columns * 2 || sample.height !== rows * 2) {
    for (const layer of [sample, plants, emission, scattering, blurBuffer.canvas, nearBloom.canvas, farBloom.canvas]) {
      layer.width = columns * 2;
      layer.height = rows * 2;
    }
  }
  for (const ctx of [scene, botanical, emitters, atmosphere]) {
    ctx.setTransform(sample.width / width, 0, 0, sample.height / height, 0, 0);
    ctx.lineJoin = "round";
  }
  scene.clearRect(0, 0, width, height);
  emitters.clearRect(0, 0, width, height);
  atmosphere.clearRect(0, 0, width, height);
  const light = reflectedLight(frame);
  const wakes = fish.map(swimmer => wakeState(swimmer, frame));
  paintSky(scene, frame, light);
  water(scene, frame, light, wakes);
  paintPlants(frame, light);
  illuminatePlants(botanical, frame, light);
  reflectPlants(scene, frame);
  fish.forEach((swimmer, i) => {
    paintWake(scene, swimmer, frame, wakes[i]);
    paintFish(scene, swimmer, frame);
  });
  scene.drawImage(plants, 0, 0, width, height);
  paintFairyLights(scene, frame);
  drawCharacters(output, frame);
}

function render() {
  if (view) renderFrame(display, view);
}

function drawCharacters(output, {columns, rows, screenWidth, screenHeight, layout}) {
  const {data} = scene.getImageData(0, 0, sample.width, sample.height);
  const {data: plantPixels} = botanical.getImageData(0, 0, plants.width, plants.height);
  const cellWidth = screenWidth / columns;
  const cellHeight = screenHeight / rows;
  const background = output.createLinearGradient(0, 0, 0, screenHeight);
  background.addColorStop(0, layout.background[0]);
  background.addColorStop(.5, layout.background[1]);
  background.addColorStop(1, layout.background[2]);
  output.fillStyle = background;
  output.fillRect(0, 0, screenWidth, screenHeight);
  compositeBloom(output, screenWidth, screenHeight);
  output.font = Math.min(cellWidth / .603, cellHeight * 1.06) + "px " + mono;
  output.textAlign = "center";
  output.textBaseline = "middle";

  for (let row = 0; row < rows; row++) {
    const y = (row + .57) * cellHeight;
    for (let col = 0; col < columns; col++) {
      const index = (row * 2 * sample.width + col * 2) * 4;
      let red = 0, green = 0, blue = 0, alpha = 0, plantAlpha = 0;
      for (let dy = 0; dy < 2; dy++) {
        const offset = index + dy * sample.width * 4;
        for (let dx = 0; dx < 2; dx++) {
          const i = offset + dx * 4;
          const weight = data[i + 3] / 255;
          red += data[i] * weight;
          green += data[i + 1] * weight;
          blue += data[i + 2] * weight;
          alpha += weight;
          plantAlpha += plantPixels[i + 3] / 255;
        }
      }

      const light = (red * .28 + green * .54 + blue * .18) * .25;
      const grain = random(row * columns + col);
      if (light < 24 + grain * 13 || alpha < .18) continue;
      const plantCoverage = plantAlpha / 4;
      const onWater = row / rows > layout.horizon && plantCoverage < .2 && light < 94;
      const symbols = onWater ? reflectionRamp : ramp;
      const level = Math.floor((light - 23) / (onWater ? 9.4 : 19) + grain * 1.4);
      const glyph = symbols[Math.max(0, Math.min(symbols.length - 1, level))];
      const gain = (.30 + .70 * alpha / 4) * (onWater ? .94 : 1 + .11 * plantCoverage);
      output.fillStyle = "rgb(" + [
        Math.min(255, Math.round(red / alpha * 1.17 * gain + 12)),
        Math.min(255, Math.round(green / alpha * 1.14 * gain + 9)),
        Math.min(255, Math.round(blue / alpha * 1.15 * gain + 13)),
      ].join(",") + ")";
      output.fillText(glyph, (col + .5) * cellWidth, y);
    }
  }
}

function blurLight(destination, source, shiftX, shiftY) {
  destination.clearRect(0, 0, destination.canvas.width, destination.canvas.height);
  destination.globalCompositeOperation = "lighter";
  for (let i = 0; i < blurWeights.length; i++) {
    destination.globalAlpha = blurWeights[i];
    destination.drawImage(source, shiftX * (i - 3), shiftY * (i - 3));
  }
  destination.globalAlpha = 1;
}

function compositeBloom(output, width, height) {
  // Un halo pegado a la luz y otro más abierto.
  blurLight(blurBuffer, emission, 1.5, 0);
  blurLight(nearBloom, blurBuffer.canvas, 0, 1.25);
  blurLight(blurBuffer, nearBloom.canvas, 6, 0);
  blurLight(farBloom, blurBuffer.canvas, 0, 3.4);
  output.save();
  output.globalCompositeOperation = "screen";
  output.globalAlpha = .76;
  output.drawImage(scattering, 0, 0, width, height);
  output.globalAlpha = .52;
  output.drawImage(farBloom.canvas, 0, 0, width, height);
  output.globalAlpha = .79;
  output.drawImage(nearBloom.canvas, 0, 0, width, height);
  output.restore();
}

function resize() {
  const {width, height} = stage.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  display.setTransform(dpr, 0, 0, dpr, 0, 0);
  view = frameGeometry(aurora, width, height);
  render();
}

function updatePlayButton() {
  const command = playing ? "Pausar" : "Reproducir";
  play.setAttribute("aria-label", command);
  document.querySelector("#play-shape").setAttribute("d", playing ? "M8 5v14m8-14v14" : "M8 5l11 7-11 7z");
}

function updateProgress() {
  seek.value = time;
  seek.style.setProperty("--progress", 100 * time / duration + "%");
  const seconds = Math.floor(time);
  seek.setAttribute("aria-valuetext", seconds + " de " + duration + " segundos");
}

function updateSoundButton() {
  sound.setAttribute("aria-pressed", String(soundEnabled));
  sound.setAttribute("aria-label", audioBlocked ? "Reproducir con música" : "Música");
  startWithSound.hidden = !audioBlocked;
}

function disableSoundAfterError() {
  soundEnabled = false;
  audioBlocked = false;
  soundtrack.pause();
  updateSoundButton();
  soundStatus.textContent = "No se pudo cargar el audio.";
}

function syncSoundtrack() {
  const request = ++soundRequest;
  if (!soundEnabled || !playing || seeking) {
    soundtrack.pause();
    return;
  }

  audioBlocked = false;
  updateSoundButton();
  soundtrack.currentTime = time % duration;
  soundtrack.play().catch(error => {
    if (request !== soundRequest) return;
    if (error.name === "NotAllowedError") {
      audioBlocked = true;
      playing = false;
      lastFrame = undefined;
      updateSoundButton();
      updatePlayButton();
    } else {
      disableSoundAfterError();
    }
  });
}

function tick(now) {
  if (lastFrame == null) lastFrame = now;
  const delta = now - lastFrame;
  if (playing && !seeking && view && delta >= 32) {
    lastFrame = now;
    const followsAudio = soundEnabled && !audioBlocked;
    if (!followsAudio || soundtrack.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      time = followsAudio
        ? Math.min(duration, soundtrack.currentTime)
        : (time + Math.min(delta, 100) / 1000) % duration;
      render();
      updateProgress();
    }
  }
  if (!playing || seeking) lastFrame = now;
  requestAnimationFrame(tick);
}

function setPlaying(next) {
  if (next && time >= duration) time = 0;
  playing = next;
  lastFrame = undefined;
  syncSoundtrack();
  updatePlayButton();
  updateProgress();
}

play.addEventListener("click", () => setPlaying(!playing));
startWithSound.addEventListener("click", () => {
  if (document.activeElement === startWithSound) play.focus({ preventScroll: true });
  setPlaying(true);
});

sound.addEventListener("click", () => {
  if (audioBlocked) {
    setPlaying(true);
    return;
  }
  soundEnabled = !soundEnabled;
  if (soundEnabled && soundtrack.error) soundtrack.load();
  soundStatus.textContent = "";
  updateSoundButton();
  syncSoundtrack();
});
soundtrack.addEventListener("error", () => {
  if (soundEnabled) disableSoundAfterError();
});

seek.addEventListener("input", () => {
  time = Number(seek.value);
  lastFrame = undefined;
  if (soundEnabled) soundtrack.currentTime = time % duration;
  render();
  updateProgress();
});
seek.addEventListener("pointerdown", () => {
  seeking = true;
  syncSoundtrack();
});
for (const event of ["pointerup", "pointercancel", "blur"]) {
  window.addEventListener(event, () => {
    if (!seeking) return;
    seeking = false;
    syncSoundtrack();
  });
}

document.querySelector("#save").addEventListener("click", () => {
  const output = document.createElement("canvas");
  output.width = 810;
  output.height = 1440;
  renderFrame(output.getContext("2d"), frameGeometry(aurora, output.width, output.height));
  const link = document.createElement("a");
  link.download = "aurora-indigo.png";
  link.href = output.toDataURL("image/png");
  link.click();
});

expand.hidden = !document.fullscreenEnabled;
expand.addEventListener("click", () => {
  const change = document.fullscreenElement ? document.exitFullscreen() : player.requestFullscreen();
  change.catch(error => console.warn("Pantalla completa:", error.message));
});
document.addEventListener("fullscreenchange", () => {
  const full = Boolean(document.fullscreenElement);
  const command = full ? "Salir de pantalla completa" : "Pantalla completa";
  expand.setAttribute("aria-label", command);
  document.querySelector("#expand-shape").setAttribute("d", full ? "M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5" : "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5");
});
motion.addEventListener("change", event => {
  if (event.matches && playing) play.click();
});

resize();
updatePlayButton();
updateProgress();
syncSoundtrack();
new ResizeObserver(resize).observe(stage);
requestAnimationFrame(tick);
