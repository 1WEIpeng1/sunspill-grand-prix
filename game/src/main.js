// Sunspill Grand Prix — game flow, input, particles and screenshot staging.
// The simulation itself lives in engine.js; this file wires it to the browser.

import { createRace, stepRace, autopilotInput, positionOf, formatTime, segmentAt, SEG_LEN, TOTAL_LAPS } from './engine.js';
import { draw, menuButtons } from './render.js';
import { KartAudio } from './audio.js';

const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const shot = params.get('shot');

const audio = new KartAudio();
let best = null;
try { best = JSON.parse(localStorage.getItem('sunspill-best') || 'null'); } catch { best = null; }
let muted = false;
try { muted = localStorage.getItem('sunspill-muted') === '1'; } catch { muted = false; }
audio.setMuted(muted);

let race = createRace(seed);
const ui = {
  screen: 'title', time: 0, skyX: 0, hover: null, toast: null,
  particles: [], best, touch: null, staged: false,
};
const keys = {};
let itemQueued = false;
let lastCountShown = 4;

function newRace() {
  race = createRace(seed + Math.floor(Math.random() * 0)); // same canyon every run of a seed
  ui.particles = [];
  ui.toast = null;
  lastCountShown = 4;
}
function toast(text, color = '#ffe29a', secs = 2.2) {
  ui.toast = { text, color, until: ui.time + secs };
}
function spawnParticles(x, y, n, opts = {}) {
  for (let i = 0; i < n; i++) {
    ui.particles.push({
      x: x + (Math.random() - 0.5) * (opts.spreadX || 60),
      y: y + (Math.random() - 0.5) * (opts.spreadY || 14),
      vx: (Math.random() - 0.5) * (opts.vx || 90) + (opts.baseVx || 0),
      vy: -Math.random() * (opts.vy || 70) + (opts.baseVy || 0),
      life: 0, maxLife: 0.5 + Math.random() * (opts.life || 0.7),
      size: (opts.size || 9) * (0.6 + Math.random() * 0.8),
      color: Array.isArray(opts.color) ? opts.color[i % opts.color.length] : (opts.color || '#e8c39a'),
      kind: opts.kind || 'dust', alpha: opts.alpha ?? 0.55,
      rot: Math.random() * Math.PI,
    });
    const p = ui.particles[ui.particles.length - 1];
    p.life = p.maxLife;
  }
  if (ui.particles.length > 420) ui.particles.splice(0, ui.particles.length - 420);
}

function handleEvents() {
  for (const ev of race.events) {
    const p = race.player;
    if (ev.type === 'go') { audio.countBeep(true); toast('GO!', '#8ef6a0', 1.1); }
    if (ev.type === 'item-pickup' && ev.racer === p.id) { audio.pickup(); toast('ITEM!', '#ffe29a', 1.0); }
    if (ev.type === 'item-use' && ev.racer === p.id) {
      if (ev.item === 'turbo') audio.boost();
      if (ev.item === 'shield') audio.shieldUp();
      if (ev.item === 'devil') toast('DUST DEVIL LOOSED!', '#e9c46a', 1.4);
    }
    if (ev.type === 'drift-boost' && ev.racer === p.id) audio.boost();
    if (ev.type === 'pad' && ev.racer === p.id) audio.boost();
    if (ev.type === 'spin' && ev.racer === p.id) { audio.spin(); toast('SPUN OUT!', '#ff8fab', 1.6); }
    if (ev.type === 'shield-block' && ev.racer === p.id) { audio.shieldBlock(); toast('SHIELD BLOCKED IT!', '#8be9fd', 1.6); }
    if (ev.type === 'bump') audio.bump();
    if (ev.type === 'sector') toast(`Sector ${ev.sector} · ${formatTime(ev.time)}`, '#cdb4f6', 1.8);
    if (ev.type === 'lap') { audio.lap(); toast(`LAP ${ev.lap} — last ${formatTime(ev.lapTime)}`, '#ffe29a', 2.4); }
    if (ev.type === 'final-lap') { audio.finalLap(); toast('FINAL LAP!', '#ffe29a', 2.6); }
    if (ev.type === 'finish' && ev.racer === p.id) {
      const pos = positionOf(race, p);
      audio.fanfare(pos === 1);
      ui.screen = 'results';
      spawnParticles(W / 2, 190, 130, {
        kind: 'confetti', spreadX: 900, spreadY: 60, vx: 160, vy: 260, baseVy: 120,
        size: 13, life: 2.6, alpha: 0.95,
        color: ['#ffb703', '#e63946', '#2ec4b6', '#9b5de5', '#f4f1de'],
      });
      if (!best || pos < best.position || (pos === best.position && p.bestLap < best.bestLap)) {
        best = { position: pos, bestLap: p.bestLap };
        ui.best = best;
        try { localStorage.setItem('sunspill-best', JSON.stringify(best)); } catch { /* private mode */ }
      }
      statusEl.textContent = `Finished ${pos} of 8. Best lap ${formatTime(p.bestLap)}.`;
    }
  }
  race.events.length = 0;
}

function playerInput() {
  const t = ui.touch || {};
  return {
    steer: (keys.ArrowLeft || keys.KeyA || t.left ? -1 : 0) + (keys.ArrowRight || keys.KeyD || t.right ? 1 : 0),
    throttle: !!(keys.ArrowUp || keys.KeyW || t.gas),
    brake: !!(keys.ArrowDown || keys.KeyS || t.brake),
    drift: !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyX || t.drift),
    item: itemQueued,
  };
}

const STEP = 1 / 60;
function simulate(dt) {
  ui.time += dt;
  if (ui.screen === 'race' || ui.screen === 'results') {
    const input = ui.screen === 'results' ? autopilotInput(race) : playerInput();
    itemQueued = false;
    stepRace(race, dt, input);
    handleEvents();
    // Countdown beeps.
    if (race.phase === 'countdown') {
      const n = Math.ceil(race.countdown - 0.6);
      if (n >= 1 && n <= 3 && n !== lastCountShown) { lastCountShown = n; audio.countBeep(false); }
    }
    const p = race.player;
    ui.skyX += (race.track.segments[Math.floor(Math.max(0, p.progress) / 200) % race.track.count].curve) *
      (p.speed / 10600) * dt * 0.55;
    // Tyre smoke while drifting, dust off-road, roostertail at speed.
    if (p.drifting && race.phase === 'racing') {
      spawnParticles(W / 2 - p.drifting * 120, H - 52, 3, { color: '#f4f1de', size: 13, alpha: 0.5, vx: 130, vy: 46 });
    }
    if (Math.abs(p.offset) > 1 && p.speed > 2500) {
      spawnParticles(W / 2, H - 40, 3, { color: '#d99c4c', size: 15, alpha: 0.6, vx: 200, vy: 90 });
    }
    audio.updateEngine(p.speed / 10600, !!p.drifting, race.phase === 'racing');
  } else {
    audio.updateEngine(0, false, false);
    ui.skyX += dt * 0.12;
  }
  for (const part of ui.particles) {
    part.life -= dt;
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy += (part.kind === 'confetti' ? 240 : -26) * dt;
    if (part.kind === 'confetti') part.rot += dt * 6;
  }
  ui.particles = ui.particles.filter((part) => part.life > 0);
}

// ------------------------------------------------------------- staging
// ?shot=title|grid|race|results&seed=N renders a deterministic staged frame:
// the autopilot really drives the race, we just stop the clock at a good moment.
function stage(name) {
  ui.staged = true;
  newRace();
  if (name === 'title') {
    ui.screen = 'title';
    ui.time = 12.4;
    race.countdown = 3.4;
    return;
  }
  ui.screen = 'race';
  if (name === 'grid') {
    race.countdown = 2.45; // big "2" over the full grid
    ui.time = 1.2;
    return;
  }
  // Drive with the autopilot in fixed steps.
  let guard = 0;
  const step = () => { stepRace(race, STEP, autopilotInput(race)); race.events.length = 0; };
  while (race.phase === 'countdown' && guard++ < 600) step();
  if (name === 'race') {
    // Hunt for a lively frame: lap 2+, item in hand, a rival just ahead, at pace.
    let bestSnap = null;
    while (guard++ < 60 * 95 && race.phase === 'racing') {
      step();
      const p = race.player;
      const rivalAhead = race.racers.some((r) => !r.player && r.progress - p.progress > 600 && r.progress - p.progress < 3000);
      const posNow = positionOf(race, p);
      const score = (p.lap >= 2 ? 3 : 0) + (p.item ? 2 : 0) + (rivalAhead ? 2 : 0) +
        (p.speed > 8200 ? 1 : 0) + (positionOf(race, p) <= 4 ? 1 : 0);
      let bendAhead = 0;
      for (let n = 0; n < 14; n++) bendAhead = Math.max(bendAhead, Math.abs(segmentAt(race.track, p.progress + n * SEG_LEN).curve));
      if (race.raceTime > 7 && rivalAhead && bendAhead < 2.4 && posNow >= 2 && posNow <= 6 && p.item && p.speed > 7200) { bestSnap = score; break; }
      if (race.raceTime > 30 && score >= 6) { bestSnap = score; break; }
    }
    ui.time = race.raceTime + 4;
    toast(`LAP ${Math.min(race.player.lap, TOTAL_LAPS)} — ${positionOf(race, race.player)}${['th', 'st', 'nd', 'rd'][Math.min(positionOf(race, race.player), 4)] || 'th'} PLACE`, '#ffe29a', 99);
    spawnParticles(W / 2 - 130, H - 52, 16, { color: '#f4f1de', size: 13, alpha: 0.45, vx: 150, vy: 60 });
    spawnParticles(W / 2 + 130, H - 52, 10, { color: '#e8c39a', size: 12, alpha: 0.4, vx: 150, vy: 60 });
    return;
  }
  if (name === 'results') {
    while (guard++ < 60 * 240 && race.phase === 'racing') step();
    ui.screen = 'results';
    ui.time = race.raceTime + 4;
    spawnParticles(W / 2, 210, 110, {
      kind: 'confetti', spreadX: 880, spreadY: 90, vx: 140, vy: 200, baseVy: 90,
      size: 13, life: 2.4, alpha: 0.95,
      color: ['#ffb703', '#e63946', '#2ec4b6', '#9b5de5', '#f4f1de'],
    });
    for (const part of ui.particles) { part.x += part.vx * 0.5; part.y += Math.abs(part.vy) * 0.35; }
  }
}

// ------------------------------------------------------------- input
function activate(id) {
  audio.ensure();
  audio.click();
  if (id === 'race' || id === 'again' || id === 'restart') { newRace(); ui.screen = 'race'; statusEl.textContent = 'Race started. You are 8th on the grid.'; }
  if (id === 'help') ui.screen = 'help';
  if (id === 'back' || id === 'title' || id === 'quit') { newRace(); ui.screen = 'title'; }
  if (id === 'resume') ui.screen = 'race';
}
function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX);
  const cy = (ev.touches ? ev.touches[0].clientY : ev.clientY);
  return { x: ((cx - rect.left) / rect.width) * W, y: ((cy - rect.top) / rect.height) * H };
}
canvas.addEventListener('pointermove', (ev) => {
  const { x, y } = canvasPos(ev);
  ui.hover = null;
  for (const btn of menuButtons(ui.screen, W, H)) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) ui.hover = btn.id;
  }
});
canvas.addEventListener('pointerdown', (ev) => {
  audio.ensure();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  const { x, y } = canvasPos(ev);
  for (const btn of menuButtons(ui.screen, W, H)) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) { activate(btn.id); return; }
  }
  if (ev.pointerType === 'touch' && ui.screen === 'race') updateTouch(ev);
});
function updateTouch(ev) {
  const rect = canvas.getBoundingClientRect();
  const t = { left: false, right: false, gas: false, brake: false, item: false, drift: false };
  for (const touch of ev.touches) {
    const x = ((touch.clientX - rect.left) / rect.width) * W;
    const y = ((touch.clientY - rect.top) / rect.height) * H;
    const near = (bx, by, r) => Math.hypot(x - bx, y - by) < r + 26;
    if (near(84, H - 238, 46)) t.left = true;
    if (near(196, H - 238, 46)) t.right = true;
    if (near(W - 84, H - 300, 46)) t.gas = true;
    if (near(W - 196, H - 300, 46)) t.brake = true;
    if (near(W - 84, H - 408, 40)) { if (!ui.touch?.item) itemQueued = true; t.item = true; }
    if (near(84, H - 350, 40)) t.drift = true;
  }
  ui.touch = t;
}
canvas.addEventListener('touchstart', (ev) => { if (ui.screen === 'race') { ev.preventDefault(); updateTouch(ev); } }, { passive: false });
canvas.addEventListener('touchmove', (ev) => { if (ui.screen === 'race') { ev.preventDefault(); updateTouch(ev); } }, { passive: false });
canvas.addEventListener('touchend', (ev) => { if (ui.screen === 'race') updateTouch(ev); });

window.addEventListener('keydown', (ev) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
  if (ev.repeat) return;
  keys[ev.code] = true;
  audio.ensure();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  if (ev.code === 'Space' && ui.screen === 'race') itemQueued = true;
  if (ev.code === 'KeyM') {
    muted = !muted;
    audio.setMuted(muted);
    try { localStorage.setItem('sunspill-muted', muted ? '1' : '0'); } catch { /* ignore */ }
    toast(muted ? 'SOUND OFF' : 'SOUND ON', '#cdb4f6', 1.2);
  }
  if ((ev.code === 'KeyP' || ev.code === 'Escape') && ui.screen === 'race') ui.screen = 'pause';
  else if ((ev.code === 'KeyP' || ev.code === 'Escape') && ui.screen === 'pause') ui.screen = 'race';
  if (ev.code === 'KeyR' && (ui.screen === 'race' || ui.screen === 'pause' || ui.screen === 'results')) activate('restart');
  if (ev.code === 'Enter') {
    if (ui.screen === 'title') activate('race');
    else if (ui.screen === 'results') activate('again');
    else if (ui.screen === 'help') activate('back');
    else if (ui.screen === 'pause') activate('resume');
  }
});
window.addEventListener('keyup', (ev) => { keys[ev.code] = false; });

// ------------------------------------------------------------- boot / loop
function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

if (shot) stage(shot);
else statusEl.textContent = 'Sunspill Grand Prix title screen. Press Enter to race.';

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!ui.staged) {
    acc += dt;
    while (acc >= STEP) { simulate(STEP); acc -= STEP; }
  }
  draw(ctx, W, H, race, ui);
}
requestAnimationFrame(frame);
