// Sunspill Grand Prix — pure race logic. No DOM, no canvas: the whole simulation
// (track generation, kart physics, AI drivers, items, laps, standings) lives here
// so it can be unit-tested in Node and driven by an autopilot for screenshots.
// Everything is deterministic from the seed: same seed, same canyon, same race.

export const SEG_LEN = 200;            // world units per road segment
export const ROAD_W = 2200;            // half-width of the asphalt, world units
export const CAM_H = 1150;             // camera height above the road
export const CAM_DEPTH = 0.84;         // camera depth (focal factor)
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const DRAW_DIST = 170;          // segments drawn ahead
export const TOTAL_LAPS = 3;
export const MAX_SPEED = 10600;        // world units per second, flat out
export const OFFROAD_MAX = 3400;
export const ACCEL = 5200;
export const BRAKE = 11500;
export const DECEL = 2600;
export const CENTRIFUGAL = 0.31;

export const ITEMS = {
  turbo:  { id: 'turbo',  name: 'Turbo Canister', glyph: 'T', color: '#ff7847' },
  shield: { id: 'shield', name: 'Bubble Shield',  glyph: 'S', color: '#4cc9f0' },
  oil:    { id: 'oil',    name: 'Oil Slick',      glyph: 'O', color: '#3a3a4a' },
  devil:  { id: 'devil',  name: 'Dust Devil',     glyph: 'D', color: '#e9c46a' },
};

// Original field of eight. The player drives the teal kart from the back of the grid.
export const RACER_DEFS = [
  { name: 'VEGA',     color: '#e63946', dark: '#9d1c28', helmet: '#f1fa8c', skill: 0.985 },
  { name: 'PINTO',    color: '#f4a261', dark: '#b96a2e', helmet: '#264653', skill: 0.972 },
  { name: 'MARIGOLD', color: '#e9c46a', dark: '#b98f2e', helmet: '#7f4f24', skill: 0.965 },
  { name: 'DUSTY',    color: '#a7c957', dark: '#6a994e', helmet: '#386641', skill: 0.958 },
  { name: 'SOLANO',   color: '#bc6c25', dark: '#7f4f24', helmet: '#fefae0', skill: 0.950 },
  { name: 'BRIAR',    color: '#9b5de5', dark: '#5a189a', helmet: '#f15bb5', skill: 0.943 },
  { name: 'QUILL',    color: '#00bbf9', dark: '#0077b6', helmet: '#ffffff', skill: 0.936 },
  { name: 'YOU',      color: '#2ec4b6', dark: '#177e72', helmet: '#ffbf69', skill: 1.0, player: true },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
const overlap = (x1, w1, x2, w2, pct = 1) => {
  const half = pct / 2;
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half);
};

// ---------------------------------------------------------------- track build
// A closed loop of segments. Each segment: curve (lateral bend), y (height of its
// far edge), decorations, item boxes and boost pads pinned to it.
export function buildTrack(seed) {
  const rnd = mulberry32(seed * 7919 + 13);
  const segs = [];
  let y = 0;
  const lastY = () => (segs.length ? segs[segs.length - 1].y2 : 0);

  function addSeg(curve, y2) {
    const n = segs.length;
    segs.push({
      index: n, curve,
      y1: lastY(), y2,
      z1: n * SEG_LEN, z2: (n + 1) * SEG_LEN,
      decor: [], boxes: [], pads: [],
      color: Math.floor(n / 3) % 2,
    });
  }
  function addRoad(enter, hold, leave, curve, dy) {
    const startY = lastY();
    const endY = startY + dy * SEG_LEN;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSeg(easeInOut(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSeg(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSeg(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
  const straight = (n) => addRoad(n, n, n, 0, 0);
  const curveRoad = (n, c, dy = 0) => addRoad(n, n, n, c, dy);
  const hill = (n, dy) => addRoad(n, n, n, 0, dy);

  // The Sunspill loop: start straight under the gantry, sweepers, a climb to the
  // mesa rim, switchbacks down, a long final bend. Seed shuffles bend strengths.
  const j = (base, spread) => base + (rnd() * 2 - 1) * spread;
  straight(14);                                   // start / finish straight
  curveRoad(16, j(2.2, 0.4), 4);                  // gentle right opener
  straight(8);
  curveRoad(18, j(-3.4, 0.5), 10);                // left sweeper climbing
  curveRoad(14, j(4.6, 0.6), 14);                 // hard right up the mesa
  straight(10);
  hill(16, 18);                                   // crest
  curveRoad(20, j(-5.2, 0.6), -8);                // switchback left
  curveRoad(16, j(5.6, 0.6), -16);                // switchback right, dropping
  straight(12);
  curveRoad(18, j(-2.6, 0.4), -6);                // valley left
  hill(14, -10);                                  // dip
  curveRoad(22, j(3.8, 0.5), 6);                  // long final right
  straight(10);
  curveRoad(14, j(-4.4, 0.5), 0);                 // last left kink
  straight(16);                                   // run to the line

  // Close the loop vertically: ease the tail back to y=0 so the seam is smooth.
  const total = segs.length;
  const drift = segs[total - 1].y2;
  for (let i = 0; i < total; i++) {
    const t = i / total;
    segs[i].y1 -= drift * t;
    segs[i].y2 -= drift * ((i + 1) / total);
  }
  segs[total - 1].y2 = 0;

  // Decorations, item boxes, boost pads — seeded, sparse enough to read at speed.
  const decorKinds = ['cactus', 'cactus', 'rock', 'shrub', 'sign', 'bones', 'barrel'];
  for (const seg of segs) {
    if (seg.index > 6 && rnd() < 0.30) {
      const side = rnd() < 0.5 ? -1 : 1;
      seg.decor.push({ kind: decorKinds[Math.floor(rnd() * decorKinds.length)], offset: side * (1.7 + rnd() * 2.6), scale: 0.8 + rnd() * 0.9, flip: rnd() < 0.5 });
    }
    if (seg.index > 6 && rnd() < 0.10) {
      const side = rnd() < 0.5 ? -1 : 1;
      seg.decor.push({ kind: rnd() < 0.5 ? 'mesa' : 'arch', offset: side * (6 + rnd() * 7), scale: 1.6 + rnd() * 2.2, flip: rnd() < 0.5 });
    }
  }
  // Item box rows: three crates across the road, roughly every sixth of a lap.
  const boxRows = [0.10, 0.27, 0.44, 0.60, 0.77, 0.92];
  for (const f of boxRows) {
    const seg = segs[Math.floor(f * total) % total];
    for (const off of [-0.55, 0, 0.55]) seg.boxes.push({ offset: off, takenUntil: 0 });
  }
  // Boost pads on the exits of the big bends.
  for (const f of [0.20, 0.52, 0.85]) {
    const seg = segs[Math.floor(f * total) % total];
    seg.pads.push({ offset: (rnd() * 2 - 1) * 0.4 });
  }
  // Start gantry segment + sector checkpoints.
  const trackLength = total * SEG_LEN;
  return {
    segments: segs, length: trackLength, count: total,
    checkpoints: [trackLength / 3, (2 * trackLength) / 3],
    minimap: buildMinimap(segs),
  };
}

// Integrate heading from segment curves to get a closed-ish outline for the minimap.
function buildMinimap(segs) {
  const pts = [];
  let heading = 0, x = 0, y = 0;
  for (const seg of segs) {
    heading += seg.curve * 0.0038;
    x += Math.sin(heading) * 10;
    y -= Math.cos(heading) * 10;
    pts.push({ x, y });
  }
  // Distribute the closure error so the loop joins up.
  const ex = pts[pts.length - 1].x - pts[0].x, ey = pts[pts.length - 1].y - pts[0].y;
  pts.forEach((p, i) => { const t = i / pts.length; p.x -= ex * t; p.y -= ey * t; });
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
  return pts.map((p) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h }));
}

// ---------------------------------------------------------------- race state
export function createRace(seed = 7) {
  const track = buildTrack(seed);
  const rnd = mulberry32(seed * 104729 + 7);
  const racers = RACER_DEFS.map((def, i) => {
    // Grid: two columns, staggered rows behind the line; player starts 8th.
    const row = Math.floor(i / 2), col = i % 2;
    return {
      ...def, id: i,
      progress: -(row * SEG_LEN * 4.6) - 700,   // total distance travelled (can be < 0 on grid)
      offset: col === 0 ? -0.5 : 0.5,
      speed: 0, lap: 1, finished: false, finishTime: 0,
      item: null, itemTimer: 0, shield: 0, spin: 0, boost: 0, boostTier: 0,
      driftCharge: 0, drifting: 0, steerVis: 0,
      aiPhase: rnd() * Math.PI * 2, aiLine: (rnd() * 2 - 1) * 0.35,
      aiItemDelay: 2 + rnd() * 5, lapStart: 0, bestLap: 0, lastLap: 0,
      sector: 0, topSpeed: 0, itemsUsed: 0, bumps: 0, offroadTime: 0,
    };
  });
  return {
    seed, track, racers, player: racers[7],
    phase: 'countdown',           // countdown -> racing -> finished
    countdown: 3.6, time: 0, raceTime: 0,
    slicks: [], devils: [], events: [],
    finalLapAnnounced: false, winner: null,
    rng: rnd,
  };
}

export const segmentAt = (track, z) => {
  const n = track.count;
  const idx = ((Math.floor(z / SEG_LEN) % n) + n) % n;
  return track.segments[idx];
};
export const lapProgress = (race, racer) => {
  const L = race.track.length;
  return ((racer.progress % L) + L) % L;
};
export function standings(race) {
  return [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}
export const positionOf = (race, racer) => standings(race).indexOf(racer) + 1;

function rollItem(race, racer) {
  const pos = positionOf(race, racer);            // 1..8
  const r = race.rng();
  // Rubber-band the loot: leaders get defence, the tail gets teeth.
  if (pos <= 2) return r < 0.45 ? 'shield' : r < 0.8 ? 'oil' : 'turbo';
  if (pos <= 5) return r < 0.4 ? 'turbo' : r < 0.65 ? 'shield' : r < 0.85 ? 'oil' : 'devil';
  return r < 0.45 ? 'turbo' : r < 0.8 ? 'devil' : 'shield';
}

function emit(race, type, data = {}) { race.events.push({ type, ...data }); }

export function useItem(race, racer) {
  if (!racer.item || racer.spin > 0 || racer.finished) return false;
  const item = racer.item;
  racer.item = null; racer.itemsUsed++;
  if (item === 'turbo') { racer.boost = Math.max(racer.boost, 1.6); racer.boostTier = 2; }
  if (item === 'shield') racer.shield = 9;
  if (item === 'oil') race.slicks.push({ progress: racer.progress - 500, offset: racer.offset, owner: racer.id, age: 0 });
  if (item === 'devil') {
    const ahead = standings(race).filter((r) => r.progress > racer.progress && !r.finished);
    const target = ahead.length ? ahead[ahead.length - 1] : null;
    race.devils.push({ progress: racer.progress + 300, offset: racer.offset, owner: racer.id, target: target ? target.id : -1, age: 0 });
  }
  emit(race, 'item-use', { racer: racer.id, item });
  return true;
}

function hitRacer(race, racer, kind) {
  if (racer.finished) return;
  if (racer.shield > 0) {
    racer.shield = 0;
    emit(race, 'shield-block', { racer: racer.id, kind });
    return;
  }
  if (racer.spin > 0) return;
  racer.spin = 1.15;
  racer.speed *= 0.32;
  racer.driftCharge = 0;
  emit(race, 'spin', { racer: racer.id, kind });
}

// One fixed simulation step. input: {steer:-1..1, throttle:bool, brake:bool,
// drift:bool, item:bool} for the player; AI drivers decide for themselves.
export function stepRace(race, dt, input) {
  race.time += dt;
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) { race.phase = 'racing'; emit(race, 'go'); }
    return race;
  }
  if (race.phase === 'finished') return race;
  race.raceTime += dt;
  const { track } = race;
  const L = track.length;

  for (const racer of race.racers) {
    const isPlayer = !!racer.player;
    let steer = 0, throttle = false, brake = false, drift = false;
    if (racer.finished) {
      throttle = true; // victory lap cruise
    } else if (isPlayer) {
      steer = clamp(input.steer || 0, -1, 1);
      throttle = !!input.throttle; brake = !!input.brake; drift = !!input.drift;
      if (input.item) useItem(race, racer);
    } else {
      const ai = aiDrive(race, racer, dt);
      steer = ai.steer; throttle = ai.throttle; brake = ai.brake; drift = ai.drift;
      if (ai.item) useItem(race, racer);
    }

    const seg = segmentAt(track, racer.progress + PLAYER_Z);
    const speedPct = racer.speed / MAX_SPEED;
    const dx = dt * 2.1 * speedPct;               // lateral speed scales with pace
    const startOffset = racer.offset;

    // Steering + centrifugal push out of bends.
    racer.offset += steer * dx * (drift && racer.speed > MAX_SPEED * 0.45 ? 1.55 : 1);
    racer.offset -= dx * speedPct * seg.curve * CENTRIFUGAL * (drift ? 0.45 : 1);
    racer.steerVis = lerp(racer.steerVis, steer, Math.min(1, dt * 10));

    // Drift: hold drift through a bend to charge, release for a boost burst.
    const wasDrifting = racer.drifting;
    racer.drifting = drift && Math.abs(steer) > 0.25 && racer.speed > MAX_SPEED * 0.42 && racer.spin <= 0 ? Math.sign(steer) : 0;
    if (racer.drifting) {
      racer.driftCharge = Math.min(2.4, racer.driftCharge + dt * (0.7 + Math.abs(seg.curve) * 0.16));
    } else if (wasDrifting && racer.driftCharge > 0.55) {
      const tier = racer.driftCharge > 1.7 ? 2 : 1;
      racer.boost = Math.max(racer.boost, tier === 2 ? 1.25 : 0.7);
      racer.boostTier = tier;
      emit(race, 'drift-boost', { racer: racer.id, tier });
      racer.driftCharge = 0;
    } else if (!racer.drifting) {
      racer.driftCharge = Math.max(0, racer.driftCharge - dt * 2.2);
    }

    // Longitudinal physics.
    const offroad = Math.abs(racer.offset) > 1;
    if (offroad) racer.offroadTime += dt;
    let cap = offroad ? OFFROAD_MAX : MAX_SPEED * (isPlayer ? 1 : racer.skill);
    if (racer.boost > 0) { cap = MAX_SPEED * 1.32; racer.boost -= dt; }
    if (racer.spin > 0) { racer.spin -= dt; cap = Math.min(cap, 1500); }
    if (racer.shield > 0) racer.shield -= dt;
    if (throttle && racer.spin <= 0) racer.speed += ACCEL * dt * (racer.boost > 0 ? 1.7 : 1);
    else if (brake) racer.speed -= BRAKE * dt;
    else racer.speed -= DECEL * dt;
    if (racer.drifting) racer.speed -= 620 * dt;
    if (offroad && racer.speed > OFFROAD_MAX) racer.speed -= 6800 * dt;
    racer.speed = clamp(racer.speed, 0, cap);
    racer.topSpeed = Math.max(racer.topSpeed, racer.speed);
    racer.offset = clamp(racer.offset, -2.6, 2.6);

    const prevProgress = racer.progress;
    racer.progress += racer.speed * dt;

    // Kart-to-kart bumps: overlap in distance and lane shoves both apart.
    for (const other of race.racers) {
      if (other === racer) continue;
      const dz = other.progress - racer.progress;
      if (Math.abs(dz) < 340 && overlap(racer.offset, 0.62, other.offset, 0.62, 0.85)) {
        const push = (racer.offset <= other.offset ? -1 : 1) * dt * 1.5;
        racer.offset = clamp(racer.offset + push, -2.6, 2.6);
        if (dz > 0 && racer.speed > other.speed) {
          racer.speed = other.speed + (racer.speed - other.speed) * 0.45;
          racer.bumps++;
          if (isPlayer) emit(race, 'bump', { racer: racer.id, other: other.id });
        }
      }
    }

    // Item boxes and boost pads on the segment we are crossing.
    const here = segmentAt(track, racer.progress);
    for (const box of here.boxes) {
      if (race.raceTime >= box.takenUntil && overlap(racer.offset, 0.6, box.offset, 0.5, 0.9)) {
        box.takenUntil = race.raceTime + 6;
        if (!racer.item && !racer.finished) {
          racer.item = rollItem(race, racer);
          racer.itemTimer = 0;
          emit(race, 'item-pickup', { racer: racer.id, item: racer.item });
        }
      }
    }
    for (const pad of here.pads) {
      if (overlap(racer.offset, 0.6, pad.offset, 0.85, 0.9) && racer.boost <= 0.25) {
        racer.boost = Math.max(racer.boost, 0.9); racer.boostTier = 1;
        emit(race, 'pad', { racer: racer.id });
      }
    }

    // Oil slicks.
    for (const slick of race.slicks) {
      if (slick.owner !== racer.id && Math.abs(slick.progress - racer.progress) < 260 &&
          overlap(racer.offset, 0.55, slick.offset, 0.55, 0.8)) {
        hitRacer(race, racer, 'oil');
        slick.age = 999; // consumed
      }
    }

    // Lap / sector / finish bookkeeping (progress is total distance).
    const prevLapDist = prevProgress - (racer.lap - 1) * L;
    const lapDist = racer.progress - (racer.lap - 1) * L;
    if (!racer.finished) {
      for (let s = 0; s < 2; s++) {
        if (prevLapDist < track.checkpoints[s] && lapDist >= track.checkpoints[s]) {
          racer.sector = s + 1;
          if (isPlayer) emit(race, 'sector', { sector: s + 1, time: race.raceTime - racer.lapStart });
        }
      }
      if (lapDist >= L) {
        const lapTime = race.raceTime - racer.lapStart;
        racer.lastLap = lapTime;
        if (!racer.bestLap || lapTime < racer.bestLap) racer.bestLap = lapTime;
        racer.lapStart = race.raceTime;
        racer.sector = 0;
        if (racer.lap >= TOTAL_LAPS) {
          racer.finished = true;
          racer.finishTime = race.raceTime;
          if (!race.winner) race.winner = racer;
          emit(race, 'finish', { racer: racer.id, position: positionOf(race, racer) });
          if (isPlayer) race.phase = 'finished';
        } else {
          racer.lap++;
          if (isPlayer) {
            emit(race, 'lap', { lap: racer.lap, lapTime });
            if (racer.lap === TOTAL_LAPS && !race.finalLapAnnounced) {
              race.finalLapAnnounced = true;
              emit(race, 'final-lap');
            }
          }
        }
      }
    }
    void startOffset;
  }

  // Dust devils hunt the kart ahead of whoever loosed them.
  for (const devil of race.devils) {
    devil.age += dt;
    const target = race.racers[devil.target];
    devil.progress += (MAX_SPEED * 1.18) * dt;
    if (target && !target.finished) {
      devil.offset = lerp(devil.offset, target.offset, Math.min(1, dt * 2.4));
      if (devil.progress >= target.progress - 120) {
        hitRacer(race, target, 'devil');
        devil.age = 999;
      }
    }
    if (devil.age > 9) devil.age = 999;
  }
  race.slicks = race.slicks.filter((s) => (s.age += dt) < 26);
  race.devils = race.devils.filter((d) => d.age < 900);
  return race;
}

// AI driver: follow a racing line that leans into bends, brake for the sharp
// ones, drift the medium ones, spend items after a human-ish delay, and keep a
// polite distance from the kart directly ahead.
function aiDrive(race, racer, dt) {
  const { track } = race;
  const look = segmentAt(track, racer.progress + PLAYER_Z + racer.speed * 0.55);
  const here = segmentAt(track, racer.progress + PLAYER_Z);
  const wobble = Math.sin(race.raceTime * 0.35 + racer.aiPhase) * 0.16;
  let target = clamp(-look.curve * 0.085 + racer.aiLine + wobble, -0.78, 0.78);

  // Overtake: if someone is just ahead in our lane, pick the emptier side.
  let blocked = false;
  for (const other of race.racers) {
    if (other === racer) continue;
    const dz = other.progress - racer.progress;
    if (dz > 0 && dz < 1500 && Math.abs(other.offset - racer.offset) < 0.55) {
      target = clamp(other.offset + (racer.offset <= other.offset ? -0.85 : 0.85), -0.85, 0.85);
      blocked = dz < 620;
    }
  }
  // Dodge oil we can see.
  for (const slick of race.slicks) {
    const dz = slick.progress - racer.progress;
    if (slick.owner !== racer.id && dz > 0 && dz < 1700 && Math.abs(slick.offset - racer.offset) < 0.6) {
      target = clamp(slick.offset + (racer.offset <= slick.offset ? -0.9 : 0.9), -0.9, 0.9);
    }
  }

  const steer = clamp((target - racer.offset) * 2.6, -1, 1);
  const bend = Math.max(Math.abs(here.curve), Math.abs(look.curve));
  const cornerCap = MAX_SPEED * clamp(1.06 - bend * 0.075, 0.52, 1);
  const brake = racer.speed > cornerCap * 1.04 || (blocked && racer.speed > MAX_SPEED * 0.8);
  const drift = bend > 2.6 && bend < 5.4 && racer.speed > MAX_SPEED * 0.55 && Math.abs(steer) > 0.3;

  let item = false;
  if (racer.item) {
    racer.itemTimer += dt;
    if (racer.itemTimer > racer.aiItemDelay) {
      const pos = positionOf(race, racer);
      item = racer.item === 'shield' || racer.item === 'oil' ||
        (racer.item === 'turbo' && bend < 2.4) ||
        (racer.item === 'devil' && pos > 1);
      if (item) { racer.aiItemDelay = 2.5 + race.rng() * 5; racer.itemTimer = 0; }
    }
  }
  return { steer, throttle: !brake, brake, drift, item };
}

// Autopilot for the player kart — used for screenshot staging and logic tests.
// Same instincts as the AI, tuned a touch braver so staged shots look alive.
export function autopilotInput(race) {
  const p = race.player;
  const { track } = race;
  const look = segmentAt(track, p.progress + PLAYER_Z + p.speed * 0.6);
  const here = segmentAt(track, p.progress + PLAYER_Z);
  let target = clamp(-look.curve * 0.09, -0.8, 0.8);
  for (const other of race.racers) {
    if (other === p) continue;
    const dz = other.progress - p.progress;
    if (dz > 0 && dz < 1700 && Math.abs(other.offset - p.offset) < 0.6) {
      target = clamp(other.offset + (p.offset <= other.offset ? -0.9 : 0.9), -0.9, 0.9);
    }
  }
  for (const slick of race.slicks) {
    const dz = slick.progress - p.progress;
    if (slick.owner !== p.id && dz > 0 && dz < 1800 && Math.abs(slick.offset - p.offset) < 0.65) {
      target = clamp(slick.offset + (p.offset <= slick.offset ? -0.95 : 0.95), -0.95, 0.95);
    }
  }
  // Aim at the nearest item box when empty-handed.
  if (!p.item) {
    for (let n = 4; n < 60; n++) {
      const seg = segmentAt(track, p.progress + n * SEG_LEN);
      const box = seg.boxes.find((b) => race.raceTime >= b.takenUntil);
      if (box) { target = clamp(box.offset, -0.8, 0.8); break; }
    }
  }
  const bend = Math.max(Math.abs(here.curve), Math.abs(look.curve));
  const cornerCap = MAX_SPEED * clamp(1.08 - bend * 0.072, 0.55, 1);
  return {
    steer: clamp((target - p.offset) * 2.8, -1, 1),
    throttle: p.speed <= cornerCap * 1.05,
    brake: p.speed > cornerCap * 1.12,
    drift: bend > 2.8 && bend < 5.6 && p.speed > MAX_SPEED * 0.58,
    item: !!p.item && bend < 3.2 && p.speed > MAX_SPEED * 0.5,
  };
}

export function formatTime(t) {
  if (!t || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}
export function gradeFor(position, bestLap, trackLength) {
  // S for a win with a scorching best lap, scaling down the field.
  const par = trackLength / (MAX_SPEED * 0.86);
  if (position === 1 && bestLap && bestLap < par * 1.04) return 'S';
  if (position <= 2) return 'A';
  if (position <= 4) return 'B';
  if (position <= 6) return 'C';
  return 'D';
}
