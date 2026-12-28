// Northlight Curling — sheet geometry, sliding physics, curling, sweeping and the AI shot picker.
// A stone slides down the sheet (increasing y), slows by friction, and bends sideways by `curl`.
// Sweeping near a moving stone lowers its friction and its curl, so a swept stone runs further and straighter.

export const GEO = {
  W: 1280, H: 800,
  sheetX: 420, sheetY: 48, sheetW: 440, sheetH: 744,
  cx: 640, deliveryY: 122,
  hogNear: 212, hogFar: 452, tee: 626, back: 780,
  houseY: 626, r12: 140, r8: 94, r4: 48, button: 12,
  stoneR: 16,
  friction: 300, curlAccel: 20,
  sweepFriction: 252, sweepCurl: 9,
  minSpeed: 330, maxSpeed: 660,
  wallL: 420 + 16, wallR: 860 - 16,
  maxAngle: 0.30,
};

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function makeStone(id, team, x, y) {
  return { id, team, x, y, vx: 0, vy: 0, curl: -1, rot: 0, alive: true };
}

export function realSpeed(st) {
  return Math.hypot(st.vx, st.vy);
}

// Advance every stone by dt. `sweep` is {active, x, y, stoneId} or null.
// Returns {maxSpeed, hits}: maxSpeed is the fastest live stone after the step, hits counts new collisions.
export function stepWorld(stones, dt, sweep) {
  let hits = 0;
  const sub = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / sub;

  for (let s = 0; s < sub; s++) {
    for (const st of stones) {
      if (!st.alive) continue;
      const speed = Math.hypot(st.vx, st.vy);
      if (speed < 5) { st.vx = 0; st.vy = 0; continue; }

      const isSwept = sweep && sweep.active && sweep.stoneId === st.id &&
        Math.hypot(st.x - sweep.x, st.y - sweep.y) <= 110;
      const fr = isSwept ? GEO.sweepFriction : GEO.friction;
      const ca = isSwept ? GEO.sweepCurl : GEO.curlAccel;
      const k = 1.15 - 0.35 * Math.min(1, speed / 500);

      st.vx -= (st.vx / speed) * fr * h;
      st.vy -= (st.vy / speed) * fr * h;
      st.vx += st.curl * ca * k * h;
      st.x += st.vx * h;
      st.y += st.vy * h;
      st.rot += speed * h * 0.018;

      if (st.x < GEO.wallL) { st.x = GEO.wallL; st.vx = Math.abs(st.vx) * 0.35; }
      if (st.x > GEO.wallR) { st.x = GEO.wallR; st.vx = -Math.abs(st.vx) * 0.35; }
      if (st.y > 792) { st.y = 792; st.vy = -Math.abs(st.vy) * 0.3; }
    }

    // equal-mass circle collisions
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = GEO.stoneR * 2;
        if (d > 0 && d < min) {
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (min - d) / 2;
          a.x -= nx * overlap; a.y -= ny * overlap;
          b.x += nx * overlap; b.y += ny * overlap;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const imp = -(1 + 0.9) * vn / 2;
            a.vx -= imp * nx; a.vy -= imp * ny;
            b.vx += imp * nx; b.vy += imp * ny;
            hits++;
          }
        }
      }
    }
  }

  let maxSpeed = 0;
  for (const st of stones) {
    if (!st.alive) continue;
    let sp = Math.hypot(st.vx, st.vy);
    if (sp < 5) { st.vx = 0; st.vy = 0; sp = 0; }
    if (sp > maxSpeed) maxSpeed = sp;
  }
  return { maxSpeed, hits };
}

// Predicted path for the aim guide (no collisions, no sweeping).
export function simulatePreview(angle, speed, curl) {
  let x = GEO.cx;
  let y = GEO.deliveryY;
  let vx = Math.sin(angle) * speed;
  let vy = Math.cos(angle) * speed;
  const dt = 1 / 90;
  const out = [{ x, y }];
  for (let i = 0; i < 640; i++) {
    const sp = Math.hypot(vx, vy);
    if (sp < 6) break;
    const k = 1.15 - 0.35 * Math.min(1, sp / 500);
    vx -= (vx / sp) * GEO.friction * dt;
    vy -= (vy / sp) * GEO.friction * dt;
    vx += curl * GEO.curlAccel * k * dt;
    x += vx * dt;
    y += vy * dt;
    if (x < GEO.wallL) { x = GEO.wallL; vx = Math.abs(vx) * 0.35; }
    if (x > GEO.wallR) { x = GEO.wallR; vx = -Math.abs(vx) * 0.35; }
    if (y > 792 || y < 54) break;
    if (i % 4 === 0) out.push({ x, y });
  }
  out.push({ x, y });
  return out;
}

// Cobalt Owls shot picker: draw to the button, or with some chance hit the opponents' best stone.
export function aiShot(stones, rng = Math.random) {
  const cx = GEO.cx;
  const cy = GEO.houseY;
  let target = { x: cx, y: cy };
  let mode = 'draw';
  let opp = null;
  let best = 1e9;
  for (const st of stones) {
    if (!st.alive || st.team === 'blue') continue;
    const d = Math.hypot(st.x - cx, st.y - cy);
    if (d < best) { best = d; opp = st; }
  }
  if (opp && best < 150 && rng() < 0.45) {
    target = { x: opp.x, y: opp.y };
    mode = 'takeout';
  }
  const curl = rng() < 0.5 ? -1 : 1;
  const dxr = target.x - cx;
  const dyr = Math.max(40, target.y - GEO.deliveryY);
  let dist = Math.hypot(dxr, dyr);
  dist += mode === 'takeout' ? 24 : 14;
  let speed = Math.sqrt(2 * GEO.friction * dist);
  speed = Math.min(GEO.maxSpeed, Math.max(GEO.minSpeed, speed)) * (0.97 + rng() * 0.05);
  const drift = 0.5 * GEO.curlAccel * Math.pow(speed / GEO.friction, 2) * 0.8;
  const aimX = target.x - curl * drift;
  let angle = Math.atan2(aimX - cx, dyr) + (rng() - 0.5) * 0.03;
  angle = clamp(angle, -GEO.maxAngle, GEO.maxAngle);
  const power = clamp((speed - GEO.minSpeed) / (GEO.maxSpeed - GEO.minSpeed), 0.2, 1);
  return { angle, power, curl, mode };
}
