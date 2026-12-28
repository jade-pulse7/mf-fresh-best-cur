// Northlight Curling — game state, match flow (4 ends, 8 stones a side, hammer), AI turn, sweeping, input wiring.
// ?scene=play | match | aim jump straight into a rendered moment; no scene opens on the title screen.
import { GEO, clamp, makeStone, stepWorld, aiShot } from './physics.js';
import { draw } from './render.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const scene = params.get('scene') || '';

const S = {
  phase: 'title', end: 1, maxEnds: 4,
  scores: { red: 0, blue: 0 }, hammer: 'red',
  order: [], throwIdx: 0,
  stones: [], lastStone: null, nextId: 1,
  aimAngle: 0, curl: -1, power: 0.5, chargeDir: 1, freezeCharge: false,
  sweep: { active: false, x: 0, y: 0, stoneId: -1 }, sweepAcc: 0,
  trail: [], message: '', messageT: 0,
  aiTimer: 0, endTimer: 0, endBanner: null, winner: null,
  time: 0, hold: false,
};

let lastHitSfx = 0;
let lastSweepSfx = 0;

// ---------- audio: small synthesised tones, no files ----------
let ac = null;
function audioInit() {
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch (e) {
    ac = null;
  }
}
function beep(type, f0, f1, gain, dur) {
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function sfx(kind) {
  if (!ac) return;
  try {
    if (kind === 'throw') beep('sine', 220, 110, 0.08, 0.22);
    else if (kind === 'hit') beep('triangle', 680 + Math.random() * 220, 420, 0.06, 0.12);
    else if (kind === 'score') {
      beep('sine', 520, 520, 0.07, 0.18);
      setTimeout(() => {
        try { beep('sine', 780, 780, 0.07, 0.25); } catch (e) { /* audio closed */ }
      }, 140);
    } else if (kind === 'sweep') beep('sine', 90, 120, 0.02, 0.15);
  } catch (e) { /* ignore audio errors */ }
}

// ---------- helpers ----------
function other(t) { return t === 'red' ? 'blue' : 'red'; }
function teamOfTurn() {
  return S.order && S.throwIdx < S.order.length ? S.order[S.throwIdx] : null;
}
function setMessage(t, dur = 3) {
  S.message = t;
  S.messageT = dur;
}
function resetTrail() { S.trail = []; }
function addTrail(x, y, life = 8, r = 15) {
  if (x < GEO.sheetX + 8 || x > GEO.sheetX + GEO.sheetW - 8 || y < GEO.sheetY + 8 || y > GEO.sheetY + GEO.sheetH - 8) return;
  S.trail.push({ x, y, life, max: life, r });
  if (S.trail.length > 560) S.trail.shift();
}
function seedTrail(x0, y0, x1, y1, bend, n, life) {
  const mx = (x0 + x1) / 2 + bend;
  const my = (y0 + y1) / 2;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    const x = a * x0 + b * mx + c * x1;
    const y = a * y0 + b * my + c * y1;
    addTrail(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 12, life, 13 + Math.random() * 6);
  }
}

// ---------- match flow ----------
function startMatch() {
  S.hold = false;
  S.scores = { red: 0, blue: 0 };
  S.end = 1;
  S.maxEnds = 4;
  S.hammer = 'blue';
  S.winner = null;
  S.endBanner = null;
  S.nextId = 1;
  S.stones = [];
  S.lastStone = null;
  S.freezeCharge = false;
  resetTrail();
  startEnd(true);
}

function startEnd(clear = true) {
  if (clear) {
    S.stones = [];
    S.lastStone = null;
    resetTrail();
  }
  S.order = [];
  const first = other(S.hammer);
  for (let i = 0; i < 8; i++) S.order.push(first, S.hammer);
  S.throwIdx = 0;
  S.phase = 'aim';
  S.aimAngle = 0;
  S.curl = -1;
  S.power = 0.5;
  S.chargeDir = 1;
  S.freezeCharge = false;
  S.sweep = { active: false, x: 0, y: 0, stoneId: -1 };
  S.sweepAcc = 0;
  S.endBanner = null;
  S.endTimer = 0;
  S.aiTimer = teamOfTurn() === 'blue' ? 1.0 : 0;
  if (teamOfTurn() === 'red') {
    setMessage('Your throw — move the mouse to aim, hold click or SPACE to charge, release to throw', 6);
  } else {
    setMessage('Cobalt Owls are lining up their throw…', 3);
  }
}

function launch() {
  const team = teamOfTurn();
  if (!team) return;
  if (S.phase !== 'charging' && S.phase !== 'aim') return;
  const speed = GEO.minSpeed + S.power * (GEO.maxSpeed - GEO.minSpeed);
  const st = makeStone(S.nextId++, team, GEO.cx, GEO.deliveryY);
  st.vx = Math.sin(S.aimAngle) * speed;
  st.vy = Math.cos(S.aimAngle) * speed;
  st.curl = S.curl;
  S.stones.push(st);
  S.lastStone = st;
  S.throwIdx++;
  S.phase = 'sliding';
  S.sweep = { active: false, x: 0, y: 0, stoneId: -1 };
  S.sweepAcc = 0;
  sfx('throw');
  if (team === 'red') {
    setMessage('Sweep! Hold click near the stone or hold SPACE — it runs further and straighter', 5);
  } else {
    setMessage('Cobalt Owls sweep their stone down the sheet…', 3);
  }
}

function aiThrow() {
  const shot = aiShot(S.stones);
  S.aimAngle = shot.angle;
  S.curl = shot.curl;
  S.power = shot.power;
  S.phase = 'charging';
  launch();
}

function settle() {
  let hogged = 0;
  S.stones = S.stones.filter((st) => {
    if (!st.alive) return false;
    if (st.y < GEO.hogFar) { hogged++; return false; }
    return true;
  });
  S.lastStone = null;
  S.sweep = { active: false, x: 0, y: 0, stoneId: -1 };
  if (hogged > 0) setMessage(`${hogged === 1 ? 'Stone' : 'Stones'} hogged — removed from play`, 3);
  if (S.throwIdx >= S.order.length) {
    scoreEnd();
  } else {
    S.phase = 'aim';
    S.power = 0.5;
    S.chargeDir = 1;
    S.aimAngle *= 0.6;
    S.aiTimer = teamOfTurn() === 'blue' ? 1.1 : 0;
    if (teamOfTurn() === 'red' && hogged === 0) {
      setMessage('Your throw — aim with the mouse, hold click or SPACE to charge', 4);
    }
  }
}

function scoreEnd() {
  const hx = GEO.cx;
  const hy = GEO.houseY;
  const dist = (st) => Math.hypot(st.x - hx, st.y - hy);
  const inHouse = S.stones.filter((st) => st.alive && dist(st) <= GEO.r12 + 6);
  let banner;
  if (inHouse.length === 0) {
    banner = { team: null, count: 0 };
    setMessage(`Blank end — hammer stays with ${S.hammer === 'red' ? 'Crimson Foxes' : 'Cobalt Owls'}`, 4);
  } else {
    inHouse.sort((a, b) => dist(a) - dist(b));
    const team = inHouse[0].team;
    const opp = inHouse.find((st) => st.team !== team);
    const oppDist = opp ? dist(opp) : Infinity;
    const count = inHouse.filter((st) => st.team === team && dist(st) < oppDist).length;
    S.scores[team] += count;
    S.hammer = other(team);
    banner = { team, count };
    setMessage(`${team === 'red' ? 'Crimson Foxes' : 'Cobalt Owls'} score ${count}!`, 4);
    sfx('score');
  }
  S.endBanner = banner;
  S.phase = 'endbreak';
  S.endTimer = 2.8;
}

function afterEnd() {
  S.endBanner = null;
  if (S.end >= S.maxEnds) {
    S.phase = 'matchover';
    S.winner = S.scores.red === S.scores.blue ? 'draw' : (S.scores.red > S.scores.blue ? 'red' : 'blue');
  } else {
    S.end++;
    startEnd(true);
  }
}

function currentSweep(team) {
  const none = { active: false, x: 0, y: 0, stoneId: -1 };
  const st = S.lastStone;
  if (S.phase !== 'sliding' || !st) return none;
  if (team === 'blue') {
    const sp = Math.hypot(st.vx, st.vy);
    const near = Math.hypot(st.x - GEO.cx, st.y - GEO.houseY) < 380;
    if (sp > 20 && sp < 400 && near) return { active: true, x: st.x, y: st.y, stoneId: st.id };
    return none;
  }
  if (!input.down && !input.space) return none;
  const x = input.down ? input.pointer.x : st.x;
  const y = input.down ? input.pointer.y : st.y;
  if (Math.hypot(st.x - x, st.y - y) > 115) return none;
  return { active: true, x, y, stoneId: st.id };
}

function updateAimFromPointer(p) {
  const nx = clamp((p.x - GEO.cx) / 220, -1, 1);
  S.aimAngle = nx * GEO.maxAngle;
  S.curl = S.aimAngle >= 0 ? -1 : 1;
}

// ---------- input ----------
const input = createInput(canvas, {
  onMove(p) {
    if ((S.phase === 'aim' || S.phase === 'charging') && !S.hold) {
      if (S.order[S.throwIdx] === 'red') updateAimFromPointer(p);
    }
  },
  onDown(p) {
    audioInit();
    if (S.hold) { S.hold = false; return; }
    if (S.phase === 'title' || S.phase === 'matchover') { startMatch(); return; }
    if (S.phase === 'endbreak') return;
    if (S.phase === 'aim' && S.order[S.throwIdx] === 'red') {
      updateAimFromPointer(p);
      S.phase = 'charging';
      S.chargeDir = 1;
      S.power = 0.18;
    }
  },
  onUp() {
    if (S.phase === 'charging' && !input.space) launch();
  },
  onKeyDown(code) {
    audioInit();
    if (code === 'KeyR') { startMatch(); return; }
    if (code === 'Space') {
      if (S.hold) { S.hold = false; return; }
      if (S.phase === 'title' || S.phase === 'matchover') { startMatch(); return; }
      if (S.phase === 'aim' && S.order[S.throwIdx] === 'red') {
        S.phase = 'charging';
        S.chargeDir = 1;
        S.power = 0.18;
      }
      return;
    }
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      if ((S.phase === 'aim' || S.phase === 'charging') && S.order[S.throwIdx] === 'red') {
        S.aimAngle = clamp(S.aimAngle + (code === 'ArrowRight' ? 0.02 : -0.02), -GEO.maxAngle, GEO.maxAngle);
        S.curl = S.aimAngle >= 0 ? -1 : 1;
      }
    }
  },
  onKeyUp(code) {
    if (code === 'Space' && S.phase === 'charging') launch();
  },
  onBlur() {
    // dropping focus cancels a charge safely
    if (S.phase === 'charging') { S.phase = 'aim'; S.power = 0.5; }
  },
});

// ---------- update ----------
function update(dt) {
  S.time += dt;
  if (S.hold) return;

  for (const t of S.trail) t.life -= dt;
  if (S.trail.length > 0 && S.trail[0].life <= 0) S.trail = S.trail.filter((t) => t.life > 0);
  if (S.messageT > 0) S.messageT -= dt;

  switch (S.phase) {
    case 'aim': {
      if (S.order[S.throwIdx] === 'blue') {
        S.aiTimer -= dt;
        if (S.aiTimer <= 0) aiThrow();
      }
      break;
    }
    case 'charging': {
      if (!S.freezeCharge) {
        S.power += S.chargeDir * dt * 1.2;
        if (S.power >= 1) { S.power = 1; S.chargeDir = -1; }
        if (S.power <= 0.15) { S.power = 0.15; S.chargeDir = 1; }
      }
      if (!input.down && !input.space) launch();
      break;
    }
    case 'sliding': {
      const team = S.lastStone ? S.lastStone.team : 'red';
      const sw = currentSweep(team);
      S.sweep = sw;
      if (sw.active) {
        S.sweepAcc += dt;
        if (S.sweepAcc > 0.016) {
          S.sweepAcc = 0;
          addTrail(sw.x + (Math.random() - 0.5) * 26, sw.y + (Math.random() - 0.5) * 20, 8, 13 + Math.random() * 6);
        }
        if (team === 'blue' && S.time - lastSweepSfx > 0.5) {
          lastSweepSfx = S.time;
          sfx('sweep');
        }
      }
      const res = stepWorld(S.stones, Math.min(dt, 0.033), sw);
      if (res.hits > 0 && S.time - lastHitSfx > 0.1) {
        lastHitSfx = S.time;
        sfx('hit');
      }
      if (res.maxSpeed < 6) settle();
      break;
    }
    case 'endbreak': {
      S.endTimer -= dt;
      if (S.endTimer <= 0) afterEnd();
      break;
    }
    default:
      break;
  }
}

// ---------- scenes ----------
function setupTitle() {
  S.end = 1; S.maxEnds = 4; S.scores = { red: 0, blue: 0 }; S.hammer = 'red'; S.winner = null;
  S.stones = []; S.nextId = 1; S.lastStone = null; S.hold = false;
  resetTrail();
  startEnd(true);
  const add = (team, x, y, rot) => { const st = makeStone(S.nextId++, team, x, y); st.rot = rot; S.stones.push(st); };
  add('red', 606, 612, 0.3); add('red', 678, 640, 1.4);
  add('blue', 654, 592, 0.9); add('blue', 626, 668, 2.2); add('blue', 700, 676, 2.9);
  seedTrail(640, 150, 660, 560, 30, 110, 80);
  S.phase = 'title';
  S.message = '';
}

function setupPlay() {
  S.end = 3; S.maxEnds = 4; S.scores = { red: 2, blue: 1 }; S.hammer = 'blue'; S.winner = null;
  S.stones = []; S.nextId = 1; S.lastStone = null;
  resetTrail();
  startEnd(true);
  const add = (team, x, y, rot) => { const st = makeStone(S.nextId++, team, x, y); st.rot = rot; S.stones.push(st); return st; };
  add('red', 604, 600, 0.4); add('red', 676, 650, 1.1); add('red', 582, 690, 2.0);
  add('blue', 662, 596, 0.7); add('blue', 620, 666, 1.6); add('blue', 706, 622, 2.6);
  const st = makeStone(S.nextId++, 'blue', 646, 428);
  st.vx = -14; st.vy = 205; st.curl = 1; st.rot = 0.5;
  S.stones.push(st);
  S.lastStone = st;
  S.throwIdx = 10;
  S.phase = 'sliding';
  S.power = 0.7;
  S.sweep = { active: true, x: 646, y: 420, stoneId: st.id };
  seedTrail(640, 150, 646, 418, 26, 110, 50);
  S.hold = true;
  setMessage('SWEEP! Hold click near the stone or hold SPACE to carry it further and straighter', 6);
}

function setupMatch() {
  S.end = 4; S.maxEnds = 4; S.scores = { red: 4, blue: 3 }; S.hammer = 'red'; S.winner = null;
  S.stones = []; S.nextId = 1; S.lastStone = null;
  resetTrail();
  startEnd(true);
  const add = (team, x, y, rot) => { const st = makeStone(S.nextId++, team, x, y); st.rot = rot; S.stones.push(st); return st; };
  add('red', 604, 606, 0.5); add('red', 668, 640, 1.2); add('red', 596, 690, 2.1); add('red', 720, 654, 0.8);
  add('blue', 640, 590, 1.7); add('blue', 688, 600, 2.5); add('blue', 560, 640, 0.2); add('blue', 642, 706, 1.9);
  const st = makeStone(S.nextId++, 'red', 630, 470);
  st.vx = 10; st.vy = 190; st.curl = -1; st.rot = 1.1;
  S.stones.push(st);
  S.lastStone = st;
  S.throwIdx = 12;
  S.phase = 'sliding';
  S.power = 0.8;
  S.sweep = { active: true, x: 630, y: 474, stoneId: st.id };
  seedTrail(640, 140, 626, 462, -24, 100, 50);
  S.hold = true;
  setMessage('Final end — Crimson Foxes hold the hammer', 6);
}

function setupAim() {
  S.end = 2; S.maxEnds = 4; S.scores = { red: 1, blue: 0 }; S.hammer = 'red'; S.winner = null;
  S.stones = []; S.nextId = 1; S.lastStone = null;
  resetTrail();
  startEnd(true);
  const add = (team, x, y, rot) => { const st = makeStone(S.nextId++, team, x, y); st.rot = rot; S.stones.push(st); return st; };
  add('blue', 612, 610, 0.6); add('blue', 688, 656, 1.5); add('blue', 566, 668, 2.4);
  add('red', 656, 588, 0.9); add('red', 628, 676, 2.0); add('red', 706, 604, 2.8);
  S.throwIdx = 7;
  S.phase = 'aim';
  S.aimAngle = 0.13;
  S.curl = -1;
  S.power = 0.64;
  S.aiTimer = 0;
  S.hold = false;
  seedTrail(600, 160, 648, 520, 18, 70, 55);
  setMessage('Your throw — aim with the mouse, hold click or SPACE to charge', 6);
}

// ---------- boot ----------
if (scene === 'play') setupPlay();
else if (scene === 'match') setupMatch();
else if (scene === 'aim') setupAim();
else setupTitle();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  draw(ctx, S);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
