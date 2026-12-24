'use strict';
/* Match logic: players, ball, AI, rules, surprises, and drawing. */

const DIR = [1, -1];                 // team 0 attacks +x, team 1 attacks -x
const HALF_TIME = 120;
const ZOOMS = [[21, 25], [28, 32], [38, 42]];

let state = 'menu', prevState = 'menu';
let M = null;                        // current match: teams, field, weather, difficulty…
let players = [], A = [];            // all players, and those still on the pitch
let score = [0, 0], half = 1, timeLeft = HALF_TIME, stT = 0, kickTeam = 0, celeb = -1, clock = 0;
let ctrl = null, charge = 0, charging = false, fullT = 0, kickHeld = false, switchT = 0;
let demo = false;                    // true: the computer also plays team 0 (used for testing)
let restart = null, freezeT = 0, overtime = false, zoomI = 1, camX = 0, camZ = 0, prevBX = 0;
const keys = {};
const ball = { x: 0, y: 0.36, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, shot: 0, passTo: null };
let ballM = null, ring = null, arrow = null, aim = null, refM = null, catM = null, mashM = null, conf = null;
const ref = { x: 0, z: -8, vx: 0, vz: 0, fx: 1, fz: 0, phase: 0 };
const ev = { next: 25, cat: null, item: null, itemM: null, mash: 0 };

const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const sprintKey = () => keys.ShiftLeft || keys.ShiftRight || keys.KeyC;
const gkOf = t => players.find(p => p.team === t && p.role === 'gk');
const fullName = p => p.name + ' ' + p.nick;
const inOwnBox = p => -DIR[p.team] * p.x > FL - BOXD && Math.abs(p.z) < BOXW;

/* ---------- small UI helpers ---------- */
function caption(t, ms) {
  const c = $('cap'); c.textContent = t; c.classList.add('on');
  clearTimeout(caption.h); caption.h = setTimeout(() => c.classList.remove('on'), ms || 2400);
}
function big(t, s, ms) {
  $('bigT').textContent = t; $('bigS').textContent = s || '';
  const b = $('big'); b.style.display = 'none'; void b.offsetWidth; b.style.display = 'block';
  clearTimeout(big.h); big.h = setTimeout(() => { b.style.display = 'none'; }, ms || 2400);
}
function showCard(kind, p) {
  $('cardI').style.background = kind === 'red' ? '#e5282f' : '#f2d21f';
  $('cardT').textContent = (kind === 'red' ? 'כרטיס אדום – ' : 'כרטיס צהוב – ') + p.name;
  $('card').style.display = 'flex'; clearTimeout(showCard.h); showCard.h = setTimeout(() => { $('card').style.display = 'none'; }, 3000);
}
function updHud() {
  $('sc').textContent = score[0] + ' : ' + score[1];
  if (overtime) { $('tm').textContent = 'גול הזהב'; $('hf').textContent = 'הארכה'; return; }
  const s = Math.max(0, Math.ceil(timeLeft));
  $('tm').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  $('hf').textContent = half === 1 ? 'מחצית א׳' : 'מחצית ב׳';
}

/* ---------- match set-up ---------- */
function newMatch(cfg, restore) {
  M = { opp: cfg.opp, field: cfg.field, cond: cfg.cond, mode: cfg.mode, golden: !!cfg.golden, diff: cfg.diff,
        teams: [TEAMS_DB[0], TEAMS_DB[cfg.opp]], D: DIFFS[cfg.diff], F: FIELDS[cfg.field], C: CONDS[cfg.cond], wind: null };
  if (cfg.cond === 'wind') { const a = rnd(0, 6.283), s = rnd(5, 8); M.wind = { x: Math.cos(a) * s, z: Math.sin(a) * s }; }
  buildWorld(cfg.field, cfg.cond);
  clearGroup(actors);
  players = [];
  for (let t = 0; t < 2; t++) FORM.forEach((f, i) => {
    const db = M.teams[t], dir = DIR[t], tr = TRAITS[db.roster[i][1]];
    players.push({
      team: t, role: f.role, idx: i, name: db.roster[i][0], nick: tr.nick,
      spdMul: tr.spd || 1, shotMul: tr.shot || 1, acc: tr.acc || 1, tack: tr.tack || 1, stamMul: tr.stam || 1,
      hx: f.x * dir, hz: f.z * dir, x: f.x * dir, z: f.z * dir, vx: 0, vz: 0, fx: dir, fz: 0,
      cool: 0, hold: 0, lunge: 0, lungeCd: 0, lungeHit: false, tried: -1, phase: rnd(0, 6), kickT: 0, down: 0, dive: 0, diveDir: 0,
      boost: 0, boostMul: 1, hatT: 0, stamina: 1, yellow: 0, off: false, mark: null,
      mesh: makeBody({ vest: f.role === 'gk' ? db.gk : db.color, beard: db.beard, idx: i, gk: f.role === 'gk' })
    });
  });
  A = players.slice();
  ballM = makeBallMesh();
  ring = new T.Mesh(new T.RingGeometry(0.75, 1.0, 28), new T.MeshBasicMaterial({ color: 0xffe14a, side: T.DoubleSide, transparent: true, opacity: 0.95 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
  arrow = new T.Mesh(new T.ConeGeometry(0.3, 0.55, 4), new T.MeshBasicMaterial({ color: 0xffe14a })); arrow.rotation.x = Math.PI;
  const ag = new T.PlaneGeometry(0.45, 1); ag.translate(0, 0.5, 0);
  aim = new T.Mesh(ag, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false }));
  aim.rotation.order = 'YXZ'; aim.rotation.x = Math.PI / 2; aim.position.y = 0.06; aim.visible = false;
  actors.add(ring, arrow, aim);
  refM = makeBody({ vest: 0x1b1c22, beard: 1, idx: 3, ref: true });
  mashM = makeBody({ vest: 0x15151a, beard: 2, idx: 2, long: true, scale: 1.25 }); mashM.root.visible = false;
  catM = makeCat(); conf = makeConfetti();
  Object.assign(ev, { next: rnd(18, 30), cat: null, item: null, itemM: null, mash: 0 });
  Object.assign(ref, { x: 0, z: -8, vx: 0, vz: 0 });

  score = restore ? restore.score.slice(0, 2) : [0, 0];
  half = restore ? restore.half : 1; timeLeft = restore ? restore.time : HALF_TIME;
  overtime = false; celeb = -1; restart = null; freezeT = 0;
  $('nmA').textContent = M.teams[0].name; $('nmB').textContent = M.teams[1].name;
  $('dotA').style.background = M.teams[0].css; $('dotB').style.background = M.teams[1].css;
  document.body.classList.add('inmatch');
  $('help').style.opacity = 1; clearTimeout(newMatch.h); newMatch.h = setTimeout(() => { $('help').style.opacity = 0; }, 12000);
  updHud(); placeKickoff(half === 1 ? 0 : 1);
  caption(M.F.name + ' · ' + M.C.name, 3500);
}
function placeKickoff(team) {
  for (const p of players) {
    const dir = DIR[p.team];
    p.x = p.hx; p.z = p.hz; p.vx = p.vz = 0; p.cool = 0; p.hold = 0; p.lunge = 0; p.down = 0; p.hatT = 0; p.fx = dir; p.fz = 0;
    if (p.role === 'fw') p.x = -dir * (p.team === team ? 1.2 : 9);
  }
  Object.assign(ball, { x: 0, y: 0.36, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, passTo: null });
  prevBX = 0; restart = null; freezeT = 0; kickTeam = team;
  ctrl = A.find(p => p.team === 0 && p.role === 'fw') || A.find(p => p.team === 0 && p.role !== 'gk') || gkOf(0);
  charging = false; charge = 0;
  state = 'kickoff'; stT = 1.2; sfx.whistle(false);
}

/* ---------- actions ---------- */
function kick(p, dx, dz, power, lift) {
  const l = Math.hypot(dx, dz) || 1;
  ball.owner = null; ball.vx = dx / l * power; ball.vz = dz / l * power; ball.vy = lift;
  ball.x = p.x + dx / l * 1.0; ball.z = p.z + dz / l * 1.0; ball.y = 0.4;
  ball.last = p; ball.shot++; ball.passTo = null; p.cool = 0.4; p.hold = 0; p.kickT = 0.28;
  p.fx = dx / l; p.fz = dz / l;
  sfx.kick(power / 30);
  if (state === 'setpiece') { state = 'play'; restart = null; p.cool = 0.7; }
}
function passTo(p, m) {
  const d = d2(p, m), lead = 0.4;
  kick(p, m.x + m.vx * lead - p.x, m.z + m.vz * lead - p.z, clamp(9 + d * 1.0, 11, 29), d > 18 ? 5 : 1.2);
  ball.passTo = m;
}
function nearestOpp(p) {
  let b = null, bd = 1e9;
  for (const o of A) if (o.team !== p.team) { const d = d2(o, p); if (d < bd) { bd = d; b = o; } }
  return { o: b, d: bd };
}
function oppNear(pt, team) { let bd = 1e9; for (const o of A) if (o.team !== team) { const d = Math.hypot(o.x - pt.x, o.z - pt.z); if (d < bd) bd = d; } return bd; }
function laneFree(a, b, team) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  for (const o of A) if (o.team !== team) {
    const t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / l2; if (t < 0.1 || t > 0.95) continue;
    if (Math.hypot(o.x - (a.x + dx * t), o.z - (a.z + dz * t)) < 2.0) return false;
  }
  return true;
}
function aiPassTarget(p, any) {
  const dir = DIR[p.team]; let best = null, bs = any ? -1e9 : 0.5;
  for (const m of A) {
    if (m.team !== p.team || m === p || m.role === 'gk') continue;
    const d = d2(p, m); if (d < 4 || d > 36) continue;
    let s = dir * (m.x - p.x) * 0.4 - d * 0.06 + Math.min(oppNear(m, p.team), 6) * 0.6 - 1.5;
    if (!laneFree(p, m, p.team)) s -= 6;
    if (s > bs) { bs = s; best = m; }
  }
  return best;
}
function humanPassTarget(p) {
  let best = null, bs = -1e9;
  for (const m of A) {
    if (m.team !== p.team || m === p) continue;
    const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < 2.5) continue;
    let s = (dx * p.fx + dz * p.fz) / d * 10 - d * 0.16; if (m.role === 'gk') s -= 5; if (!laneFree(p, m, 0)) s -= 1.5;
    if (s > bs) { bs = s; best = m; }
  }
  return best;
}
function humanShoot(p, pw) {
  let dx = p.fx, dz = p.fz;
  if (dx > 0.25) {     // aim assist toward the goal mouth
    const t = (FL - p.x) / dx, zHit = p.z + dz * t, tight = GW - 0.6 - 0.5 * p.acc;
    if (Math.abs(zHit) < GW + 6) { dx = FL - p.x; dz = clamp(zHit, -tight, tight) - p.z; }
  }
  kick(p, dx, dz, (17 + pw * 15) * p.shotMul, 1.2 + pw * 4.2);
}
function aiShoot(p) {
  const dir = DIR[p.team], gx = dir * FL, gk = gkOf(1 - p.team), opp = M.teams[1];
  const err = (p.team === 0 ? 1.8 : Math.max(0.4, M.D.err - opp.str * 0.2 + (opp.errAdj || 0))) * p.acc;
  let side = gk && !gk.off ? (gk.z > 0 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1); if (Math.random() < 0.25) side = -side;
  kick(p, gx - p.x, side * (GW - 1.1) + rnd(-err, err) - p.z, rnd(25, 30) * p.shotMul, rnd(1.5, 5));
}
function setCtrl(p) { if (p && ctrl !== p) { ctrl = p; switchT = 0.5; charging = false; charge = 0; } }

/* ---------- rules: restarts, fouls, goals ---------- */
function setRestart(type, team, x, z, msg) {
  state = 'setpiece'; charging = false; charge = 0;
  Object.assign(ball, { owner: null, vx: 0, vy: 0, vz: 0, x, z, y: 0.36, passTo: null, last: null });
  prevBX = x;
  let taker = null;
  if (type === 'goalkick') taker = gkOf(team);
  if (type === 'penalty') taker = A.find(p => p.team === team && p.role === 'fw');
  if (!taker || taker.off) { let bd = 1e9; for (const p of A) if (p.team === team && p.role !== 'gk') { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; taker = p; } } }
  const dir = DIR[team]; let ax = dir, az = 0;
  if (type === 'throw') { ax = dir * 0.6; az = -Math.sign(z); }
  if (type === 'corner') { ax = -Math.sign(x) * 0.5; az = -Math.sign(z); }
  const l = Math.hypot(ax, az); ax /= l; az /= l;
  restart = { type, team, taker, t: 0, ready: false, ax, az, aiT: rnd(0.6, 1.2) };
  if (team === 0) setCtrl(taker); else if (type === 'penalty') setCtrl(gkOf(0));
  sfx.whistle(false); if (msg) caption(msg, 2600);
}
function foul(by, on, hard) {
  on.down = 0.9; ball.owner = null;
  const dir = DIR[by.team], inBox = -dir * ball.x > FL - BOXD && Math.abs(ball.z) < BOXW;
  if (by.role !== 'gk' && Math.random() < (hard ? 0.5 : 0.25)) {
    by.yellow++; const red = by.yellow >= 2; showCard(red ? 'red' : 'yellow', by);
    if (red) { by.off = true; by.mesh.root.visible = false; A = players.filter(p => !p.off);
      if (ctrl === by) { ctrl = null; setCtrl(A.find(p => p.team === 0 && p.role !== 'gk') || gkOf(0)); } }
  }
  if (inBox) { setRestart('penalty', on.team, -dir * (FL - SPOT), 0, null); big('פנדל!', 'ל' + M.teams[on.team].name, 2000); }
  else setRestart('free', on.team, clamp(ball.x, -FL + 1, FL - 1), clamp(ball.z, -FW + 1, FW - 1), 'עבירה! בעיטה חופשית ל' + M.teams[on.team].name);
}
function goal(team) {
  score[team]++; celeb = team; state = 'goal'; stT = 3.8; charging = false; restart = null;
  kickTeam = 1 - team;
  sfx.whistle(false); sfx.cheer(); updHud();
  const sc = ball.last, own = sc && sc.team !== team;
  const who = sc ? (own ? 'גול עצמי של ' + sc.name : fullName(sc)) : M.teams[team].name;
  big('גוֹוֹוֹל!', who + ' – ' + pick(team === 0 ? TXT.goalGood : TXT.goalBad), 3200);
  conf.t = 2.5; conf.pts.visible = true;
  for (let i = 0; i < conf.n; i++) { conf.a[i * 3] = ball.x + rnd(-2, 2); conf.a[i * 3 + 1] = rnd(1, 3); conf.a[i * 3 + 2] = ball.z + rnd(-3, 3); conf.v[i * 3] = rnd(-6, 6); conf.v[i * 3 + 1] = rnd(8, 16); conf.v[i * 3 + 2] = rnd(-6, 6); }
}
function endHalf() {
  sfx.whistle(true); timeLeft = 0; updHud();
  if (half === 1) { state = 'half'; showHalf(); return; }
  if (M.golden && score[0] === score[1]) { overtime = true; timeLeft = 1e9; updHud(); big('הארכה!', 'גול הזהב – מי שמבקיע מנצח', 2600); placeKickoff(Math.random() < 0.5 ? 0 : 1); return; }
  finishMatch();
}
function finishMatch() {
  state = 'end'; celeb = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
  if (celeb === 0) sfx.cheer();
  matchEnded(score.slice());
}
function startSecondHalf() { half = 2; timeLeft = HALF_TIME; updHud(); placeKickoff(1); }

/* ---------- AI ---------- */
function gkTarget(p) {
  const dir = DIR[p.team], gx = -dir * FL;
  if (!ball.owner && ball.vx * -dir > 7) {
    const lx = gx + dir * 1.2, t = (lx - ball.x) / ball.vx;
    if (t > 0 && t < 2.4) return [lx, clamp(ball.z + ball.vz * t, -GW - 0.4, GW + 0.4), 1.55];
  }
  const bx = ball.x - gx, bz = ball.z, l = Math.hypot(bx, bz) || 1;
  if (!ball.owner && l < 11 && Math.abs(ball.z) < BOXW && d2(p, ball) < oppNear(ball, p.team) + 0.5) return [ball.x, ball.z, 1.1];
  let out = 2.0; if (ball.owner && ball.owner.team !== p.team && l < 17) out = Math.min(5.5, 2 + (17 - l) * 0.33);
  return [gx + bx / l * out, clamp(bz / l * out * 1.3, -GW + 0.5, GW - 0.5), 1];
}
function tactical(p, own) {      // own: the team treated as in possession
  const dir = DIR[p.team];
  let tx, tz;
  if (own === p.team) {
    tx = p.hx + ball.x * 0.6 + dir * 9; tz = p.hz * 0.9 + ball.z * 0.22;
    if (p.role === 'fw') { tx = ball.x + dir * 13; tz = ball.z * 0.3 + Math.sin(clock * 0.5 + p.team * 2) * 7; }
    if (p.role === 'df') tx = p.hx + ball.x * 0.5 + dir * 3;
    if (p.role === 'mf') tx += dir * 3;
  } else {
    tx = p.hx + ball.x * 0.5 - dir * 1; tz = p.hz * 0.75 + ball.z * 0.3;
    const m = p.mark;
    if (m) { const gx = -dir * FL, dx = gx - m.x, dz = -m.z, l = Math.hypot(dx, dz) || 1; tx = tx * 0.35 + (m.x + dx / l * 2.4) * 0.65; tz = tz * 0.35 + (m.z + dz / l * 2.4) * 0.65; }
  }
  return [clamp(tx, -FL + 3, FL - 3), clamp(tz, -FW + 2, FW - 2)];
}
function assignMarks() {
  for (const p of A) p.mark = null;
  for (const t of [0, 1]) {
    if (ball.owner && ball.owner.team === t) continue;
    const dir = DIR[t], threats = A.filter(o => o.team !== t && o.role !== 'gk' && dir * o.x < 4).sort((a, b) => dir * a.x - dir * b.x);
    const free = A.filter(p => p.team === t && p.role !== 'gk' && p.role !== 'fw');
    for (const o of threats) {
      let b = -1, bd = 1e9; free.forEach((p, i) => { const d = d2(p, o); if (d < bd) { bd = d; b = i; } });
      if (b >= 0) { free[b].mark = o; free.splice(b, 1); }
    }
  }
}
function aiMove(p, chaser, second) {
  const dir = DIR[p.team];
  if (p.role === 'gk' && ball.owner !== p) return gkTarget(p);
  if (ball.owner === p) {
    let tz = p.z * 0.5; const n = nearestOpp(p);
    if (n.d < 4.5 && dir * (n.o.x - p.x) > -0.5) tz = p.z + (p.z - n.o.z >= 0 ? 7 : -7);
    if (Math.abs(p.z) > FW - 3) tz = 0;
    return [dir * FL, tz, 1];
  }
  if (ball.passTo === p && !ball.owner) return [ball.x + ball.vx * 0.15, ball.z + ball.vz * 0.15, 1];
  if (ball.owner && ball.owner.team === p.team) return tactical(p, p.team);
  if (p === chaser) { const t = Math.min(0.6, d2(p, ball) / 14); return [ball.x + ball.vx * t, ball.z + ball.vz * t, 1]; }
  if (p === second) { const gx = -dir * FL, dx = gx - ball.x, dz = -ball.z, l = Math.hypot(dx, dz) || 1; return [ball.x + dx / l * 4.5, ball.z + dz / l * 4.5, 1]; }
  return tactical(p, 1 - p.team);
}
function aiAct(p, dt) {
  const dir = DIR[p.team], human = p.team === 0;
  p.hold += dt;
  if (p.role === 'gk') {
    if (p.hold > 0.8) {
      let best = null, bs = -1e9;
      for (const m of A) if (m.team === p.team && m !== p) { const s = Math.min(oppNear(m, p.team), 8) + dir * m.x * 0.08 - d2(p, m) * 0.03; if (s > bs) { bs = s; best = m; } }
      if (best) passTo(p, best); else kick(p, dir, 0, 26, 6);
    }
    return;
  }
  if (p.hold < 0.2) return;
  const gx = dir * FL, dg = Math.hypot(gx - p.x, p.z), n = nearestOpp(p), rate = human ? 2.5 : M.D.shoot;
  if (dg < 21 && Math.abs(p.z) < 13 && (dg < 9 || Math.random() < rate * dt * (n.d < 3 ? 2 : 1))) { aiShoot(p); return; }
  const pressure = n.d < 3.2;
  if ((pressure && Math.random() < 3.5 * dt) || (p.hold > 1.6 && Math.random() < 1.3 * dt)) {
    const m = aiPassTarget(p); if (m) { passTo(p, m); return; }
    if (pressure && -dir * p.x > FL * 0.35 && Math.random() < 0.4) kick(p, dir, rnd(-0.6, 0.6), 27, 7);   // clear it
  }
}
function aiRestart() {
  const p = restart.taker, t = restart.type, dir = DIR[p.team], gx = dir * FL;
  if (t === 'penalty') kick(p, gx - p.x, (Math.random() < 0.5 ? -1 : 1) * (GW - 1.2) + rnd(-0.9, 0.9) - p.z, 27, rnd(1, 3.5));
  else if (t === 'corner') { const tx = dir * (FL - 8), tz = rnd(-4, 4), d = Math.hypot(tx - p.x, tz - p.z); kick(p, tx - p.x, tz - p.z, clamp(d * 0.78, 14, 28), 9); }
  else if (t === 'free' && Math.hypot(gx - p.x, p.z) < 24) aiShoot(p);
  else { const m = aiPassTarget(p, true); if (m) passTo(p, m); else kick(p, dir, 0, 24, 6); }
}

/* ---------- surprises ---------- */
function spawnEvent() {
  const kinds = ['cat', 'kugel', 'cholent', 'mash', 'hat']; if (M.wind) kinds.push('hat', 'hat');
  const k = pick(kinds);
  if (k === 'cat') {
    const side = Math.random() < 0.5 ? -1 : 1, x0 = clamp(ball.x + rnd(-6, 6), -FL + 4, FL - 4);
    const tx = clamp(ball.x + ball.vx + rnd(-3, 3), -FL + 4, FL - 4), dz = -side * (FW * 2 + 6), dx = tx - x0, l = Math.hypot(dx, dz);
    ev.cat = { x: x0, z: side * (FW + 3), vx: dx / l * 14, vz: dz / l * 14, hit: false }; catM.g.visible = true;
    caption(TXT.cat); sfx.meow();
  } else if (k === 'kugel' || k === 'cholent') {
    if (ev.itemM) actors.remove(ev.itemM);
    ev.item = { kind: k, x: clamp(ball.x + rnd(-14, 14), -FL + 5, FL - 5), z: rnd(-FW + 4, FW - 4), t: 16 };
    ev.itemM = makeItem(k); ev.itemM.position.set(ev.item.x, 0, ev.item.z);
    caption(k === 'kugel' ? TXT.kugel : TXT.cholent);
  } else if (k === 'mash') {
    ev.mash = 4.5; freezeT = 1.8; mashM.root.visible = true; caption(TXT.mash, 3000); sfx.whistle(false);
  } else {
    const c = A.filter(p => p.role !== 'gk' && p !== ball.owner && p.hatT <= 0); if (!c.length) return;
    const p = pick(c); p.hatT = 2.3; caption('ל' + p.name + ' עף הכובע!');
  }
}
function updateEvents(dt) {
  if (state === 'play') { ev.next -= dt; if (ev.next <= 0) { ev.next = rnd(26, 45); spawnEvent(); } }
  const c = ev.cat;
  if (c) {
    c.x += c.vx * dt; c.z += c.vz * dt;
    if (state === 'play' && !c.hit && Math.hypot(c.x - ball.x, c.z - ball.z) < 1.2 && ball.y < 1.2 && !(ball.owner && ball.owner.role === 'gk')) {
      c.hit = true; ball.owner = null; ball.vx = c.vx * 0.7 + rnd(-4, 4); ball.vz = c.vz * 0.7 + rnd(-4, 4); ball.vy = 3; ball.shot++; ball.passTo = null;
      for (const p of A) if (d2(p, ball) < 2) p.cool = 0.5;
      caption('החתול חטף את הכדור!'); sfx.meow();
    }
    if (Math.abs(c.z) > FW + 5) { ev.cat = null; catM.g.visible = false; }
  }
  const it = ev.item;
  if (it) {
    it.t -= dt;
    if (state === 'play') for (const p of A) if (Math.hypot(p.x - it.x, p.z - it.z) < 1.3) {
      if (it.kind === 'kugel') { p.boost = 9; p.boostMul = 1.25; p.stamina = 1; caption(p.name + ' אכל קוגל – טורבו!'); sfx.bonus(); }
      else { p.boost = 6; p.boostMul = 0.7; caption(p.name + ' טעם מהצ׳ולנט… כבד לו'); sfx.heavy(); }
      it.t = 0; break;
    }
    if (it.t <= 0) { actors.remove(ev.itemM); ev.item = null; ev.itemM = null; }
  }
  if (ev.mash > 0) { ev.mash -= dt; if (ev.mash <= 0) mashM.root.visible = false; }
}

/* ---------- simulation step ---------- */
function steer(p, tx, tz, max, dt, arrive) {
  let dx = tx - p.x, dz = tz - p.z; const d = Math.hypot(dx, dz);
  let sp = max; if (arrive && d < 1.5) sp = max * d / 1.5;
  if (d > 0.05) { dx = dx / d * sp; dz = dz / d * sp; } else { dx = dz = 0; }
  const k = Math.min(1, dt * 9 * (M.C.grip < 1 ? 0.5 + M.C.grip * 0.5 : 1)); p.vx += (dx - p.vx) * k; p.vz += (dz - p.vz) * k;
}
function maxSpeed(p, mul) {
  let s = p === ctrl && !demo ? 8.7 : p.team === 0 ? 8.5 : M.D.spd + M.teams[1].str * 0.12 + (M.teams[1].spdAdj || 0);
  s *= p.spdMul * M.F.spd * M.C.spd * (mul || 1);
  if (p.role === 'gk' && p !== ctrl) s *= 0.95;
  if (ball.owner === p) s *= 0.93;
  if (p.boost > 0) s *= p.boostMul;
  if (p.cool > 0.25) s *= 0.55;
  return s;
}
function inputDir() {
  let ix = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  let iz = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
  const l = Math.hypot(ix, iz); if (l > 0) { ix /= l; iz /= l; }
  return [ix, iz, l > 0];
}

function update(dt) {
  clock += dt;
  if (!M) return;
  if (state === 'kickoff') { stT -= dt; if (stT <= 0) state = 'play'; }
  if (state === 'goal') { stT -= dt; if (stT <= 0) { celeb = -1; if (overtime) finishMatch(); else placeKickoff(kickTeam); } }
  if (freezeT > 0) freezeT -= dt;
  if (state === 'setpiece') {
    const r = restart; r.t += dt;
    if (!r.ready) {
      const sx = ball.x - r.ax * 0.95, sz = ball.z - r.az * 0.95, k = r.taker;
      if (r.t > 1.1 && (Math.hypot(k.x - sx, k.z - sz) < 0.7 || r.t > 2.6)) {
        k.x = sx; k.z = sz; k.vx = k.vz = 0; k.fx = r.ax; k.fz = r.az; r.ready = true; r.t = 0; ball.owner = k; k.hold = 0;
        if (r.type === 'penalty') for (const p of A) {      // everyone else leaves the box
          if (p === k) continue;
          if (p.role === 'gk' && p.team !== r.team) { p.x = DIR[r.team] * (FL - 0.7); p.z = 0; p.vx = p.vz = 0; continue; }
          if (DIR[r.team] * p.x > FL - BOXD - 1) p.x = DIR[r.team] * (FL - BOXD - 1.5 - Math.random() * 3);
        }
      }
    } else if (r.team === 0 && r.taker === ctrl && !demo) {
      const [ix, iz, mv] = inputDir(); if (mv) { ctrl.fx = ix; ctrl.fz = iz; }
      if (r.t > 9) { const m = humanPassTarget(ctrl); if (m) { passTo(ctrl, m); setCtrl(m); } else kick(ctrl, ctrl.fx, ctrl.fz, 20, 2); }
    } else if (r.t > r.aiT) aiRestart();
  }

  const live = state === 'play', sp = state === 'setpiece';
  if (live || sp) {
    if (live) { if (!overtime) timeLeft -= dt; switchT -= dt; }
    assignMarks();
    const chaser = [null, null], second = [null, null];
    for (const t of [0, 1]) { let bd = 1e9, sd = 1e9; for (const p of A) if (p.team === t && p.role !== 'gk') { const d = d2(p, ball); if (d < bd) { sd = bd; second[t] = chaser[t]; bd = d; chaser[t] = p; } else if (d < sd) { sd = d; second[t] = p; } } }
    if (live) {
      if (ball.owner && ball.owner.team === 0) setCtrl(ball.owner);
      else if (switchT <= 0 && chaser[0] && chaser[0] !== ctrl && !charging) {
        const c = ball.passTo && ball.passTo.team === 0 && !ball.passTo.off ? ball.passTo : chaser[0];
        if (c === ball.passTo || d2(c, ball) + 4 < d2(ctrl, ball) || (ctrl.role === 'gk' && d2(ctrl, ball) > 9)) setCtrl(c);
      }
    }
    for (const p of A) {
      p.cool -= dt; p.lunge -= dt; p.lungeCd -= dt; p.kickT -= dt; p.down -= dt; p.dive -= dt; p.boost -= dt; p.hatT -= dt;
      const sprinting = p === ctrl && live && sprintKey() && p.stamina > 0.03;
      p.stamina = clamp(p.stamina + (sprinting && Math.hypot(p.vx, p.vz) > 3 ? -0.26 / p.stamMul : 0.13) * dt, 0, 1);
      if (p.down > 0 || freezeT > 0 || p.hatT > 0) { p.vx *= 0.8; p.vz *= 0.8; continue; }
      if (sp) {
        const r = restart;
        if (p === r.taker) { if (!r.ready) steer(p, ball.x - r.ax * 0.95, ball.z - r.az * 0.95, 9.5, dt, true); else { p.vx = p.vz = 0; } continue; }
        let tg;
        if (r.type === 'penalty') {
          const ad = DIR[r.team];
          if (p.role === 'gk' && p.team !== r.team) {
            tg = [ad * (FL - 0.7), 0];
            if (r.ready && p === ctrl) { const iz = inputDir()[1]; tg = [ad * (FL - 0.7), clamp(p.z + iz * 3, -GW + 0.6, GW - 0.6)]; }
          } else { tg = p.role === 'gk' ? gkTarget(p) : tactical(p, r.team); if (ad * tg[0] > FL - BOXD - 1.5) tg[0] = ad * (FL - BOXD - 2 - p.idx * 0.4); }
        } else {
          tg = p.role === 'gk' ? gkTarget(p) : tactical(p, r.team);
          if (p.team !== r.team) { const dx = tg[0] - ball.x, dz = tg[1] - ball.z, d = Math.hypot(dx, dz); if (d < 6.5) { const l = d || 1; tg = [ball.x + dx / l * 6.5, ball.z + dz / l * 6.5]; if (d === 0) tg = [ball.x - DIR[r.team] * 6.5, ball.z]; } }
        }
        steer(p, tg[0], tg[1], 8.5, dt, true);
        const v = Math.hypot(p.vx, p.vz); if (v > 0.8) { p.fx = p.vx / v; p.fz = p.vz / v; } else { const dx = ball.x - p.x, dz = ball.z - p.z, l = Math.hypot(dx, dz) || 1; p.fx = dx / l; p.fz = dz / l; }
        continue;
      }
      if (p === ctrl && !demo) {
        const [ix, iz, mv] = inputDir();
        let s = maxSpeed(p, sprinting ? 1.23 : 1); if (p.lunge > 0) s = 15.5;
        if (mv && p.lunge <= 0) { p.fx = ix; p.fz = iz; }
        const mx = p.lunge > 0 ? p.fx : ix, mz = p.lunge > 0 ? p.fz : iz;
        const k = Math.min(1, dt * 12 * (M.C.grip < 1 ? 0.45 + M.C.grip * 0.55 : 1)); p.vx += (mx * s - p.vx) * k; p.vz += (mz * s - p.vz) * k;
        if (charging) {
          if (ball.owner !== p) { charging = false; charge = 0; }
          else { charge = Math.min(1, charge + dt / 0.7); if (charge >= 1) { fullT += dt; if (fullT > 0.35) { charging = false; humanShoot(p, 1); charge = 0; } } else fullT = 0; }
        } else if (kickHeld && ball.owner === p && p.hold > 0.08) { charging = true; charge = 0; fullT = 0; }
        if (ball.owner === p) p.hold += dt;
      } else {
        const ch = chaser[p.team] === ctrl && !demo ? null : chaser[p.team];
        const sc = p.team === 1 && M.D.press && -DIR[1] * ball.x > -6 ? second[1] : (p.team === 0 && chaser[0] === ctrl && -ball.x > 8 ? second[0] : null);
        const tg = aiMove(p, ch, sc);
        steer(p, tg[0], tg[1], maxSpeed(p, tg[2] || 1), dt, ball.owner !== p && p !== ch);
        if (p.role === 'gk' && tg[2] > 1.3 && Math.abs(p.vz) > 5 && p.dive <= 0) { p.dive = 0.45; p.diveDir = Math.sign(p.vz); }
        const v = Math.hypot(p.vx, p.vz);
        if (v > 0.8) { p.fx = p.vx / v; p.fz = p.vz / v; }
        if (p.role === 'gk' && ball.owner !== p && v < 4) { const dx = ball.x - p.x, dz = ball.z - p.z, l = Math.hypot(dx, dz) || 1; p.fx = dx / l; p.fz = dz / l; }
        if (ball.owner === p) aiAct(p, dt);
      }
    }
  } else if (state === 'goal' && celeb >= 0) {
    // the scorers dance in a circle; the others walk home
    const team = A.filter(p => p.team === celeb), cx = clamp(ball.x * 0.55, -FL + 8, FL - 8), n = team.length;
    team.forEach((p, i) => { const a = i / n * 6.283 + clock * 1.6; steer(p, cx + Math.cos(a) * 4.2, Math.sin(a) * 4.2, 10, dt, false); const v = Math.hypot(p.vx, p.vz) || 1; p.fx = p.vx / v; p.fz = p.vz / v; });
    for (const p of A) if (p.team !== celeb) { steer(p, p.hx, p.hz, 4, dt, true); p.down = 0; }
  } else {
    for (const p of players) { p.vx *= 0.85; p.vz *= 0.85; p.kickT -= dt; p.down -= dt; }
  }

  for (const p of A) { p.x = clamp(p.x + p.vx * dt, -FL - 1.5, FL + 1.5); p.z = clamp(p.z + p.vz * dt, -FW - 1.5, FW + 1.5); }
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const a = A[i], b = A[j]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz);
    if (d < 0.95 && d > 0.001) { const push = (0.95 - d) / 2; dx /= d; dz /= d; a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push; }
  }
  // the referee jogs along
  { const tx = clamp(ball.x - 7, -FL + 3, FL - 3), tz = clamp(ball.z - 8, -FW + 2, FW - 2), dx = tx - ref.x, dz = tz - ref.z, d = Math.hypot(dx, dz), s = Math.min(8.5, d * 2), k = Math.min(1, dt * 6);
    ref.vx += ((d > 0.1 ? dx / d * s : 0) - ref.vx) * k; ref.vz += ((d > 0.1 ? dz / d * s : 0) - ref.vz) * k; ref.x += ref.vx * dt; ref.z += ref.vz * dt;
    const bx = ball.x - ref.x, bz = ball.z - ref.z, l = Math.hypot(bx, bz) || 1; ref.fx = bx / l; ref.fz = bz / l; }

  // ball
  if (ball.owner) {
    const p = ball.owner;
    ball.x += (p.x + p.fx * 0.85 - ball.x) * Math.min(1, dt * 18); ball.z += (p.z + p.fz * 0.85 - ball.z) * Math.min(1, dt * 18);
    ball.y = 0.36; ball.vx = p.vx; ball.vz = p.vz; ball.vy = 0;
  } else {
    ball.vy -= 22 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
    const air = ball.y > 0.5;
    if (M.wind) { const w = air ? 0.9 : 0.2; ball.vx += M.wind.x * w * dt; ball.vz += M.wind.z * w * dt; }
    if (ball.y < 0.36) { ball.y = 0.36; if (ball.vy < -2) ball.vy = -ball.vy * M.F.bounce; else ball.vy = 0; const f = Math.exp(-M.F.fr * M.C.fr * dt); ball.vx *= f; ball.vz *= f; }
    else { const f = Math.exp(-0.22 * dt); ball.vx *= f; ball.vz *= f; }
  }
  if (live) {
    const s = Math.sign(ball.x), az = Math.abs(ball.z);
    if (Math.abs(ball.x) > FL + 0.1 && Math.abs(prevBX) <= FL + 0.1) {
      const lastT = ball.last ? ball.last.team : kickTeam, defT = s > 0 ? 1 : 0;
      if (!ball.owner && ((Math.abs(az - GW) < 0.3 && ball.y < GH + 0.3) || (az < GW && Math.abs(ball.y - GH) < 0.3))) {
        ball.x = s * (FL - 0.1); ball.vx *= -0.6; ball.vz += rnd(-3, 3); caption(pick(TXT.post), 1400); sfx.post(); sfx.ooh();
      } else if (az < GW && ball.y < GH) goal(s > 0 ? 0 : 1);
      else if (lastT === defT) setRestart('corner', 1 - defT, s * (FL - 0.7), (ball.z >= 0 ? 1 : -1) * (FW - 0.7), 'קרן ל' + M.teams[1 - defT].name);
      else setRestart('goalkick', defT, s * (FL - 5), 0, 'בעיטת שער');
    } else if (az > FW + 0.1 && Math.abs(ball.x) <= FL + 0.1) {
      const lastT = ball.last ? ball.last.team : kickTeam;
      setRestart('throw', 1 - lastT, clamp(ball.x, -FL + 1, FL - 1), Math.sign(ball.z) * (FW - 0.2), 'חוץ ל' + M.teams[1 - lastT].name);
    } else if (Math.abs(ball.x) > FL + 3.2 || az > FW + 3.2) setRestart('goalkick', ball.x > 0 ? 1 : 0, Math.sign(ball.x || 1) * (FL - 5), 0, 'בעיטת שער');
  } else if (Math.abs(ball.x) > FL && !ball.owner) {     // rolling into the net after a goal
    ball.vx *= 0.85; ball.vz *= 0.85; ball.x = clamp(ball.x, -FL - 2.3, FL + 2.3); if (Math.abs(ball.z) < GW + 0.5) ball.z = clamp(ball.z, -GW + 0.3, GW - 0.3);
  }
  prevBX = ball.x;

  if (state === 'play') {
    if (!ball.owner) {
      let taker = null, td = 1e9;
      for (const p of A) {
        if (p.cool > 0 || p.down > 0 || p.hatT > 0 || freezeT > 0) continue;
        const gk = p.role === 'gk' && inOwnBox(p), d = d2(p, ball);
        if (d > (gk ? 1.75 : 1.05) || ball.y > (gk ? 2.6 : 1.35)) continue;
        const v = Math.hypot(ball.vx, ball.vz), foe = ball.last && ball.last.team !== p.team;
        if (gk && foe && v > 13) {
          if (p.tried === ball.shot) continue; p.tried = ball.shot;
          const skill = p.team === 0 ? 0.77 : Math.min(0.93, M.D.gk + M.teams[1].str * 0.03);
          if (Math.random() > skill) continue;
          p.dive = 0.45; p.diveDir = Math.sign(ball.z - p.z) || 1; sfx.save(); caption(pick(TXT.save), 1500);
          if (v > 22 && Math.random() < 0.5) { ball.vx *= -0.45; ball.vz = ball.vz * 0.4 + rnd(-5, 5); ball.vy = 4; ball.last = p; ball.shot++; p.cool = 0.5; taker = null; break; }
        } else if (!gk && foe && v > 24) { ball.vx *= -0.3; ball.vz *= 0.5; ball.vy = 3; p.cool = 0.35; ball.shot++; ball.last = p; continue; }
        if (d < td) { td = d; taker = p; }
      }
      if (taker) { ball.owner = taker; ball.last = taker; ball.passTo = null; taker.hold = 0; if (taker.team === 0) setCtrl(taker); }
    } else {
      const o = ball.owner;
      if (!(o.role === 'gk' && inOwnBox(o))) for (const q of A) {
        if (q.team === o.team || q.cool > 0 || q.down > 0 || q.hatT > 0 || freezeT > 0) continue;
        const d = d2(q, ball); let win = false;
        if (q === ctrl) {
          if (q.lunge > 0 && d < 1.7 && !q.lungeHit) {
            q.lungeHit = true;
            if (q.fx * o.fx + q.fz * o.fz > 0.55 && Math.random() < 0.5) { foul(q, o, true); break; }
            win = true;
          } else if (d < 1.0 && Math.random() < 1.2 * dt) win = true;
        } else if (d < 1.15) {
          const r = (q.team === 0 ? 2.4 : M.D.steal) * q.tack / o.tack * dt * (o === ctrl && sprintKey() ? 1.25 : 1);
          if (Math.random() < r) { if (Math.random() < (q.team === 0 ? 0.04 : M.D.foul)) { foul(q, o, false); break; } win = true; }
        }
        if (win) { ball.owner = q; ball.last = q; q.hold = 0; o.cool = 0.75; if (q.team === 0) setCtrl(q); if (o === ctrl) { charging = false; charge = 0; } break; }
      }
    }
    if (state === 'play' && timeLeft <= 0 && !overtime) endHalf();
  }
  updateEvents(dt);
}

/* ---------- human actions ---------- */
function kickDown() {
  kickHeld = true;
  if (!M || !ctrl) return;
  if (state === 'setpiece') { if (restart && restart.ready && restart.taker === ctrl && restart.team === 0) { charging = true; charge = 0; fullT = 0; } return; }
  if (state !== 'play') return;
  if (ball.owner === ctrl) { charging = true; charge = 0; fullT = 0; }
  else if (!ball.owner && d2(ctrl, ball) < 2.1 && ball.y < 1.5 && ctrl.cool <= 0 && ctrl.down <= 0) {   // first-time kick of a loose ball
    ctrl.x = ball.x - ctrl.fx * 0.9; ctrl.z = ball.z - ctrl.fz * 0.9; humanShoot(ctrl, 0.45);
  } else if (ctrl.lungeCd <= 0 && ctrl.down <= 0) { ctrl.lunge = 0.24; ctrl.lungeCd = 0.8; ctrl.lungeHit = false; }
}
function kickUp() {
  kickHeld = false;
  if (!charging) return;
  charging = false;
  if (ball.owner === ctrl && (state === 'play' || state === 'setpiece')) humanShoot(ctrl, charge);
  charge = 0;
}
function passPress() {
  if (!M || !ctrl) return;
  const canPlay = state === 'play' || (state === 'setpiece' && restart && restart.ready && restart.taker === ctrl && restart.team === 0);
  if (!canPlay) return;
  if (ball.owner === ctrl) { const m = humanPassTarget(ctrl); if (m) { charging = false; charge = 0; passTo(ctrl, m); setCtrl(m); } }
  else if (state === 'play') {
    let best = null, bd = 1e9;
    for (const p of A) if (p.team === 0 && p !== ctrl && p.role !== 'gk') { const d = d2(p, ball); if (d < bd) { bd = d; best = p; } }
    if (best) { setCtrl(best); switchT = 1.5; }
  }
}

/* ---------- drawing ---------- */
function poseBody(m, o, dt) {      // o: x,z,vx,vz,fx,fz,phase + optional state
  const v = Math.hypot(o.vx, o.vz);
  m.root.position.set(o.x, 0, o.z);
  const ty = Math.atan2(o.fx, o.fz); let dy = ty - m.body.rotation.y; while (dy > Math.PI) dy -= 6.2832; while (dy < -Math.PI) dy += 6.2832;
  m.body.rotation.y += dy * Math.min(1, dt * 14);
  o.phase += dt * (2 + v * 1.5);
  const sw = Math.sin(o.phase) * Math.min(1, v / 5) * 0.95;
  m.legL.rotation.x = sw; m.legR.rotation.x = -sw; m.armL.rotation.x = -sw * 0.8; m.armR.rotation.x = sw * 0.8;
  m.armL.rotation.z = m.armR.rotation.z = 0;
  m.tzL.rotation.x = -sw * 0.7; m.tzR.rotation.x = sw * 0.7; m.peL.rotation.x = sw * 0.35; m.peR.rotation.x = -sw * 0.35;
  m.body.position.y = Math.abs(Math.sin(o.phase)) * Math.min(1, v / 6) * 0.1;
  m.body.rotation.x = Math.min(0.2, v * 0.018); m.body.rotation.z = 0;
  m.hat.position.set(0, 0, 0); m.hat.rotation.z = 0;
  return v;
}
function draw(dt) {
  if (M) {
    for (const p of A) {
      const m = p.mesh, v = poseBody(m, p, dt);
      if (p.kickT > 0) m.legR.rotation.x = -1.5 * Math.sin((1 - p.kickT / 0.28) * Math.PI);
      if (p.lunge > 0) { m.body.rotation.x = -1.1; m.body.position.y = -0.35; m.legL.rotation.x = m.legR.rotation.x = -0.4; }
      if (p.down > 0) { m.body.rotation.x = -1.45; m.body.position.y = 0.15; }
      if (p.dive > 0) { m.body.rotation.z = -p.diveDir * 1.1 * Math.sin((1 - p.dive / 0.45) * Math.PI) * (p.fx > 0 ? 1 : -1); m.armL.rotation.x = m.armR.rotation.x = Math.PI; }
      if (freezeT > 0) { m.legL.rotation.x = m.legR.rotation.x = 0; m.armL.rotation.x = m.armR.rotation.x = 0; m.body.rotation.x = 0; }
      if (p.hatT > 0) { const u = 1 - p.hatT / 2.3, s = Math.sin(u * Math.PI); m.hat.position.set(s * 1.8, s * 3.2, 0); m.hat.rotation.z = u * 12.56; m.armL.rotation.x = m.armR.rotation.x = Math.PI * 0.9; }
      if (p.boost > 0) m.body.position.y += p.boostMul > 1 ? Math.abs(Math.sin(clock * 14)) * 0.12 : -0.06;
      if (celeb === p.team && (state === 'goal' || state === 'end')) {
        m.body.position.y = Math.abs(Math.sin(clock * 8 + p.idx)) * 0.5; m.armL.rotation.x = m.armR.rotation.x = 0; m.armL.rotation.z = -1.5; m.armR.rotation.z = 1.5;
        if (state === 'end') m.body.rotation.y += dt * 4;
      } else if (p.role === 'gk' && ball.owner !== p && v < 2 && p.dive <= 0 && freezeT <= 0) { m.armL.rotation.z = -0.9; m.armR.rotation.z = 0.9; }
    }
    poseBody(refM, ref, dt);
    if (ev.mash > 0) { const u = 1 - ev.mash / 4.5; mashM.root.position.set(-18 + u * 36, 0, -FW - 1.6); mashM.body.rotation.y = Math.PI / 2; mashM.legL.rotation.x = Math.sin(clock * 6) * 0.5; mashM.legR.rotation.x = -Math.sin(clock * 6) * 0.5; }
    if (ev.cat) { catM.g.position.set(ev.cat.x, 0, ev.cat.z); catM.g.rotation.y = Math.atan2(ev.cat.vx, ev.cat.vz); catM.legs.forEach((l, i) => { l.rotation.x = Math.sin(clock * 22 + (i % 2 ? 3.14 : 0)) * 0.8; }); }
    if (ev.itemM) { ev.itemM.rotation.y = clock * 2; ev.itemM.position.y = Math.abs(Math.sin(clock * 3)) * 0.25; }
    if (conf.t > 0) { conf.t -= dt; for (let i = 0; i < conf.n; i++) { conf.v[i * 3 + 1] -= 16 * dt; for (let k = 0; k < 3; k++) conf.a[i * 3 + k] += conf.v[i * 3 + k] * dt; } conf.pts.geometry.attributes.position.needsUpdate = true; if (conf.t <= 0) conf.pts.visible = false; }

    const playing = state !== 'menu' && state !== 'end';
    ring.visible = arrow.visible = playing && ctrl && !ctrl.off;
    if (ctrl) {
      ring.position.x = ctrl.x; ring.position.z = ctrl.z; ring.scale.setScalar(1 + Math.sin(clock * 6) * 0.06);
      arrow.position.set(ctrl.x, 3.4 + Math.sin(clock * 5) * 0.15, ctrl.z); arrow.rotation.y = clock * 2;
      const showAim = playing && ball.owner === ctrl && (charging || (state === 'setpiece' && restart && restart.ready));
      aim.visible = !!showAim;
      if (showAim) { aim.position.x = ball.x; aim.position.z = ball.z; aim.rotation.y = Math.atan2(ctrl.fx, ctrl.fz); aim.scale.y = 2.5 + charge * 7; aim.material.color.setHSL(0.33 - charge * 0.33, 1, 0.6); }
    }
    ballM.m.position.set(ball.x, ball.y, ball.z);
    if (Math.hypot(ball.vx, ball.vz) > 0.2) { ballM.m.rotation.z -= ball.vx * dt * 2.6; ballM.m.rotation.x += ball.vz * dt * 2.6; }
    ballM.sh.position.x = ball.x; ballM.sh.position.z = ball.z; ballM.sh.scale.setScalar(Math.max(0.4, 1 - ball.y * 0.12));
    if (crowd) crowd.position.y = celeb >= 0 ? Math.abs(Math.sin(clock * 8)) * 0.35 : Math.sin(clock * 2) * 0.03;
  }
  // camera
  const menu = state === 'menu' || !M, z = ZOOMS[zoomI];
  const still = state === 'setpiece';
  const tx = menu ? Math.sin(clock * 0.25) * 14 : clamp(ball.x + (still ? 0 : ball.vx * 0.25), -FL + 7, FL - 7);
  const tz = menu ? 0 : clamp(ball.z * 0.8 + (still ? 0 : ball.vz * 0.1), -FW + 11, FW - 3);
  camX += (tx - camX) * Math.min(1, dt * 3.2); camZ += (tz - camZ) * Math.min(1, dt * 3.2);
  const k = Math.max(1, 1.7 / cam.aspect);
  cam.position.set(camX, z[0] * k, camZ + z[1] * k); cam.lookAt(camX, 0, camZ + 1.5);
  updateWeather(dt, clock, camX, camZ, M && M.wind);
  renderer.render(scene, cam);
  if (M && state !== 'menu') drawHud();
}
const tagV = new T.Vector3();
function drawHud() {
  // name tag over the controlled player
  const tag = $('tag');
  if (ctrl && !ctrl.off && state !== 'end') {
    tagV.set(ctrl.x, 4.3, ctrl.z).project(cam);
    tag.style.left = ((tagV.x + 1) / 2 * window.innerWidth) + 'px'; tag.style.top = ((1 - tagV.y) / 2 * window.innerHeight) + 'px';
    const t = fullName(ctrl); if (tag.textContent !== t) tag.textContent = t; tag.style.opacity = 1;
    $('stami').style.width = (ctrl.stamina * 100) + '%'; $('stami').style.background = ctrl.stamina < 0.25 ? '#e5482f' : '#7ee081';
  } else tag.style.opacity = 0;
  // mini map
  const cv = $('mini'), g = cv.getContext('2d'), W = cv.width, H = cv.height, sx = W / (FL * 2 + 4), sz = H / (FW * 2 + 4);
  const X = x => (x + FL + 2) * sx, Z = z => (z + FW + 2) * sz;
  g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2;
  g.strokeRect(X(-FL), Z(-FW), FL * 2 * sx, FW * 2 * sz); g.beginPath(); g.moveTo(X(0), Z(-FW)); g.lineTo(X(0), Z(FW)); g.stroke();
  for (const p of A) { g.fillStyle = M.teams[p.team].css; g.beginPath(); g.arc(X(p.x), Z(p.z), p === ctrl ? 8 : 6, 0, 7); g.fill(); if (p === ctrl) { g.strokeStyle = '#ffe14a'; g.lineWidth = 3; g.stroke(); } }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(X(ball.x), Z(ball.z), 5, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
}
