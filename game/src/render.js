// Sunspill Grand Prix — rendering. A pseudo-3D canyon at golden hour: layered
// mesas, a winding asphalt ribbon with rumble strips, hand-drawn vector karts,
// item crates, boost pads, a minimap and a full race HUD. Pure canvas, no assets.

import {
  SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, PLAYER_Z, DRAW_DIST, TOTAL_LAPS,
  ITEMS, segmentAt, standings, positionOf, formatTime, ordinal, gradeFor,
} from './engine.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function menuButtons(screen, W, H) {
  if (screen === 'title') return [
    { id: 'race', label: 'START RACE', x: W / 2 - 170, y: H * 0.60, w: 340, h: 62 },
    { id: 'help', label: 'HOW TO PLAY', x: W / 2 - 170, y: H * 0.60 + 78, w: 340, h: 52 },
  ];
  if (screen === 'help') return [
    { id: 'back', label: 'BACK', x: W / 2 - 130, y: H - 108, w: 260, h: 52 },
  ];
  if (screen === 'pause') return [
    { id: 'resume', label: 'RESUME', x: W / 2 - 150, y: H * 0.42, w: 300, h: 56 },
    { id: 'restart', label: 'RESTART RACE', x: W / 2 - 150, y: H * 0.42 + 70, w: 300, h: 56 },
    { id: 'quit', label: 'QUIT TO TITLE', x: W / 2 - 150, y: H * 0.42 + 140, w: 300, h: 56 },
  ];
  if (screen === 'results') return [
    { id: 'again', label: 'RACE AGAIN', x: W / 2 - 310, y: H - 104, w: 290, h: 56 },
    { id: 'title', label: 'TITLE', x: W / 2 + 20, y: H - 104, w: 290, h: 56 },
  ];
  return [];
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}
function text(ctx, str, x, y, size, color, align = 'center', weight = 800, font = 'Verdana, Geneva, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function shadowText(ctx, str, x, y, size, color, align = 'center', weight = 900) {
  ctx.font = `${weight} ${size}px Verdana, Geneva, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(43,16,53,0.55)';
  ctx.fillText(str, x + 3, y + 4);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ------------------------------------------------------------------- sky
function drawSky(ctx, W, H, skyX, time) {
  const horizon = H * 0.52;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon * 1.15);
  grad.addColorStop(0, '#2b1055');
  grad.addColorStop(0.38, '#7b2d6e');
  grad.addColorStop(0.68, '#c94f5e');
  grad.addColorStop(0.9, '#ff7e47');
  grad.addColorStop(1, '#ffc65c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, horizon + 2);

  // Sun with a warm halo, drifting slowly against the bends.
  const sunX = W * 0.68 - (skyX * 14 % (W * 0.4));
  const sunY = horizon - H * 0.13;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  halo.addColorStop(0, 'rgba(255,214,120,0.85)');
  halo.addColorStop(0.35, 'rgba(255,150,80,0.35)');
  halo.addColorStop(1, 'rgba(255,120,70,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = '#ffe3a3';
  ctx.beginPath(); ctx.arc(sunX, sunY, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(sunX, sunY, 42, 0, Math.PI * 2); ctx.fill();

  // Streak clouds catching the light.
  ctx.fillStyle = 'rgba(255,170,140,0.5)';
  const clouds = [[0.12, 0.10, 190], [0.38, 0.06, 260], [0.82, 0.14, 220], [0.58, 0.20, 150], [0.05, 0.24, 170]];
  for (const [fx, fy, w] of clouds) {
    const cx = ((fx * W - skyX * 22) % (W + 320) + W + 320) % (W + 320) - 160;
    const cy = fy * H;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w / 2, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.22, cy - 9, w / 3.2, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Birds heading home.
  ctx.strokeStyle = 'rgba(43,16,53,0.75)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 173 + time * 26) % (W + 120)) - 60;
    const by = H * (0.13 + (i % 3) * 0.045) + Math.sin(time * 2 + i) * 5;
    const flap = Math.sin(time * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap);
    ctx.stroke();
  }

  // Three mesa layers, nearer = darker and faster.
  const layers = [
    { par: 30, base: horizon, hgt: 120, color: '#8e3a5c', seed: 3 },
    { par: 62, base: horizon + 6, hgt: 88, color: '#6e2a4a', seed: 7 },
    { par: 120, base: horizon + 14, hgt: 56, color: '#4c1d3d', seed: 11 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, layer.base);
    const step = 150;
    const off = ((skyX * layer.par) % step + step) % step;
    for (let x = -step; x <= W + step; x += step) {
      const i = Math.round((x + skyX * layer.par) / step);
      const hgt = layer.hgt * (0.45 + 0.55 * Math.abs(Math.sin(i * 2.39 + layer.seed)));
      const px = x - off;
      ctx.lineTo(px, layer.base - hgt);
      ctx.lineTo(px + step * 0.62, layer.base - hgt);
      ctx.lineTo(px + step * 0.82, layer.base - hgt * 0.4);
      ctx.lineTo(px + step, layer.base - hgt * 0.4);
    }
    ctx.lineTo(W, layer.base);
    ctx.closePath(); ctx.fill();
  }

  // Sand floor under everything; road bands paint over it.
  const sand = ctx.createLinearGradient(0, horizon, 0, H);
  sand.addColorStop(0, '#e8b06a');
  sand.addColorStop(0.4, '#dda055');
  sand.addColorStop(1, '#c98436');
  ctx.fillStyle = sand;
  ctx.fillRect(0, horizon, W, H - horizon);
}

// ------------------------------------------------------------------- road
function project(p, cameraX, cameraY, cameraZ, W, H) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + (p.screen.scale * p.camera.x * W) / 2);
  p.screen.y = Math.round(H / 2 - (p.screen.scale * p.camera.y * H) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * W) / 2);
}

function renderSegment(ctx, W, x1, y1, w1, x2, y2, w2, seg) {
  const alt = seg.color === 0;
  // Sand shoulder band.
  ctx.fillStyle = alt ? '#e3a95c' : '#d99c4c';
  ctx.fillRect(0, y2, W, y1 - y2);
  const r1 = w1 / 7, r2 = w2 / 7;
  const l1 = w1 / 42, l2 = w2 / 42;
  // Rumble strips.
  poly(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, alt ? '#d64550' : '#f4f1de');
  poly(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, alt ? '#d64550' : '#f4f1de');
  // Asphalt with a warm sunset tint.
  poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, alt ? '#4b4257' : '#443c50');
  // Edge lines.
  poly(ctx, x1 - w1 + l1 * 2, y1, x1 - w1 + l1 * 3.4, y1, x2 - w2 + l2 * 3.4, y2, x2 - w2 + l2 * 2, y2, 'rgba(255,240,200,0.85)');
  poly(ctx, x1 + w1 - l1 * 3.4, y1, x1 + w1 - l1 * 2, y1, x2 + w2 - l2 * 2, y2, x2 + w2 - l2 * 3.4, y2, 'rgba(255,240,200,0.85)');
  // Lane dashes.
  if (alt) {
    for (const lane of [-1 / 3, 1 / 3]) {
      poly(ctx,
        x1 + lane * w1 - l1, y1, x1 + lane * w1 + l1, y1,
        x2 + lane * w2 + l2, y2, x2 + lane * w2 - l2, y2, 'rgba(255,214,140,0.75)');
    }
  }
  // Start / finish checkers.
  if (seg.index === 0 || seg.index === 1) {
    const rows = 2, cols = 10;
    for (let r = 0; r < rows; r++) {
      const ya = lerp(y1, y2, r / rows), yb = lerp(y1, y2, (r + 1) / rows);
      const xa = lerp(x1, x2, r / rows), xb = lerp(x1, x2, (r + 1) / rows);
      const wa = lerp(w1, w2, r / rows), wb = lerp(w1, w2, (r + 1) / rows);
      for (let c = 0; c < cols; c++) {
        if ((r + c + seg.index) % 2) continue;
        const f0 = -1 + (2 * c) / cols, f1 = -1 + (2 * (c + 1)) / cols;
        poly(ctx, xa + f0 * wa, ya, xa + f1 * wa, ya, xb + f1 * wb, yb, xb + f0 * wb, yb, '#f8f4e8');
      }
    }
  }
  // Boost pads: glowing chevrons.
  for (const pad of seg.pads) {
    const pw1 = w1 * 0.42, pw2 = w2 * 0.42;
    const cx1 = x1 + pad.offset * w1, cx2 = x2 + pad.offset * w2;
    poly(ctx, cx1 - pw1, y1, cx1 + pw1, y1, cx2 + pw2, y2, cx2 - pw2, y2, 'rgba(64,224,255,0.5)');
    poly(ctx, cx1 - pw1 * 0.55, y1, cx1, lerp(y1, y2, 0.55), cx2, lerp(y1, y2, 0.55), cx1 + pw1 * 0.55, y1, 'rgba(190,250,255,0.9)');
  }
}

// ------------------------------------------------------------------- sprites
function drawDecor(ctx, kind, x, y, s, flip) {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  if (kind === 'cactus') {
    ctx.fillStyle = '#2d6a4f';
    const w = s * 0.16, h = s;
    rr(ctx, -w / 2, -h, w, h, w / 2); ctx.fill();
    rr(ctx, -w * 1.7, -h * 0.72, w * 0.75, h * 0.34, w * 0.35); ctx.fill();
    rr(ctx, -w * 1.7, -h * 0.72, w * 1.25, w * 0.7, w * 0.35); ctx.fill();
    rr(ctx, w * 0.95, -h * 0.58, w * 0.75, h * 0.28, w * 0.35); ctx.fill();
    rr(ctx, w * 0.45, -h * 0.58, w * 1.25, w * 0.7, w * 0.35); ctx.fill();
    ctx.fillStyle = '#40916c';
    rr(ctx, -w / 2, -h, w * 0.4, h, w / 4); ctx.fill();
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.arc(0, -h - s * 0.015, s * 0.045, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'rock') {
    ctx.fillStyle = '#9c6644';
    ctx.beginPath();
    ctx.moveTo(-s * 0.42, 0); ctx.lineTo(-s * 0.3, -s * 0.34); ctx.lineTo(-s * 0.02, -s * 0.48);
    ctx.lineTo(s * 0.3, -s * 0.3); ctx.lineTo(s * 0.44, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b07d4f';
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.34); ctx.lineTo(-s * 0.02, -s * 0.48); ctx.lineTo(s * 0.12, -s * 0.2);
    ctx.lineTo(-s * 0.12, -s * 0.14); ctx.closePath(); ctx.fill();
  } else if (kind === 'shrub') {
    ctx.strokeStyle = '#7f5539';
    ctx.lineWidth = Math.max(1.5, s * 0.03);
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(i * s * 0.06, -s * 0.18, i * s * 0.1, -s * (0.24 + (3 - Math.abs(i)) * 0.04));
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(169,132,103,0.75)';
    ctx.beginPath(); ctx.ellipse(0, -s * 0.26, s * 0.26, s * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'sign') {
    ctx.fillStyle = '#6f4e37';
    ctx.fillRect(-s * 0.035, -s * 0.72, s * 0.07, s * 0.72);
    ctx.fillStyle = '#bc6c25';
    rr(ctx, -s * 0.34, -s * 0.98, s * 0.68, s * 0.34, s * 0.05); ctx.fill();
    ctx.strokeStyle = '#fefae0'; ctx.lineWidth = Math.max(1.5, s * 0.028);
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, -s * 0.81); ctx.lineTo(s * 0.12, -s * 0.81);
    ctx.moveTo(s * 0.02, -s * 0.9); ctx.lineTo(s * 0.14, -s * 0.81); ctx.lineTo(s * 0.02, -s * 0.72);
    ctx.stroke();
  } else if (kind === 'bones') {
    ctx.strokeStyle = '#e2cfae';
    ctx.lineWidth = Math.max(2, s * 0.045);
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-s * 0.3 + i * s * 0.2, 0, s * (0.3 - Math.abs(i - 1.5) * 0.05), Math.PI, 0);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-s * 0.42, 0); ctx.lineTo(s * 0.42, 0); ctx.stroke();
  } else if (kind === 'barrel') {
    ctx.fillStyle = '#99582a';
    rr(ctx, -s * 0.2, -s * 0.52, s * 0.4, s * 0.52, s * 0.06); ctx.fill();
    ctx.fillStyle = '#6f4e37';
    ctx.fillRect(-s * 0.2, -s * 0.42, s * 0.4, s * 0.06);
    ctx.fillRect(-s * 0.2, -s * 0.16, s * 0.4, s * 0.06);
  } else if (kind === 'mesa') {
    ctx.fillStyle = '#a85751';
    ctx.beginPath();
    ctx.moveTo(-s * 0.9, 0); ctx.lineTo(-s * 0.55, -s * 0.62); ctx.lineTo(s * 0.5, -s * 0.62);
    ctx.lineTo(s * 0.9, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c1666b';
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.62); ctx.lineTo(s * 0.5, -s * 0.62);
    ctx.lineTo(s * 0.62, -s * 0.44); ctx.lineTo(-s * 0.42, -s * 0.44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,130,0.5)';
    ctx.fillRect(-s * 0.55, -s * 0.66, s * 1.05, s * 0.045);
  } else if (kind === 'arch') {
    ctx.strokeStyle = '#b5654d';
    ctx.lineWidth = s * 0.17;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.52, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,190,130,0.55)';
    ctx.lineWidth = s * 0.045;
    ctx.beginPath();
    ctx.arc(0, -s * 0.02, s * 0.6, Math.PI * 1.08, Math.PI * 1.75);
    ctx.stroke();
  }
  ctx.restore();
}

function drawItemBox(ctx, x, y, s, time, seedPhase) {
  const bob = Math.sin(time * 3.2 + seedPhase) * s * 0.09;
  const squash = 1 + Math.sin(time * 3.2 + seedPhase) * 0.06;
  ctx.save();
  ctx.translate(x, y - s * 0.55 + bob);
  ctx.scale(1, squash);
  ctx.fillStyle = 'rgba(43,16,53,0.3)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.58 - bob, s * 0.42, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#ffe29a'); grad.addColorStop(0.5, '#ffb703'); grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  rr(ctx, -s / 2, -s / 2, s, s, s * 0.16); ctx.fill();
  ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = Math.max(2, s * 0.06);
  rr(ctx, -s / 2 + s * 0.07, -s / 2 + s * 0.07, s * 0.86, s * 0.86, s * 0.12); ctx.stroke();
  shadowText(ctx, '?', 0, s * 0.03, s * 0.62, '#7c2d12');
  ctx.restore();
}

// Rear-view kart, hand-drawn: fat rear tyres, spoiler, driver, helmet, exhausts.
export function drawKart(ctx, x, y, w, racer, opts = {}) {
  const h = w * 0.66;
  const steer = opts.steer || 0;
  ctx.save();
  ctx.translate(x, y);
  if (opts.spinAngle) ctx.rotate(opts.spinAngle);
  ctx.rotate(steer * 0.05 + (opts.drift || 0) * 0.16);
  // Shadow.
  ctx.fillStyle = 'rgba(43,16,53,0.38)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Exhaust flames.
  if (opts.boost) {
    for (const fx of [-0.17, 0.17]) {
      const fl = w * (0.3 + Math.random() * 0.16);
      const grad = ctx.createLinearGradient(0, -h * 0.16, 0, -h * 0.16 + fl);
      grad.addColorStop(0, 'rgba(140,240,255,0.95)');
      grad.addColorStop(0.45, 'rgba(255,170,60,0.9)');
      grad.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx * w - w * 0.055, -h * 0.17);
      ctx.lineTo(fx * w, -h * 0.17 + fl);
      ctx.lineTo(fx * w + w * 0.055, -h * 0.17);
      ctx.closePath(); ctx.fill();
    }
  }
  // Rear tyres.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#23232b';
    rr(ctx, side * w * 0.5 - w * 0.13, -h * 0.42, w * 0.26, h * 0.42, w * 0.07); ctx.fill();
    ctx.fillStyle = '#34343f';
    rr(ctx, side * w * 0.5 - w * 0.13, -h * 0.42, w * 0.09, h * 0.42, w * 0.05); ctx.fill();
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath(); ctx.arc(side * w * 0.5, -h * 0.2, w * 0.055, 0, Math.PI * 2); ctx.fill();
    // Front tyres peeking out.
    ctx.fillStyle = '#23232b';
    rr(ctx, side * w * 0.42 - w * 0.075, -h * 0.34, w * 0.15, h * 0.3, w * 0.05); ctx.fill();
  }
  // Body.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.72, 0, -h * 0.1);
  bodyGrad.addColorStop(0, racer.color);
  bodyGrad.addColorStop(1, racer.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.4, -h * 0.12);
  ctx.quadraticCurveTo(-w * 0.44, -h * 0.5, -w * 0.3, -h * 0.58);
  ctx.lineTo(w * 0.3, -h * 0.58);
  ctx.quadraticCurveTo(w * 0.44, -h * 0.5, w * 0.4, -h * 0.12);
  ctx.quadraticCurveTo(0, -h * 0.02, -w * 0.4, -h * 0.12);
  ctx.closePath(); ctx.fill();
  // Rear panel + number roundel.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, -w * 0.34, -h * 0.42, w * 0.68, h * 0.2, w * 0.05); ctx.fill();
  ctx.fillStyle = '#fff8e7';
  ctx.beginPath(); ctx.arc(0, -h * 0.32, w * 0.115, 0, Math.PI * 2); ctx.fill();
  text(ctx, String(racer.id + 1), 0, -h * 0.315, w * 0.15, racer.dark);
  // Exhaust pipes.
  ctx.fillStyle = '#8d99ae';
  for (const fx of [-0.17, 0.17]) { rr(ctx, fx * w - w * 0.045, -h * 0.22, w * 0.09, h * 0.1, w * 0.03); ctx.fill(); }
  // Spoiler.
  ctx.fillStyle = racer.dark;
  ctx.fillRect(-w * 0.3, -h * 0.66, w * 0.06, h * 0.14);
  ctx.fillRect(w * 0.24, -h * 0.66, w * 0.06, h * 0.14);
  const spoilGrad = ctx.createLinearGradient(0, -h * 0.78, 0, -h * 0.62);
  spoilGrad.addColorStop(0, racer.color); spoilGrad.addColorStop(1, racer.dark);
  ctx.fillStyle = spoilGrad;
  rr(ctx, -w * 0.46, -h * 0.79, w * 0.92, h * 0.13, w * 0.04); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.46, -h * 0.79, w * 0.92, h * 0.035);
  // Driver torso + arms to the wheel.
  ctx.fillStyle = racer.dark;
  rr(ctx, -w * 0.17, -h * 0.78, w * 0.34, h * 0.3, w * 0.1); ctx.fill();
  ctx.strokeStyle = racer.dark;
  ctx.lineWidth = w * 0.075; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.15, -h * 0.7);
    ctx.quadraticCurveTo(side * w * 0.3, -h * 0.62, side * w * 0.24, -h * 0.52);
    ctx.stroke();
  }
  // Helmet with stripe and visor hint.
  const helmGrad = ctx.createRadialGradient(-w * 0.05, -h * 0.98, w * 0.03, 0, -h * 0.9, w * 0.2);
  helmGrad.addColorStop(0, '#ffffff');
  helmGrad.addColorStop(0.25, racer.helmet);
  helmGrad.addColorStop(1, racer.dark);
  ctx.fillStyle = helmGrad;
  ctx.beginPath(); ctx.arc(steer * w * 0.03, -h * 0.9, w * 0.165, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.color;
  ctx.beginPath();
  ctx.ellipse(steer * w * 0.03, -h * 0.99, w * 0.055, w * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(steer * w * 0.03 - w * 0.06, -h * 0.97, w * 0.035, 0, Math.PI * 2); ctx.fill();
  // Bubble shield.
  if (opts.shield) {
    const pulse = 1 + Math.sin((opts.time || 0) * 6) * 0.02;
    ctx.strokeStyle = 'rgba(120,220,255,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.016);
    ctx.fillStyle = 'rgba(120,220,255,0.14)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.44, w * 0.58 * pulse, h * 0.62 * pulse, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-w * 0.3, -h * 0.78, w * 0.13, h * 0.07, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Name plate for rivals.
  if (opts.name && w > 46) {
    const label = racer.name;
    ctx.font = `800 ${clamp(w * 0.13, 11, 19)}px Verdana, sans-serif`;
    const tw = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(43,16,53,0.62)';
    rr(ctx, x - tw / 2, y - h * 1.32, tw, clamp(w * 0.17, 16, 25), 7); ctx.fill();
    text(ctx, label, x, y - h * 1.32 + clamp(w * 0.085, 8, 12.5), clamp(w * 0.13, 11, 19), '#fff3cf');
  }
}

// ------------------------------------------------------------------- HUD
function drawMinimap(ctx, race, x, y, w, h) {
  ctx.fillStyle = 'rgba(43,16,53,0.55)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.5)'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  const pts = race.track.minimap;
  const pad = 16;
  const px = (p) => x + pad + p.x * (w - pad * 2);
  const py = (p) => y + pad + p.y * (h - pad * 2);
  ctx.strokeStyle = 'rgba(255,243,207,0.9)';
  ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(px(p), py(p)) : ctx.moveTo(px(p), py(p))));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(75,66,87,0.95)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(px(p), py(p)) : ctx.moveTo(px(p), py(p))));
  ctx.closePath(); ctx.stroke();
  // Start tick.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(pts[0]) - 5, py(pts[0]) - 2, 10, 4);
  for (const racer of race.racers) {
    const frac = (((racer.progress % race.track.length) + race.track.length) % race.track.length) / race.track.length;
    const p = pts[Math.floor(frac * pts.length) % pts.length];
    ctx.fillStyle = racer.color;
    ctx.strokeStyle = racer.player ? '#ffffff' : 'rgba(43,16,53,0.7)';
    ctx.lineWidth = racer.player ? 2.4 : 1.2;
    ctx.beginPath(); ctx.arc(px(p), py(p), racer.player ? 6 : 4.2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawTower(ctx, race, x, y) {
  const order = standings(race);
  const rowH = 27, w = 168;
  ctx.fillStyle = 'rgba(43,16,53,0.55)';
  rr(ctx, x, y, w, rowH * 8 + 12, 12); ctx.fill();
  order.forEach((racer, i) => {
    const ry = y + 6 + i * rowH;
    if (racer.player) {
      ctx.fillStyle = 'rgba(46,196,182,0.35)';
      rr(ctx, x + 4, ry, w - 8, rowH - 3, 7); ctx.fill();
    }
    text(ctx, String(i + 1), x + 18, ry + rowH / 2 - 1, 16, '#ffd68c');
    ctx.fillStyle = racer.color;
    rr(ctx, x + 32, ry + 5, 16, 14, 4); ctx.fill();
    text(ctx, racer.name, x + 56, ry + rowH / 2 - 1, 15, racer.player ? '#ffffff' : '#ffe9c9', 'left');
    if (racer.finished) text(ctx, 'FIN', x + w - 14, ry + rowH / 2 - 1, 12, '#8ef6a0', 'right');
  });
}

function drawItemSlot(ctx, race, x, y, time) {
  const p = race.player;
  const s = 92;
  ctx.fillStyle = 'rgba(43,16,53,0.6)';
  rr(ctx, x, y, s, s, 16); ctx.fill();
  ctx.strokeStyle = p.item ? ITEMS[p.item].color : 'rgba(255,214,140,0.45)';
  ctx.lineWidth = 3;
  rr(ctx, x, y, s, s, 16); ctx.stroke();
  if (p.item) {
    const item = ITEMS[p.item];
    const bob = Math.sin(time * 4) * 3;
    ctx.fillStyle = item.color;
    ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2 - 8 + bob, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(x + s / 2 - 9, y + s / 2 - 18 + bob, 10, 0, Math.PI * 2); ctx.fill();
    shadowText(ctx, item.glyph, x + s / 2, y + s / 2 - 6 + bob, 34, '#ffffff');
    const short = { turbo: 'TURBO', shield: 'SHIELD', oil: 'OIL SLICK', devil: 'DEVIL' }[p.item];
    text(ctx, short, x + s / 2, y + s - 13, 12, '#ffe9c9');
  } else {
    text(ctx, '?', x + s / 2, y + s / 2 - 8, 40, 'rgba(255,233,201,0.4)');
    text(ctx, 'NO ITEM', x + s / 2, y + s - 13, 11.5, 'rgba(255,233,201,0.55)');
  }
  text(ctx, 'SPACE', x + s / 2, y - 14, 12, 'rgba(255,243,207,0.8)');
}

function drawSpeedo(ctx, race, x, y) {
  const kmh = Math.round((race.player.speed / 10600) * 148);
  ctx.fillStyle = 'rgba(43,16,53,0.6)';
  ctx.beginPath(); ctx.arc(x, y, 74, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 74, 0, Math.PI * 2); ctx.stroke();
  const frac = clamp(race.player.speed / (10600 * 1.32), 0, 1);
  ctx.strokeStyle = race.player.boost > 0 ? '#64e0ff' : '#ffb703';
  ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, 60, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
  ctx.stroke();
  shadowText(ctx, String(kmh), x, y - 8, 44, '#ffffff');
  text(ctx, 'km/h', x, y + 26, 15, '#ffd68c');
}

function drawDriftBar(ctx, race, x, y, w) {
  const charge = race.player.driftCharge;
  shadowText(ctx, 'DRIFT', x, y - 12, 12, 'rgba(255,243,207,0.95)', 'left', 800);
  ctx.fillStyle = 'rgba(43,16,53,0.6)';
  rr(ctx, x, y, w, 14, 7); ctx.fill();
  if (charge > 0.02) {
    const frac = clamp(charge / 2.4, 0, 1);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#64e0ff'); grad.addColorStop(0.6, '#ffb703'); grad.addColorStop(1, '#ff5d3a');
    ctx.fillStyle = grad;
    rr(ctx, x + 2, y + 2, (w - 4) * frac, 10, 5); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(x + w * (0.55 / 2.4), y + 2, 2, 10);
  ctx.fillRect(x + w * (1.7 / 2.4), y + 2, 2, 10);
}

// ------------------------------------------------------------------- screens
function drawButton(ctx, btn, hover, time) {
  const grad = ctx.createLinearGradient(0, btn.y, 0, btn.y + btn.h);
  if (hover) { grad.addColorStop(0, '#ffb703'); grad.addColorStop(1, '#fb8500'); }
  else { grad.addColorStop(0, '#e76f51'); grad.addColorStop(1, '#c94f5e'); }
  ctx.fillStyle = 'rgba(43,16,53,0.45)';
  rr(ctx, btn.x, btn.y + 5, btn.w, btn.h, 16); ctx.fill();
  ctx.fillStyle = grad;
  rr(ctx, btn.x, btn.y, btn.w, btn.h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,207,0.9)'; ctx.lineWidth = 2.5;
  rr(ctx, btn.x, btn.y, btn.w, btn.h, 16); ctx.stroke();
  shadowText(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, btn.h > 56 ? 27 : 23, '#fff8e7');
  void time;
}

function drawTitle(ctx, W, H, race, ui) {
  ctx.fillStyle = 'rgba(43,16,53,0.28)';
  ctx.fillRect(0, 0, W, H);
  // Logo.
  shadowText(ctx, 'SUNSPILL', W / 2, H * 0.185, 104, '#ffd68c');
  shadowText(ctx, 'GRAND PRIX', W / 2, H * 0.185 + 82, 62, '#fff3cf');
  text(ctx, 'Eight karts. Three laps. One canyon sunset.', W / 2, H * 0.185 + 138, 23, '#ffe9c9', 'center', 700);
  // Chequered ribbon under the logo.
  const rw = 520, rx = W / 2 - rw / 2, ry = H * 0.185 + 162;
  for (let i = 0; i < 26; i++) for (let r = 0; r < 2; r++) {
    ctx.fillStyle = (i + r) % 2 ? '#2b1055' : '#fff8e7';
    ctx.fillRect(rx + i * (rw / 26), ry + r * 11, rw / 26, 11);
  }
  for (const btn of menuButtons('title', W, H)) drawButton(ctx, btn, ui.hover === btn.id, ui.time);
  if (ui.best) {
    text(ctx, `Best finish: ${ordinal(ui.best.position)}  ·  Best lap ${formatTime(ui.best.bestLap)}`,
      W / 2, H * 0.60 + 162, 19, '#ffd68c', 'center', 700);
  }
  text(ctx, 'Arrow keys / WASD drive · SHIFT drift · SPACE item · P pause · M mute',
    W / 2, H - 34, 17, 'rgba(255,243,207,0.9)', 'center', 700);
  // Kart lineup along the bottom.
  race.racers.forEach((racer, i) => {
    const x = W * 0.08 + i * (W * 0.84 / 7);
    const bob = Math.sin(ui.time * 2.4 + i * 0.9) * 3;
    drawKart(ctx, x, H - 66 + bob, 104, racer, { steer: Math.sin(ui.time + i) * 0.4, time: ui.time });
  });
}

function drawHelp(ctx, W, H, ui) {
  ctx.fillStyle = 'rgba(43,16,53,0.72)';
  ctx.fillRect(0, 0, W, H);
  const pw = 860, ph = 560, px = W / 2 - pw / 2, py = H / 2 - ph / 2 - 24;
  ctx.fillStyle = 'rgba(58,24,72,0.96)';
  rr(ctx, px, py, pw, ph, 22); ctx.fill();
  ctx.strokeStyle = '#ffd68c'; ctx.lineWidth = 3;
  rr(ctx, px, py, pw, ph, 22); ctx.stroke();
  shadowText(ctx, 'HOW TO PLAY', W / 2, py + 52, 44, '#ffd68c');
  const lines = [
    ['GOAL', 'Start 8th on the grid. Beat seven rival karts over 3 laps of the Sunspill canyon loop and cross the line first.'],
    ['DRIVE', 'Arrow keys or WASD: steer, accelerate, brake. Touch buttons appear on small screens.'],
    ['DRIFT', 'Hold SHIFT while steering through a bend to charge the drift bar, then release for a boost burst. Longer drift, bigger burst.'],
    ['ITEMS', 'Smash the golden crates for a Turbo Canister, Bubble Shield, Oil Slick or a homing Dust Devil. SPACE to use. Trailing karts draw stronger items.'],
    ['SHORTCUTS', 'Glowing blue pads fling you forward. Sand is slow, rivals are solid, and the minimap (top right) shows the whole field.'],
    ['KEYS', 'P pause · R restart · M mute · ENTER confirm'],
  ];
  let ly = py + 116;
  for (const [head, body] of lines) {
    text(ctx, head, px + 44, ly, 19, '#ffb703', 'left');
    ctx.font = '600 18px Verdana, sans-serif';
    ctx.fillStyle = '#fff3cf'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    // Simple word wrap into the panel.
    const words = body.split(' ');
    let line = '', yy = ly;
    for (const word of words) {
      if (ctx.measureText(line + word).width > pw - 250) { ctx.fillText(line, px + 196, yy); line = ''; yy += 25; }
      line += word + ' ';
    }
    ctx.fillText(line, px + 196, yy);
    ly = yy + 44;
  }
  for (const btn of menuButtons('help', W, H)) drawButton(ctx, btn, ui.hover === btn.id, ui.time);
}

function drawPause(ctx, W, H, ui) {
  ctx.fillStyle = 'rgba(43,16,53,0.62)';
  ctx.fillRect(0, 0, W, H);
  shadowText(ctx, 'PAUSED', W / 2, H * 0.30, 64, '#ffd68c');
  for (const btn of menuButtons('pause', W, H)) drawButton(ctx, btn, ui.hover === btn.id, ui.time);
}

function drawResults(ctx, W, H, race, ui) {
  ctx.fillStyle = 'rgba(43,16,53,0.55)';
  ctx.fillRect(0, 0, W, H);
  const order = standings(race);
  const pos = positionOf(race, race.player);
  shadowText(ctx, pos === 1 ? 'YOU WIN THE SUNSPILL CUP!' : `FINISHED ${ordinal(pos).toUpperCase()}`, W / 2, 78, 52, pos === 1 ? '#ffe29a' : '#ffd68c');
  const pw = 760, px = W / 2 - pw / 2, py = 128;
  ctx.fillStyle = 'rgba(58,24,72,0.94)';
  rr(ctx, px, py, pw, 8 * 46 + 26, 20); ctx.fill();
  ctx.strokeStyle = '#ffd68c'; ctx.lineWidth = 3;
  rr(ctx, px, py, pw, 8 * 46 + 26, 20); ctx.stroke();
  order.forEach((racer, i) => {
    const ry = py + 13 + i * 46;
    if (racer.player) {
      ctx.fillStyle = 'rgba(46,196,182,0.32)';
      rr(ctx, px + 10, ry, pw - 20, 42, 10); ctx.fill();
    }
    text(ctx, ordinal(i + 1), px + 62, ry + 21, 24, i === 0 ? '#ffe29a' : '#ffd68c');
    drawKart(ctx, px + 138, ry + 40, 56, racer, { time: ui.time });
    text(ctx, racer.name, px + 196, ry + 21, 23, racer.player ? '#ffffff' : '#ffe9c9', 'left');
    const when = racer.finished ? formatTime(racer.finishTime)
      : `+${Math.max(0, (race.player.progress - racer.progress) / 9000).toFixed(1)}s`;
    text(ctx, when, px + pw - 44, ry + 21, 22, '#ffe9c9', 'right');
  });
  const p = race.player;
  const grade = gradeFor(pos, p.bestLap, race.track.length);
  const sy = py + 8 * 46 + 66;
  shadowText(ctx, `GRADE ${grade}`, W / 2 - 300, sy, 44, grade === 'S' ? '#ffe29a' : '#ffd68c');
  text(ctx, `Best lap ${formatTime(p.bestLap)}   ·   Top speed ${Math.round((p.topSpeed / 10600) * 148)} km/h   ·   Items used ${p.itemsUsed}`,
    W / 2 + 130, sy, 20, '#fff3cf', 'center', 700);
  for (const btn of menuButtons('results', W, H)) drawButton(ctx, btn, ui.hover === btn.id, ui.time);
}

// ------------------------------------------------------------------- main draw
export function draw(ctx, W, H, race, ui) {
  const { track, player } = race;
  drawSky(ctx, W, H, ui.skyX, ui.time);

  // Project the road. Camera work is lap-relative: total progress runs from
  // negative (the grid) past three laps, segment z lives inside one lap.
  const posInLap = ((player.progress % track.length) + track.length) % track.length;
  const baseSeg = segmentAt(track, posInLap);
  const basePct = (posInLap % SEG_LEN) / SEG_LEN;
  const playerSeg = segmentAt(track, posInLap + PLAYER_Z);
  const playerPct = ((posInLap + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.y1, playerSeg.y2, playerPct);
  let maxY = H;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  const N = track.count;
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % N];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2) * 0.82;
    seg.clip = maxY;
    const camZ = posInLap - (seg.looped ? track.length : 0);
    seg.p1 = seg.p1 || { world: {}, camera: {}, screen: {} };
    seg.p2 = seg.p2 || { world: {}, camera: {}, screen: {} };
    seg.p1.world = { x: 0, y: seg.y1, z: seg.z1 };
    seg.p2.world = { x: 0, y: seg.y2, z: seg.z2 };
    project(seg.p1, player.offset * ROAD_W - x, playerY + CAM_H, camZ, W, H);
    project(seg.p2, player.offset * ROAD_W - x - dx, playerY + CAM_H, camZ, W, H);
    x += dx;
    dx += seg.curve;
    seg.visible = !(seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY);
    if (seg.visible) {
      renderSegment(ctx, W, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
        seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg);
      if (seg.fog > 0.03) {
        ctx.fillStyle = `rgba(255,150,90,${seg.fog * 0.55})`;
        ctx.fillRect(0, seg.p2.screen.y, W, seg.p1.screen.y - seg.p2.screen.y);
      }
      maxY = seg.p1.screen.y;
    }
  }

  // Start gantry over the line.
  const gantrySeg = track.segments[3];
  if (gantrySeg.visible && gantrySeg.p1.camera.z > 0 && gantrySeg.p1.camera.z < DRAW_DIST * SEG_LEN) {
    const gx = gantrySeg.p1.screen.x, gy = gantrySeg.p1.screen.y, gw = gantrySeg.p1.screen.w;
    const postH = gw * 0.62;
    ctx.fillStyle = '#3a2450';
    ctx.fillRect(gx - gw * 1.18 - gw * 0.05, gy - postH, gw * 0.1, postH);
    ctx.fillRect(gx + gw * 1.18 - gw * 0.05, gy - postH, gw * 0.1, postH);
    const bannerH = Math.max(10, gw * 0.2);
    ctx.fillStyle = '#2b1055';
    rr(ctx, gx - gw * 1.24, gy - postH - bannerH * 0.4, gw * 2.48, bannerH, 6); ctx.fill();
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 ? '#fff8e7' : '#2b1055';
      ctx.fillRect(gx - gw * 1.24 + (i * gw * 2.48) / 24, gy - postH - bannerH * 0.4, (gw * 2.48) / 24, bannerH * 0.32);
    }
    if (gw > 90) shadowText(ctx, 'SUNSPILL GRAND PRIX', gx, gy - postH + bannerH * 0.28, clamp(gw * 0.13, 12, 40), '#ffd68c');
  }

  // Sprites, far to near.
  const sprites = [];
  const screenPos = (progress, offset) => {
    const seg = segmentAt(track, progress);
    if (!seg.p1 || seg.p1.camera.z <= 0) return null;
    const frac = ((((progress % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN);
    const sx = lerp(seg.p1.screen.x, seg.p2.screen.x, frac);
    const sy = lerp(seg.p1.screen.y, seg.p2.screen.y, frac);
    const sw = lerp(seg.p1.screen.w, seg.p2.screen.w, frac);
    return { x: sx + offset * sw, y: sy, w: sw, clip: seg.clip, fog: seg.fog };
  };
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % N];
    if (!seg.visible) continue;
    for (const decor of seg.decor) {
      const pos = screenPos(seg.z1 + SEG_LEN / 2, decor.offset);
      if (pos) sprites.push({ z: n, kind: 'decor', decor, pos });
    }
    for (const box of seg.boxes) {
      if (race.raceTime >= box.takenUntil) {
        const pos = screenPos(seg.z1 + SEG_LEN / 2, box.offset);
        if (pos) sprites.push({ z: n, kind: 'box', pos, phase: seg.index * 1.3 + box.offset });
      }
    }
  }
  for (const slick of race.slicks) {
    const rel = slick.progress - player.progress;
    if (rel > -400 && rel < DRAW_DIST * SEG_LEN) {
      const pos = screenPos(slick.progress, slick.offset);
      if (pos) sprites.push({ z: rel / SEG_LEN, kind: 'slick', pos });
    }
  }
  for (const devil of race.devils) {
    const rel = devil.progress - player.progress;
    if (rel > -400 && rel < DRAW_DIST * SEG_LEN) {
      const pos = screenPos(devil.progress, devil.offset);
      if (pos) sprites.push({ z: rel / SEG_LEN, kind: 'devil', pos });
    }
  }
  for (const racer of race.racers) {
    if (racer.player || ui.screen === 'title' || ui.screen === 'help') continue;
    const rel = racer.progress - player.progress;
    if (rel > -700 && rel < DRAW_DIST * SEG_LEN) {
      const pos = screenPos(racer.progress, racer.offset);
      if (pos) sprites.push({ z: rel / SEG_LEN, kind: 'kart', racer, pos });
    }
  }
  sprites.sort((a, b) => b.z - a.z);
  for (const spr of sprites) {
    const { pos } = spr;
    if (pos.y > pos.clip + 4 && spr.kind !== 'kart') continue;
    ctx.save();
    if (pos.clip < H) { ctx.beginPath(); ctx.rect(0, 0, W, pos.clip); ctx.clip(); }
    if (spr.kind === 'decor') {
      const s = pos.w * 0.85 * spr.decor.scale;
      if (s > 4 && spr.z >= 4 && s < 265) drawDecor(ctx, spr.decor.kind, pos.x, pos.y, s, spr.decor.flip);
    } else if (spr.kind === 'box') {
      const s = clamp(pos.w * 0.34, 6, 150);
      drawItemBox(ctx, pos.x, pos.y, s, ui.time, spr.phase);
    } else if (spr.kind === 'slick') {
      ctx.fillStyle = 'rgba(30,28,44,0.82)';
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y - pos.w * 0.02, pos.w * 0.3, pos.w * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(140,120,220,0.35)';
      ctx.beginPath();
      ctx.ellipse(pos.x - pos.w * 0.08, pos.y - pos.w * 0.045, pos.w * 0.13, pos.w * 0.03, -0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (spr.kind === 'devil') {
      const s = clamp(pos.w * 0.5, 10, 220);
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        const sway = Math.sin(ui.time * 9 + i * 1.4) * s * 0.12 * t;
        ctx.fillStyle = `rgba(233,196,106,${0.5 - t * 0.28})`;
        ctx.beginPath();
        ctx.ellipse(pos.x + sway, pos.y - t * s * 1.15, s * (0.34 - t * 0.16), s * 0.17, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (spr.kind === 'kart') {
      const kw = clamp(pos.w * 0.32, 8, 320);
      drawKart(ctx, pos.x, pos.y, kw, spr.racer, {
        steer: spr.racer.steerVis, drift: spr.racer.drifting,
        boost: spr.racer.boost > 0, shield: spr.racer.shield > 0,
        spinAngle: spr.racer.spin > 0 ? (1.15 - spr.racer.spin) * Math.PI * 2 : 0,
        name: true, time: ui.time,
      });
    }
    ctx.restore();
    if (pos.fog > 0.25 && spr.kind === 'decor') {
      ctx.fillStyle = `rgba(255,150,90,${(pos.fog - 0.25) * 0.35})`;
      ctx.fillRect(pos.x - pos.w, pos.y - pos.w * 1.4, pos.w * 2, pos.w * 1.4);
    }
  }

  // Player kart, big and centre-bottom (not on title/help: the lineup is there).
  if (ui.screen !== 'title' && ui.screen !== 'help') {
  const speedPct = player.speed / 10600;
  const bounce = Math.sin(ui.time * 31) * speedPct * 2.2 + (Math.abs(player.offset) > 1 ? Math.sin(ui.time * 47) * 4 : 0);
  const playerX = W / 2 + player.steerVis * 36 - player.drifting * 26;
  const playerY2 = H - 26 + bounce;
  drawKart(ctx, playerX, playerY2, 348, player, {
    steer: player.steerVis, drift: player.drifting,
    boost: player.boost > 0, shield: player.shield > 0,
    spinAngle: player.spin > 0 ? (1.15 - player.spin) * Math.PI * 2 : 0,
    time: ui.time,
  });
  }

  // Particles (dust, drift smoke, confetti) over the world, under the HUD.
  for (const p of ui.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a * (p.alpha ?? 0.7);
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Speed streaks while boosting.
  if (player.boost > 0 && ui.screen === 'race') {
    ctx.strokeStyle = 'rgba(190,250,255,0.5)';
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + ui.time * 0.7;
      const r0 = 300 + ((ui.time * 900 + i * 137) % 260);
      const cx = W / 2 + Math.cos(ang) * r0 * 1.25;
      const cy = H / 2 + Math.sin(ang) * r0 * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * 54, cy + Math.sin(ang) * 30);
      ctx.stroke();
    }
  }

  if (ui.screen === 'title' || ui.screen === 'help') {
    drawTowerlessHud(ctx, W, H, race, ui);
    if (ui.screen === 'title') drawTitle(ctx, W, H, race, ui);
    else drawHelp(ctx, W, H, ui);
    return;
  }

  // Race HUD (results screen replaces it).
  if (ui.screen !== 'results') {
  drawTower(ctx, race, 22, 22);
  drawMinimap(ctx, race, W - 252, 22, 230, 178);
  const pos = positionOf(race, player);
  shadowText(ctx, ordinal(pos), 118, H - 218, 74, '#ffffff');
  text(ctx, `of 8`, 118, H - 174, 20, '#ffd68c', 'center', 700);
  // Lap + clock, top centre.
  ctx.fillStyle = 'rgba(43,16,53,0.55)';
  rr(ctx, W / 2 - 196, 20, 392, 76, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.5)'; ctx.lineWidth = 2;
  rr(ctx, W / 2 - 196, 20, 392, 76, 16); ctx.stroke();
  shadowText(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, W / 2 - 96, 58, 34, player.lap >= TOTAL_LAPS ? '#ffe29a' : '#ffffff');
  text(ctx, formatTime(race.raceTime), W / 2 + 92, 48, 30, '#fff3cf', 'center', 800);
  text(ctx, player.bestLap ? `best ${formatTime(player.bestLap)}` : 'best --:--.-', W / 2 + 92, 76, 16, '#ffd68c', 'center', 700);
  drawItemSlot(ctx, race, 34, H - 132, ui.time);
  drawDriftBar(ctx, race, 146, H - 58, 210);
  drawSpeedo(ctx, race, W - 104, H - 104);
  }

  if (ui.toast && ui.toast.until > ui.time) {
    const a = clamp((ui.toast.until - ui.time) / 0.4, 0, 1);
    ctx.globalAlpha = a;
    shadowText(ctx, ui.toast.text, W / 2, 148, 40, ui.toast.color || '#ffe29a');
    ctx.globalAlpha = 1;
  }
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown - 0.6);
    const label = race.countdown > 0.6 ? String(clamp(n, 1, 3)) : 'GO!';
    const frac = 1 - ((race.countdown - 0.6) % 1);
    ctx.save();
    ctx.translate(W / 2, H * 0.38);
    const scale = 1 + (1 - frac) * 0.35;
    ctx.scale(scale, scale);
    shadowText(ctx, label, 0, 0, label === 'GO!' ? 120 : 150, label === 'GO!' ? '#8ef6a0' : '#ffd68c');
    ctx.restore();
    ctx.fillStyle = 'rgba(43,16,53,0.62)';
    rr(ctx, W / 2 - 372, H * 0.38 + 92, 744, 42, 21); ctx.fill();
    text(ctx, 'You start 8th — grab a crate, drift the bends, take the cup!',
      W / 2, H * 0.38 + 114, 22, '#fff3cf', 'center', 700);
    text(ctx, '↑ accelerate · ← → steer · SHIFT drift · SPACE item',
      W / 2, H - 22, 17, 'rgba(255,243,207,0.9)', 'center', 700);
  }
  if (ui.screen === 'pause') drawPause(ctx, W, H, ui);
  if (ui.screen === 'results') drawResults(ctx, W, H, race, ui);
  if (ui.touch) drawTouch(ctx, W, H, ui);
}

function drawTowerlessHud() { /* title/help keep the canyon clean */ }

function drawTouch(ctx, W, H, ui) {
  const btn = (x, y, r, label, active) => {
    ctx.fillStyle = active ? 'rgba(255,183,3,0.75)' : 'rgba(43,16,53,0.5)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,207,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    text(ctx, label, x, y, r * 0.52, '#fff8e7');
  };
  btn(84, H - 238, 46, '◀', ui.touch.left);
  btn(196, H - 238, 46, '▶', ui.touch.right);
  btn(W - 84, H - 300, 46, '▲', ui.touch.gas);
  btn(W - 196, H - 300, 46, '▼', ui.touch.brake);
  btn(W - 84, H - 408, 40, '★', ui.touch.item);
  btn(84, H - 350, 40, 'DRIFT', ui.touch.drift);
}
