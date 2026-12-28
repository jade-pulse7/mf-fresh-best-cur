// Northlight Curling — canvas 2D renderer: night ice sheet, house, stones, brush trail, HUD.
import { GEO, simulatePreview } from './physics.js';

const TAU = Math.PI * 2;

export const TEAM = {
  red: { short: 'RED', name: 'CRIMSON FOXES', main: '#ff5a68', dark: '#9c1d37', light: '#ffd3d8' },
  blue: { short: 'BLUE', name: 'COBALT OWLS', main: '#35c1ff', dark: '#0c5689', light: '#d1f1ff' },
};

const FLAKES = Array.from({ length: 110 }, (_, i) => ({
  x: (i * 197.3 + 40) % 1280,
  y: (i * 113.7 + 17) % 800,
  r: 0.8 + (i % 4) * 0.5,
  a: 0.06 + ((i * 7) % 9) / 70,
}));

function rr(ctx, x, y, w, h, r, fill, stroke, lw = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function text(ctx, str, x, y, size, color, weight = 600, align = 'left', spacing = 0) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(String(str), x, y);
  ctx.restore();
}

function wrapText(ctx, str, x, y, maxW, lh, size, color, weight) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const words = String(str).split(/\s+/);
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      yy += lh;
      line = w;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
  ctx.restore();
}

function remaining(S, team) {
  if (!S.order) return 8;
  let thrown = 0;
  const upto = Math.min(S.throwIdx, S.order.length);
  for (let i = 0; i < upto; i++) if (S.order[i] === team) thrown++;
  return Math.max(0, 8 - thrown);
}

function drawHammerIcon(ctx, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  rr(ctx, -8, -5, 16, 10, 3, color);
  rr(ctx, -2.5, 3, 5, 10, 2, color);
  ctx.restore();
}

function drawBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#071221');
  g.addColorStop(0.55, '#0b1d31');
  g.addColorStop(1, '#081524');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 800);
  const a1 = ctx.createRadialGradient(180, 120, 10, 180, 120, 420);
  a1.addColorStop(0, 'rgba(56,220,190,0.20)');
  a1.addColorStop(1, 'rgba(56,220,190,0)');
  ctx.fillStyle = a1;
  ctx.fillRect(0, 0, 600, 520);
  const a2 = ctx.createRadialGradient(1120, 660, 10, 1120, 660, 460);
  a2.addColorStop(0, 'rgba(90,160,255,0.18)');
  a2.addColorStop(1, 'rgba(90,160,255,0)');
  ctx.fillStyle = a2;
  ctx.fillRect(700, 320, 580, 480);
  for (const f of FLAKES) {
    ctx.fillStyle = `rgba(220,245,255,${f.a})`;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, TAU);
    ctx.fill();
  }
}

function drawSheet(ctx) {
  const { sheetX: sx, sheetY: sy, sheetW: sw, sheetH: sh, cx, houseY } = GEO;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 10;
  rr(ctx, sx, sy, sw, sh, 10, '#0d2536');
  ctx.restore();

  const g = ctx.createLinearGradient(sx, 0, sx + sw, 0);
  g.addColorStop(0, '#cbeaf4');
  g.addColorStop(0.5, '#e9f9fd');
  g.addColorStop(1, '#c6e6f1');
  rr(ctx, sx + 4, sy + 4, sw - 8, sh - 8, 8, g, '#7fd4e8', 2);

  // ice pebble grain
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(sx + 4, sy + 4, sw - 8, sh - 8, 8);
  ctx.clip();
  for (let i = 0; i < 18; i++) {
    const x = sx + 22 + ((i * 53) % (sw - 44));
    ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.32)' : 'rgba(110,180,200,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, sy + 8);
    ctx.lineTo(x + ((i % 3) - 1) * 6, sy + sh - 8);
    ctx.stroke();
  }
  ctx.restore();

  // centre line
  ctx.save();
  ctx.strokeStyle = 'rgba(16,70,98,0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(cx, sy + 18);
  ctx.lineTo(cx, sy + sh - 10);
  ctx.stroke();
  ctx.restore();

  // hog lines
  for (const hy of [GEO.hogNear, GEO.hogFar]) {
    ctx.strokeStyle = '#ff4d7a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(sx + 12, hy);
    ctx.lineTo(sx + sw - 12, hy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + 12, hy);
    ctx.lineTo(sx + sw - 12, hy);
    ctx.stroke();
  }

  // back line
  ctx.strokeStyle = 'rgba(16,70,98,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx + 20, GEO.back);
  ctx.lineTo(sx + sw - 20, GEO.back);
  ctx.stroke();

  // tee line
  ctx.strokeStyle = 'rgba(16,70,98,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx + 20, houseY);
  ctx.lineTo(sx + sw - 20, houseY);
  ctx.stroke();

  // hack marks at the delivery end
  ctx.strokeStyle = 'rgba(16,70,98,0.7)';
  ctx.lineWidth = 4;
  for (const dx of [-26, 26]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, GEO.deliveryY + 6);
    ctx.lineTo(cx + dx, GEO.deliveryY + 18);
    ctx.stroke();
  }

  // the house: 12ft, 8ft, 4ft rings and the button
  const rings = [
    [GEO.r12, '#c7f0ea', '#0e4d5c'],
    [GEO.r8, '#fdf8ea', '#0e4d5c'],
    [GEO.r4, '#ff9068', '#0e4d5c'],
    [GEO.button, '#ffd166', '#0e4d5c'],
  ];
  for (const [r, fill, stroke] of rings) {
    ctx.beginPath();
    ctx.arc(cx, houseY, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(14,77,92,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 7, houseY); ctx.lineTo(cx + 7, houseY);
  ctx.moveTo(cx, houseY - 7); ctx.lineTo(cx, houseY + 7);
  ctx.stroke();

  text(ctx, 'HOG', sx + sw - 52, GEO.hogNear - 8, 10, 'rgba(180,30,60,0.85)', 700);
  text(ctx, 'HOG', sx + sw - 52, GEO.hogFar - 8, 10, 'rgba(180,30,60,0.85)', 700);
  text(ctx, 'BACK', sx + sw - 60, GEO.back - 8, 9, 'rgba(16,70,98,0.6)', 700);
}

function drawTrail(ctx, S) {
  for (const s of S.trail) {
    const a = Math.max(0, Math.min(1, s.life / s.max));
    if (a <= 0) continue;
    ctx.fillStyle = `rgba(255,255,255,${0.07 * a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(205,250,255,${0.15 * a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
}

function drawStone(ctx, st) {
  const x = st.x;
  const y = st.y;
  const r = GEO.stoneR;
  const T = TEAM[st.team];

  ctx.save();
  ctx.fillStyle = 'rgba(6,20,34,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, r * 1.02, r * 0.9, 0, 0, TAU);
  ctx.fill();

  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.05);
  g.addColorStop(0, T.light);
  g.addColorStop(0.45, T.main);
  g.addColorStop(1, T.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = T.dark;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, r - 3, 0, TAU);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // rotating handle
  ctx.translate(x, y);
  ctx.rotate(st.rot || 0);
  ctx.fillStyle = T.light;
  ctx.beginPath();
  ctx.roundRect(-4, -r * 0.78, 8, r * 0.72, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -r * 0.78, 5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,20,34,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4, -r * 0.5);
  ctx.lineTo(4, -r * 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawStones(ctx, S) {
  for (const st of S.stones) {
    if (st.alive) drawStone(ctx, st);
  }
}

function drawSweeper(ctx, S) {
  const sw = S.sweep;
  if (!sw || !sw.active || S.phase !== 'sliding') return;
  const pulse = 0.5 + 0.5 * Math.sin(S.time * 14);
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.3 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sw.x, sw.y, 34 + pulse * 6, 0, TAU);
  ctx.stroke();

  ctx.translate(sw.x, sw.y - 6);
  ctx.rotate(-0.5 + Math.sin(S.time * 16) * 0.35);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(26, -30);
  ctx.stroke();
  rr(ctx, -16, -6, 32, 14, 5, '#fff1c9', '#c98a1e', 2);
  ctx.strokeStyle = '#ffe08a';
  ctx.lineWidth = 2;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 2.6, 8);
    ctx.lineTo(i * 3.4, 20);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAim(ctx, S) {
  const turn = S.order && S.throwIdx < S.order.length ? S.order[S.throwIdx] : null;
  if (turn !== 'red') return;
  if (S.phase !== 'aim' && S.phase !== 'charging') return;

  const speed = GEO.minSpeed + S.power * (GEO.maxSpeed - GEO.minSpeed);
  const path = simulatePreview(S.aimAngle, speed, S.curl);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < path.length; i += 2) {
    const p = path[i];
    const a = 0.75 - 0.5 * (i / path.length);
    ctx.fillStyle = `rgba(255,255,255,${0.5 * a + 0.15})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(53,193,255,${0.55 * a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.6, 0, TAU);
    ctx.fill();
  }
  const end = path[path.length - 1];
  ctx.strokeStyle = S.curl === -1 ? 'rgba(53,193,255,0.95)' : 'rgba(255,140,90,0.95)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(end.x, end.y, 12, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(end.x, end.y, 4, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(GEO.cx, GEO.deliveryY, 22, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawTopPill(ctx, S) {
  rr(ctx, GEO.cx - 210, 10, 420, 30, 15, 'rgba(6,18,32,0.88)', 'rgba(120,220,255,0.25)', 1);
  text(ctx, `END ${S.end} OF ${S.maxEnds}`, GEO.cx - 190, 30, 12, '#d6f3ff', 700, 'left', 1.5);
  let showTurn = null;
  if (S.phase === 'aim' || S.phase === 'charging') {
    showTurn = S.order && S.throwIdx < S.order.length ? S.order[S.throwIdx] : null;
  } else if (S.phase === 'sliding' && S.lastStone) {
    showTurn = S.lastStone.team;
  }
  if (showTurn) {
    text(ctx, `${TEAM[showTurn].short} TO THROW`, GEO.cx, 30, 11, TEAM[showTurn].main, 800, 'center', 2);
  }
  const hT = TEAM[S.hammer];
  drawHammerIcon(ctx, GEO.cx + 78, 25, hT.main);
  text(ctx, `HAMMER ${hT.short}`, GEO.cx + 192, 30, 11, hT.main, 800, 'right', 1.5);
}

function drawLeftPanel(ctx, S) {
  const px = 24;
  const pw = 372;
  text(ctx, 'NORTHLIGHT', px + 6, 62, 25, '#f2fbff', 800, 'left', 2);
  text(ctx, 'C U R L I N G', px + 8, 86, 12, '#7fe3d4', 700, 'left', 3);
  text(ctx, 'AURORA ICE CLUB', px + 366, 86, 9, 'rgba(180,220,240,0.45)', 600, 'right', 2);

  rr(ctx, px, 106, pw, 226, 16, 'rgba(7,22,38,0.82)', 'rgba(120,220,255,0.18)', 1.5);
  const rows = ['red', 'blue'];
  rows.forEach((team, i) => {
    const T = TEAM[team];
    const y = 138 + i * 68;
    ctx.fillStyle = T.main;
    ctx.beginPath();
    ctx.arc(px + 34, y + 14, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = T.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, T.name, px + 56, y + 10, 12, '#dceef8', 700, 'left', 1.2);
    text(ctx, team === 'red' ? 'foxes' : 'owls', px + 56, y + 27, 10, 'rgba(170,210,230,0.55)', 500, 'left', 0.5);
    text(ctx, String(S.scores[team]), px + pw - 26, y + 36, 50, '#ffffff', 800, 'right');
  });
  ctx.strokeStyle = 'rgba(120,220,255,0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px + 18, 238);
  ctx.lineTo(px + pw - 18, 238);
  ctx.stroke();

  text(ctx, `END ${S.end} OF ${S.maxEnds}`, px + 22, 274, 20, '#ffffff', 800, 'left', 1.5);
  const hT = TEAM[S.hammer];
  rr(ctx, px + pw - 160, 252, 140, 30, 15, 'rgba(255,255,255,0.06)', hT.main, 1.5);
  drawHammerIcon(ctx, px + pw - 138, 267, hT.main);
  text(ctx, `HAMMER ${hT.short}`, px + pw - 120, 272, 10.5, hT.main, 800, 'left', 0.5);

  rr(ctx, px, 348, pw, 122, 16, 'rgba(7,22,38,0.82)', 'rgba(120,220,255,0.18)', 1.5);
  text(ctx, 'STONES TO THROW', px + 20, 372, 10, 'rgba(180,220,240,0.7)', 700, 'left', 2);
  rows.forEach((team, i) => {
    const T = TEAM[team];
    const y = 404 + i * 30;
    text(ctx, T.short, px + 20, y + 4, 11, T.main, 800);
    const rem = remaining(S, team);
    for (let k = 0; k < 8; k++) {
      ctx.beginPath();
      ctx.arc(px + 84 + k * 25, y, 7, 0, TAU);
      if (k < rem) {
        ctx.fillStyle = T.main;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    text(ctx, String(rem), px + pw - 20, y + 4, 12, '#dceef8', 700, 'right');
  });

  // scoring crib sheet
  rr(ctx, px, 486, pw, 150, 16, 'rgba(7,22,38,0.6)', 'rgba(120,220,255,0.12)', 1);
  text(ctx, 'HOW IT SCORES', px + 20, 512, 10, 'rgba(180,220,240,0.7)', 700, 'left', 2);
  wrapText(ctx, 'The team with the stone closest to the button scores one point for every stone of theirs that is closer than the rival\'s best. No stone in the house: a blank end.', px + 20, 536, pw - 40, 18, 11, 'rgba(210,236,248,0.8)', 500);
  wrapText(ctx, 'Hammer throws last. The team that does not score takes the hammer into the next end.', px + 20, 600, pw - 40, 18, 11, 'rgba(210,236,248,0.8)', 500);

  text(ctx, 'NORTHLIGHT SHEET 1 · AURORA ICE CLUB', px + 6, 726, 9, 'rgba(150,195,215,0.5)', 600, 'left', 1.5);
}

function drawRightPanel(ctx, S) {
  const px = 884;
  const pw = 372;
  rr(ctx, px, 62, pw, 700, 20, 'rgba(7,22,38,0.82)', 'rgba(120,220,255,0.18)', 1.5);
  text(ctx, 'NOW PLAYING', px + 22, 92, 10, 'rgba(180,220,240,0.7)', 700, 'left', 2);

  let team = null;
  let phaseLabel = '';
  if (S.phase === 'title') {
    phaseLabel = 'TITLE';
  } else if (S.phase === 'aim' || S.phase === 'charging') {
    team = S.order && S.throwIdx < S.order.length ? S.order[S.throwIdx] : null;
    phaseLabel = S.phase === 'charging' ? 'CHARGING' : (team === 'blue' ? 'LINING UP' : 'AIM');
  } else if (S.phase === 'sliding') {
    team = S.lastStone ? S.lastStone.team : null;
    phaseLabel = 'SLIDING';
  } else if (S.phase === 'endbreak') {
    phaseLabel = 'END COMPLETE';
  } else if (S.phase === 'matchover') {
    phaseLabel = 'MATCH OVER';
  }
  const T = team ? TEAM[team] : null;
  text(ctx, T ? T.name : '—', px + 22, 126, 24, T ? T.main : '#9fc4d8', 800, 'left', 1);
  text(ctx, phaseLabel, px + 22, 150, 11, 'rgba(200,230,245,0.8)', 700, 'left', 2);

  // power meter
  text(ctx, 'POWER', px + 22, 190, 10, 'rgba(180,220,240,0.7)', 700, 'left', 2);
  text(ctx, `${Math.round(S.power * 100)}%`, px + pw - 22, 190, 14, '#ffffff', 800, 'right');
  rr(ctx, px + 22, 202, pw - 44, 18, 9, 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.15)', 1);
  const fillW = Math.max(6, (pw - 44) * S.power);
  const pg = ctx.createLinearGradient(px + 22, 0, px + pw - 22, 0);
  pg.addColorStop(0, '#4be3c4');
  pg.addColorStop(0.6, '#ffd166');
  pg.addColorStop(1, '#ff5a68');
  rr(ctx, px + 22, 202, fillW, 18, 9, pg);
  ctx.strokeStyle = 'rgba(6,18,32,0.7)';
  ctx.lineWidth = 2;
  for (const f of [0.5, 0.68]) {
    const mx = px + 22 + (pw - 44) * f;
    ctx.beginPath();
    ctx.moveTo(mx, 202);
    ctx.lineTo(mx, 220);
    ctx.stroke();
  }

  // curl indicator
  text(ctx, 'CURL', px + 22, 248, 10, 'rgba(180,220,240,0.7)', 700, 'left', 2);
  const curlColor = S.curl === -1 ? '#35c1ff' : '#ff9068';
  text(ctx, S.curl === -1 ? 'CURLS LEFT' : 'CURLS RIGHT', px + 22, 268, 13, curlColor, 800, 'left', 1);
  ctx.save();
  ctx.translate(px + pw - 62, 252);
  ctx.strokeStyle = curlColor;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (S.curl === -1) {
    ctx.moveTo(14, -12);
    ctx.quadraticCurveTo(-16, -10, -14, 12);
  } else {
    ctx.moveTo(-14, -12);
    ctx.quadraticCurveTo(16, -10, 14, 12);
  }
  ctx.stroke();
  const tipx = S.curl === -1 ? -14 : 14;
  ctx.beginPath();
  ctx.moveTo(tipx - 6, 4);
  ctx.lineTo(tipx, 14);
  ctx.lineTo(tipx + 6, 4);
  ctx.stroke();
  ctx.restore();

  // controls
  text(ctx, 'CONTROLS', px + 22, 316, 10, 'rgba(180,220,240,0.7)', 700, 'left', 2);
  const rows = [
    ['MOUSE', 'aim the delivery'],
    ['HOLD CLICK', 'charge power, release to throw'],
    ['SPACE', 'hold to charge / release to throw'],
    ['HOLD CLICK or SPACE', 'sweep the sliding stone'],
    ['LEFT / RIGHT', 'nudge the aim'],
    ['R', 'restart the match'],
  ];
  let cy = 342;
  for (const [k, v] of rows) {
    rr(ctx, px + 22, cy - 14, 148, 24, 7, 'rgba(120,220,255,0.10)', 'rgba(120,220,255,0.28)', 1);
    text(ctx, k, px + 96, cy + 2, 9.5, '#cdefff', 700, 'center', 0.5);
    text(ctx, v, px + 180, cy + 2, 11, 'rgba(220,240,250,0.85)', 500, 'left');
    cy += 32;
  }

  // ice report
  rr(ctx, px + 18, 566, pw - 36, 176, 14, 'rgba(0,0,0,0.28)', 'rgba(120,220,255,0.12)', 1);
  text(ctx, 'ICE REPORT', px + 34, 592, 9, 'rgba(180,220,240,0.6)', 700, 'left', 2);
  wrapText(ctx, S.message || 'Move the mouse to aim. Hold click or SPACE to build power, then release to throw.', px + 34, 618, pw - 68, 18, 12, '#e6f6ff', 500);
}

function drawSweepPrompt(ctx, S) {
  if (S.phase !== 'sliding' || !S.lastStone || S.lastStone.team !== 'red') return;
  const pulse = 0.65 + 0.35 * Math.sin(S.time * 10);
  rr(ctx, 520, 54, 240, 30, 15, 'rgba(6,18,32,0.85)', `rgba(255,255,255,${0.3 + 0.4 * pulse})`, 1.5);
  text(ctx, 'HOLD TO SWEEP', 640, 74, 12, '#f2fbff', 800, 'center', 2.5);
}

function drawBanner(ctx, S) {
  const b = S.endBanner;
  if (S.phase !== 'endbreak' || !b) return;
  const T = b.team ? TEAM[b.team] : null;
  rr(ctx, 420, 320, 440, 128, 20, 'rgba(5,16,29,0.94)', T ? T.main : 'rgba(180,220,240,0.6)', 2);
  text(ctx, b.team ? `${T.name} SCORE ${b.count}` : 'BLANK END', 640, 374, 26, T ? T.main : '#cdefff', 800, 'center', 1.5);
  text(ctx, S.end >= S.maxEnds ? 'That is the match' : `End ${S.end} complete · hammer goes to ${TEAM[S.hammer].short}`, 640, 408, 12, 'rgba(220,240,250,0.85)', 500, 'center');
}

function drawMatchOver(ctx, S) {
  if (S.phase !== 'matchover') return;
  ctx.fillStyle = 'rgba(3,10,20,0.62)';
  ctx.fillRect(0, 0, 1280, 800);
  rr(ctx, 400, 240, 480, 300, 24, 'rgba(7,22,38,0.96)', 'rgba(120,220,255,0.35)', 2);
  text(ctx, 'MATCH OVER', 640, 300, 14, 'rgba(180,220,240,0.75)', 700, 'center', 4);
  const w = S.winner;
  const T = w === 'draw' ? null : TEAM[w];
  text(ctx, w === 'draw' ? 'A DRAW ON THE ICE' : `${T.name} WIN`, 640, 360, 30, T ? T.main : '#ffffff', 800, 'center', 1.5);
  text(ctx, `${S.scores.red} — ${S.scores.blue}`, 640, 430, 46, '#ffffff', 800, 'center');
  text(ctx, 'Click or press R for a rematch', 640, 490, 13, 'rgba(220,240,250,0.8)', 500, 'center');
}

function drawTitle(ctx, S) {
  if (S.phase !== 'title') return;
  ctx.fillStyle = 'rgba(3,10,20,0.58)';
  ctx.fillRect(0, 0, 1280, 800);
  const t = S.time;
  const g = ctx.createLinearGradient(0, 140, 1280, 300);
  g.addColorStop(0, 'rgba(70,230,200,0)');
  g.addColorStop(0.35, 'rgba(70,230,200,0.16)');
  g.addColorStop(0.65, 'rgba(120,130,255,0.16)');
  g.addColorStop(1, 'rgba(120,130,255,0)');
  ctx.save();
  ctx.translate(0, Math.sin(t * 0.7) * 8);
  ctx.fillStyle = g;
  ctx.fillRect(0, 150, 1280, 90);
  ctx.restore();

  text(ctx, 'NORTHLIGHT', 640, 268, 88, '#f4fdff', 800, 'center', 8);
  text(ctx, 'C U R L I N G', 640, 318, 26, '#7fe3d4', 700, 'center', 10);
  text(ctx, 'Four ends. Eight stones a side. One house under the aurora.', 640, 366, 15, 'rgba(220,242,252,0.85)', 500, 'center');

  rr(ctx, 420, 396, 200, 46, 23, 'rgba(255,90,104,0.14)', '#ff5a68', 1.5);
  text(ctx, 'CRIMSON FOXES', 520, 425, 13, '#ff8a94', 800, 'center', 1.5);
  rr(ctx, 660, 396, 200, 46, 23, 'rgba(53,193,255,0.14)', '#35c1ff', 1.5);
  text(ctx, 'COBALT OWLS', 760, 425, 13, '#7fd8ff', 800, 'center', 1.5);
  text(ctx, 'v', 640, 425, 14, 'rgba(220,242,252,0.6)', 700, 'center');

  const pulse = 0.65 + 0.35 * Math.sin(t * 3);
  rr(ctx, 500, 486, 280, 54, 27, `rgba(120,240,210,${0.16 + 0.12 * pulse})`, `rgba(140,245,220,${0.55 + 0.35 * pulse})`, 2);
  text(ctx, 'CLICK or SPACE to start', 640, 519, 16, '#eafff9', 800, 'center', 1.5);

  text(ctx, 'Aim with the mouse · hold click or SPACE to charge · release to throw', 640, 590, 13, 'rgba(200,230,245,0.8)', 500, 'center');
  text(ctx, 'Hold click near the stone or hold SPACE to sweep it further and straighter', 640, 614, 13, 'rgba(200,230,245,0.8)', 500, 'center');
  text(ctx, 'R restarts the match at any time', 640, 638, 13, 'rgba(200,230,245,0.8)', 500, 'center');
  text(ctx, 'An original static browser game · canvas 2D · no network, no libraries', 640, 752, 11, 'rgba(160,200,220,0.5)', 500, 'center', 1);
}

export function draw(ctx, S) {
  ctx.clearRect(0, 0, 1280, 800);
  drawBackground(ctx);
  drawSheet(ctx);
  drawTrail(ctx, S);
  drawStones(ctx, S);
  drawSweeper(ctx, S);
  drawAim(ctx, S);
  drawLeftPanel(ctx, S);
  drawRightPanel(ctx, S);
  drawTopPill(ctx, S);
  drawSweepPrompt(ctx, S);
  drawBanner(ctx, S);
  drawMatchOver(ctx, S);
  drawTitle(ctx, S);
}
