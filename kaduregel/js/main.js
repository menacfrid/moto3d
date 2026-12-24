'use strict';
/* Main loop, keyboard and mouse, pause, and start-up. */

let lastT = 0, hudT = 0;
function frame(t) {
  const dt = Math.min(0.033, (t - lastT) / 1000 || 0.016); lastT = t;
  if (state !== 'pause') { update(dt); hudT += dt; if (hudT > 0.2) { hudT = 0; if (state === 'play') updHud(); } }
  music(state === 'pause'); draw(state === 'pause' ? 0 : dt);
  requestAnimationFrame(frame);
}

const KICK = ['Space', 'KeyZ', 'Enter', 'NumpadEnter'], PASS = ['KeyX', 'KeyE'];
const MOVE = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
const inGame = () => state === 'play' || state === 'kickoff' || state === 'goal' || state === 'setpiece';

window.addEventListener('keydown', e => {
  if (inGame() && (KICK.includes(e.code) || PASS.includes(e.code) || MOVE.includes(e.code))) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyP' || e.code === 'Escape') { if (state === 'pause') resume(); else if (inGame()) pause(); return; }
  if (!inGame()) return;
  if (e.code === 'KeyM') { musicOn = !musicOn; caption(musicOn ? 'מוזיקה ♪' : 'בלי מוזיקה', 900); }
  if (e.code === 'KeyV') { zoomI = (zoomI + 1) % ZOOMS.length; caption(['מצלמה קרובה', 'מצלמה רגילה', 'מצלמה רחוקה'][zoomI], 900); }
  if (KICK.includes(e.code)) kickDown();
  if (PASS.includes(e.code)) passPress();
});
window.addEventListener('keyup', e => { keys[e.code] = false; if (KICK.includes(e.code)) kickUp(); });
canvas.addEventListener('mousedown', e => { if (!inGame()) return; e.preventDefault(); if (e.button === 0) kickDown(); else if (e.button === 2) passPress(); });
window.addEventListener('mouseup', e => { if (e.button === 0 && kickHeld) kickUp(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; kickHeld = false; charging = false; charge = 0; if (inGame()) pause(); });

function pause() { prevState = state; state = 'pause'; $('pause').classList.add('on'); $('resume').focus(); }
function resume() { initAudio(); state = prevState === 'pause' ? 'play' : prevState; $('pause').classList.remove('on'); lastT = performance.now(); }
$('resume').addEventListener('click', resume);
$('quit').addEventListener('click', () => { $('pause').classList.remove('on'); $('card').style.display = 'none'; showMain(); });

/* keep a running match across a page refresh */
const hot = window.claude && window.claude.hot;
try { if (hot && hot.snapshot) hot.snapshot(() => ({ on: !!M && inGame() || state === 'pause' || state === 'half', cfg: pending, score, half, time: overtime ? 1 : timeLeft })); } catch (e) {}
function boot(d) {
  loadSave();
  buildWorld('grass', 'clear');
  if (d && d.on && d.cfg && TEAMS_DB[d.cfg.opp] && FIELDS[d.cfg.field] && CONDS[d.cfg.cond] && DIFFS[d.cfg.diff] && Array.isArray(d.score)) {
    pending = d.cfg; hideMenu(); newMatch(pending, { score: d.score, half: d.half === 2 ? 2 : 1, time: Math.max(1, +d.time || HALF_TIME) });
    state = 'play'; pause();
  } else showMain();
  requestAnimationFrame(frame);
}
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
