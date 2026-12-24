'use strict';
/* Menus, friendly matches, the league table and the knockout cup. Progress is kept in this browser. */

const SAVE_KEY = 'kaduregel_hasidi_v2';
let save = { diff: 'mid', league: null, cup: null };
let pending = null;                                   // config of the match being played
const friendly = { opp: 1, field: 'grass', cond: 'clear' };

function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && DIFFS[s.diff]) save = Object.assign(save, s); } catch (e) {} }
function storeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

const dot = i => '<span class="dot" style="background:' + TEAMS_DB[i].css + '"></span>';
const tname = i => dot(i) + TEAMS_DB[i].name;
function card(html) { $('menuCard').innerHTML = html; $('menu').classList.add('on'); const b = $('menuCard').querySelector('.go'); if (b) b.focus(); }
function hideMenu() { $('menu').classList.remove('on'); }
function chips(act, list, sel) { return '<div class="row">' + list.map(([v, label]) => '<button class="chip' + (String(v) === String(sel) ? ' sel' : '') + '" data-a="' + act + '" data-v="' + v + '">' + label + '</button>').join('') + '</div>'; }
function randomCond() { return pick(['clear', 'clear', 'clear', 'rain', 'wind', 'snow', 'night']); }

/* ---------- screens ---------- */
function showMain() {
  state = 'menu'; document.body.classList.remove('inmatch');
  card('<h1>כדורגל <span>חסידי</span></h1><p class="sub">שבעה מול שבעה · שמונה קבוצות · גביע אחד</p>' +
    '<div class="modes"><button class="go" data-a="friendly">משחק ידידות</button><button class="go" data-a="league">ליגה</button><button class="go" data-a="cup">טורניר</button></div>' +
    '<div class="lbl">רמת קושי</div>' + chips('diff', Object.keys(DIFFS).map(k => [k, DIFFS[k].name]), save.diff) +
    '<p class="keys"><b>חצים / WASD</b>תנועה<br><b>רווח / Z / עכבר</b>עם הכדור: בעיטה (לחיצה ארוכה = חזקה) · בלי הכדור: תיקול<br><b>X</b>מסירה · בלי הכדור: החלפת שחקן<br><b>Shift</b>ריצה מהירה · <b>V</b>מצלמה · <b>M</b>מוזיקה · <b>P</b>עצירה</p>');
}
function showFriendly() {
  card('<h3>משחק ידידות</h3><div class="lbl">נגד מי?</div>' + chips('f-opp', TEAMS_DB.slice(1).map((t, i) => [i + 1, dot(i + 1) + t.name]), friendly.opp) +
    '<div class="lbl">מגרש</div>' + chips('f-field', Object.keys(FIELDS).map(k => [k, FIELDS[k].name]), friendly.field) +
    '<div class="lbl">מזג אוויר</div>' + chips('f-cond', Object.keys(CONDS).map(k => [k, CONDS[k].name]), friendly.cond) +
    '<button class="go" data-a="f-start">שריקת פתיחה!</button><button class="go alt" data-a="main">חזרה</button>');
}
function preMatch(cfg, title, extra) {
  pending = cfg;
  const me = TEAMS_DB[0].roster.map(r => r[0] + ' ' + TRAITS[r[1]].nick).join(' · ');
  card('<h3>' + title + '</h3><div class="vs"><span>' + tname(0) + '</span>נגד<span>' + tname(cfg.opp) + '</span></div>' +
    '<p class="info">' + FIELDS[cfg.field].name + ' · ' + CONDS[cfg.cond].name + (cfg.golden ? ' · בתיקו: גול הזהב' : '') + '</p>' + (extra || '') +
    '<p class="roster">ההרכב שלך: ' + me + '</p>' +
    '<button class="go" data-a="go">שריקת פתיחה!</button><button class="go alt" data-a="main">חזרה לתפריט</button>');
}
function startPending() { initAudio(); hideMenu(); newMatch(pending); }
function showHalf() {
  card('<h3>מחצית!</h3><div class="res">' + score[0] + ' : ' + score[1] + '</div><p class="msg">הפסקה קצרה: כוס תה, עוגייה, וחוזרים למגרש.</p><button class="go" data-a="half2">למחצית השנייה</button>');
}

/* ---------- league ---------- */
function newLeague() { save.league = { round: 0, table: TEAMS_DB.map(() => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 })) }; storeSave(); }
function fixtures(r) {
  const o = [6, 5, 2, 4, 3, 7, 1], arr = [0].concat(o.slice(r), o.slice(0, r)), out = [];   // our opponents get tougher toward the last round
  for (let i = 0; i < 4; i++) out.push([arr[i], arr[7 - i]]);
  return out;
}
function poisson(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L); return k - 1; }
function simGoals(a, b) { const d = TEAMS_DB[a].str - TEAMS_DB[b].str; return [poisson(clamp(1.3 + 0.35 * d, 0.3, 3.5)), poisson(clamp(1.3 - 0.35 * d, 0.3, 3.5))]; }
function applyResult(tb, a, b, ga, gb) {
  const A1 = tb[a], B1 = tb[b]; A1.p++; B1.p++; A1.gf += ga; A1.ga += gb; B1.gf += gb; B1.ga += ga;
  if (ga > gb) { A1.w++; B1.l++; } else if (gb > ga) { B1.w++; A1.l++; } else { A1.d++; B1.d++; }
}
function standings() {
  const tb = save.league.table;
  return tb.map((r, i) => ({ i, r, pts: r.w * 3 + r.d, gd: r.gf - r.ga })).sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.r.gf - a.r.gf || a.i - b.i);
}
function leagueCfg() {
  const L = save.league, opp = fixtures(L.round).find(f => f.includes(0)).find(t => t !== 0);
  return { opp, field: L.round % 2 ? TEAMS_DB[opp].field : 'grass', cond: randomCond(), mode: 'league', diff: save.diff };
}
function showLeague(note) {
  if (!save.league) newLeague();
  const L = save.league, st = standings(), done = L.round >= 7;
  let h = '<h3>ליגת הישיבות</h3>' + (note ? '<p class="info">' + note + '</p>' : '') +
    '<table class="tbl"><tr><th></th><th></th><th>מש׳</th><th>נצ׳</th><th>תיקו</th><th>הפ׳</th><th>שערים</th><th>נק׳</th></tr>' +
    st.map((s, k) => '<tr class="' + (s.i === 0 ? 'me' : '') + '"><td>' + (k + 1) + '</td><td class="n">' + tname(s.i) + '</td><td>' + s.r.p + '</td><td>' + s.r.w + '</td><td>' + s.r.d + '</td><td>' + s.r.l + '</td><td>' + s.r.gf + ':' + s.r.ga + '</td><td><b>' + s.pts + '</b></td></tr>').join('') + '</table>';
  if (done) {
    const champ = st[0].i === 0;
    h += '<p class="msg" style="margin-top:12px">' + (champ ? 'אלופים! הגביע עולה לבית המדרש בשירה ובריקודים.' : 'העונה נגמרה. האלופה: ' + TEAMS_DB[st[0].i].name + '. בעונה הבאה – אנחנו!') + '</p><button class="go" data-a="l-new">עונה חדשה</button>';
  } else {
    const opp = fixtures(L.round).find(f => f.includes(0)).find(t => t !== 0);
    h += '<button class="go" data-a="l-play">מחזור ' + (L.round + 1) + ' מתוך 7: נגד ' + TEAMS_DB[opp].name + '</button><button class="go alt" data-a="l-new">להתחיל עונה מחדש</button>';
  }
  card(h + '<button class="go alt" data-a="main">חזרה</button>');
}

/* ---------- cup ---------- */
function newCup() {
  const o = [1, 2, 3, 4, 5, 6, 7]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  o.splice(Math.floor(Math.random() * 8), 0, 0);
  save.cup = { round: 0, alive: o, log: [], out: false, won: false }; storeSave();
}
function cupOpp() { const a = save.cup.alive, i = a.indexOf(0); return a[i ^ 1]; }
function showCup() {
  if (!save.cup) newCup();
  const c = save.cup;
  let h = '<h3>טורניר הגביע</h3>';
  if (c.log.length) h += '<div class="brk">' + c.log.slice(-6).join('<br>') + '</div>';
  if (c.won) h += '<p class="msg">הגביע שלנו! מזל טוב לבחורים.</p><button class="go" data-a="c-new">טורניר חדש</button>';
  else if (c.out) h += '<p class="msg">הודחנו מהטורניר. גם זו לטובה.</p><button class="go" data-a="c-new">טורניר חדש</button>';
  else {
    h += '<div class="lbl">' + TXT.rounds[c.round] + '</div><div class="brk">';
    for (let i = 0; i < c.alive.length; i += 2) h += (c.alive[i] === 0 || c.alive[i + 1] === 0 ? '<b>' : '') + tname(c.alive[i]) + ' נגד ' + tname(c.alive[i + 1]) + (c.alive[i] === 0 || c.alive[i + 1] === 0 ? '</b>' : '') + '<br>';
    h += '</div><button class="go" data-a="c-play">' + TXT.rounds[c.round] + ': נגד ' + TEAMS_DB[cupOpp()].name + '</button><button class="go alt" data-a="c-new">טורניר חדש</button>';
  }
  card(h + '<button class="go alt" data-a="main">חזרה</button>');
}

/* ---------- end of a match ---------- */
function matchEnded(sc) {
  const w = sc[0] > sc[1], l = sc[0] < sc[1], cfg = pending || { mode: 'friendly', opp: M.opp };
  let next = 'main', nextLabel = 'חזרה לתפריט';
  if (cfg.mode === 'league' && save.league) {
    const L = save.league;
    for (const [a, b] of fixtures(L.round)) { if (a === 0 || b === 0) continue; const g = simGoals(a, b); applyResult(L.table, a, b, g[0], g[1]); }
    applyResult(L.table, 0, cfg.opp, sc[0], sc[1]); L.round++; storeSave(); next = 'league'; nextLabel = 'לטבלה';
  }
  if (cfg.mode === 'cup' && save.cup) {
    const c = save.cup, win = [], name = TXT.rounds[c.round];
    for (let i = 0; i < c.alive.length; i += 2) {
      const a = c.alive[i], b = c.alive[i + 1];
      if (a === 0 || b === 0) { const o = a === 0 ? b : a; win.push(w ? 0 : o); c.log.push(name + ': ' + TEAMS_DB[0].name + ' ' + sc[0] + ':' + sc[1] + ' ' + TEAMS_DB[o].name); }
      else { let g = simGoals(a, b); if (g[0] === g[1]) g[Math.random() < 0.5 ? 0 : 1]++; win.push(g[0] > g[1] ? a : b); c.log.push(name + ': ' + TEAMS_DB[a].name + ' ' + g[0] + ':' + g[1] + ' ' + TEAMS_DB[b].name); }
    }
    if (!w) c.out = true; else if (win.length === 1) c.won = true; else { c.alive = win; c.round++; }
    storeSave(); next = 'cup'; nextLabel = 'לטורניר';
  }
  setTimeout(() => {
    if (state !== 'end') return;
    $('big').style.display = 'none'; $('card').style.display = 'none';
    card('<h3>' + (w ? 'ניצחון!' : l ? 'הפסד' : 'תיקו') + '</h3><div class="vs" style="direction:ltr"><span>' + tname(0) + '</span><span class="res" style="margin:0 6px">' + sc[0] + ' : ' + sc[1] + '</span><span>' + tname(cfg.opp) + '</span></div>' +
      '<p class="msg">' + (w ? 'מזל טוב! יוצאים בריקוד ניצחון סביב המגרש.' : l ? 'גם זו לטובה. משחק חוזר – אחרי הסדר, כמובן.' : 'כולם יוצאים חברים.') + '</p>' +
      '<button class="go" data-a="' + next + '">' + nextLabel + '</button>');
  }, 1800);
}

/* ---------- clicks ---------- */
$('menuCard').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, v = b.dataset.v;
  initAudio();
  if (a === 'main') showMain();
  else if (a === 'diff') { save.diff = v; storeSave(); showMain(); }
  else if (a === 'friendly') showFriendly();
  else if (a === 'f-opp') { friendly.opp = +v; showFriendly(); }
  else if (a === 'f-field') { friendly.field = v; showFriendly(); }
  else if (a === 'f-cond') { friendly.cond = v; showFriendly(); }
  else if (a === 'f-start') { pending = { opp: friendly.opp, field: friendly.field, cond: friendly.cond, mode: 'friendly', diff: save.diff }; startPending(); }
  else if (a === 'league') showLeague();
  else if (a === 'l-new') { newLeague(); showLeague(); }
  else if (a === 'l-play') preMatch(leagueCfg(), 'מחזור ' + (save.league.round + 1));
  else if (a === 'cup') showCup();
  else if (a === 'c-new') { newCup(); showCup(); }
  else if (a === 'c-play') preMatch({ opp: cupOpp(), field: pick(Object.keys(FIELDS)), cond: randomCond(), mode: 'cup', golden: true, diff: save.diff }, TXT.rounds[save.cup.round]);
  else if (a === 'go') startPending();
  else if (a === 'half2') { hideMenu(); startSecondHalf(); }
});
