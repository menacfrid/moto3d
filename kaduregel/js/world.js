'use strict';
/* Scene: pitch, stands, weather, and the cartoon bodies. */

const T = THREE;
const $ = id => document.getElementById(id);
const FL = 42, FW = 26, GW = 5, GH = 2.8, BOXD = 12, BOXW = 13, SPOT = 9;   // half length/width, goal, penalty box
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const lam = c => new T.MeshLambertMaterial({ color: c });

const canvas = $('c');
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new T.Scene();
scene.background = new T.Color(0x9fd4ff);
scene.fog = new T.Fog(0x9fd4ff, 90, 190);
const cam = new T.PerspectiveCamera(42, 1, 0.5, 400);
const hemi = new T.HemisphereLight(0xffffff, 0x6f8f5f, 0.85); scene.add(hemi);
const sun = new T.DirectionalLight(0xfff2d6, 0.75); sun.position.set(-20, 40, 25); scene.add(sun);
const world = new T.Group(), actors = new T.Group(); scene.add(world, actors);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  cam.aspect = w / h; cam.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

function clearGroup(g) {
  while (g.children.length) {
    const c = g.children[g.children.length - 1]; g.remove(c);
    c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  }
}

let crowd = null, weather = null, windFlag = null;

function buildWorld(fieldKey, condKey) {
  clearGroup(world); crowd = null; weather = null; windFlag = null;
  const F = FIELDS[fieldKey], C = CONDS[condKey], snow = condKey === 'snow', night = condKey === 'night';
  scene.background.setHex(C.sky); scene.fog.color.setHex(C.sky);
  hemi.intensity = C.hemi; sun.intensity = C.sun; sun.color.setHex(night ? 0xbfd0ff : 0xfff2d6);
  const add = m => { world.add(m); return m; };
  const box = (w, h, d, x, y, z, m) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return add(b); };

  // pitch texture
  const S = 14, PW = FL * 2 + 8, PH = FW * 2 + 8, cv = document.createElement('canvas');
  cv.width = PW * S; cv.height = PH * S;
  const g = cv.getContext('2d'), X = x => (x + PW / 2) * S, Z = z => (z + PH / 2) * S;
  g.fillStyle = F.b; g.fillRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? F.a : F.b; g.fillRect(X(-FL + i * 6), Z(-FW), 6 * S, FW * 2 * S); }
  if (fieldKey === 'sand') { g.fillStyle = 'rgba(120,90,40,.12)'; for (let i = 0; i < 900; i++) g.fillRect(Math.random() * cv.width, Math.random() * cv.height, 3, 3); }
  if (fieldKey === 'asphalt') { g.fillStyle = 'rgba(0,0,0,.1)'; for (let i = 0; i < 700; i++) g.fillRect(Math.random() * cv.width, Math.random() * cv.height, 4, 2); }
  if (snow) { g.fillStyle = 'rgba(255,255,255,.78)'; g.fillRect(0, 0, cv.width, cv.height); }
  if (condKey === 'rain') { g.fillStyle = 'rgba(10,30,60,.18)'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = 'rgba(190,215,240,.35)'; for (let i = 0; i < 16; i++) { g.beginPath(); g.ellipse(Math.random() * cv.width, Math.random() * cv.height, rnd(20, 50), rnd(8, 18), 0, 0, 7); g.fill(); } }
  g.strokeStyle = g.fillStyle = snow ? '#d33' : F.line; g.lineWidth = 3.5;
  g.strokeRect(X(-FL), Z(-FW), FL * 2 * S, FW * 2 * S);
  g.beginPath(); g.moveTo(X(0), Z(-FW)); g.lineTo(X(0), Z(FW)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 7 * S, 0, 7); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 5, 0, 7); g.fill();
  for (const s of [-1, 1]) {
    g.strokeRect(Math.min(X(s * FL), X(s * (FL - BOXD))), Z(-BOXW), BOXD * S, BOXW * 2 * S);
    g.strokeRect(Math.min(X(s * FL), X(s * (FL - 4.5))), Z(-7.5), 4.5 * S, 15 * S);
    g.beginPath(); g.arc(X(s * (FL - SPOT)), Z(0), 4.5, 0, 7); g.fill();
    g.beginPath(); g.arc(X(s * (FL - SPOT)), Z(0), 7 * S, s > 0 ? Math.PI * 0.64 : -Math.PI * 0.36, s > 0 ? Math.PI * 1.36 : Math.PI * 0.36); g.stroke();
    for (const k of [-1, 1]) { g.beginPath(); g.arc(X(s * FL), Z(k * FW), 1.2 * S, 0, 7); g.stroke(); }
  }
  const tex = new T.CanvasTexture(cv); tex.anisotropy = 4;
  const pitch = add(new T.Mesh(new T.PlaneGeometry(PW, PH), new T.MeshLambertMaterial({ map: tex })));
  pitch.rotation.x = -Math.PI / 2;
  const yard = add(new T.Mesh(new T.PlaneGeometry(600, 600), lam(snow ? 0xeef2f5 : F.out)));
  yard.rotation.x = -Math.PI / 2; yard.position.y = -0.05;

  // goals and corner flags
  const post = lam(0xffffff), net = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, side: T.DoubleSide });
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      const p = add(new T.Mesh(new T.CylinderGeometry(0.14, 0.14, GH, 8), post)); p.position.set(s * FL, GH / 2, k * GW);
      const side = add(new T.Mesh(new T.PlaneGeometry(2.6, GH), net)); side.position.set(s * (FL + 1.3), GH / 2, k * GW);
      const fp = add(new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1.8, 6), post)); fp.position.set(s * FL, 0.9, k * FW);
      const fl = add(new T.Mesh(new T.PlaneGeometry(0.7, 0.45), new T.MeshBasicMaterial({ color: 0xf2b632, side: T.DoubleSide }))); fl.position.set(s * FL - s * 0.35, 1.55, k * FW);
    }
    const bar = add(new T.Mesh(new T.CylinderGeometry(0.14, 0.14, GW * 2 + 0.28, 8), post)); bar.rotation.x = Math.PI / 2; bar.position.set(s * FL, GH, 0);
    const back = add(new T.Mesh(new T.PlaneGeometry(GW * 2, GH), net)); back.rotation.y = Math.PI / 2; back.position.set(s * (FL + 2.6), GH / 2, 0);
    const top = add(new T.Mesh(new T.PlaneGeometry(2.6, GW * 2), net)); top.rotation.x = Math.PI / 2; top.position.set(s * (FL + 1.3), GH, 0);
  }

  // stands and crowd on the far side
  const L = FL * 2 + 4, stone = lam(snow ? 0xdfe3e6 : 0xb9ad92), z0 = -FW - 4;
  for (let r = 0; r < 5; r++) box(L, r + 1, 2, 0, (r + 1) / 2, z0 - r * 2, stone);
  crowd = new T.Group(); add(crowd);
  const per = 62, n = per * 5;
  const mk = (geo, c) => { const im = new T.InstancedMesh(geo, lam(c), n); crowd.add(im); return im; };
  const body = mk(new T.BoxGeometry(0.75, 0.95, 0.5), 0x1b1c22), shirt = mk(new T.BoxGeometry(0.22, 0.6, 0.06), 0xffffff),
    head = mk(new T.SphereGeometry(0.3, 8, 6), 0xe9b98f), beard = mk(new T.SphereGeometry(0.24, 8, 6), 0x4a3524),
    brim = mk(new T.CylinderGeometry(0.48, 0.48, 0.06, 12), 0x0d0d10), crown = mk(new T.CylinderGeometry(0.28, 0.31, 0.3, 12), 0x0d0d10);
  const m4 = new T.Matrix4(); let i = 0;
  for (let r = 0; r < 5; r++) for (let k = 0; k < per; k++) {
    const x = -L / 2 + (k + 0.5) * (L / per) + rnd(-0.2, 0.2), y = 1 + r, z = z0 - r * 2;
    m4.makeTranslation(x, y + 0.48, z); body.setMatrixAt(i, m4);
    m4.makeTranslation(x, y + 0.6, z + 0.26); shirt.setMatrixAt(i, m4);
    m4.makeTranslation(x, y + 1.2, z); head.setMatrixAt(i, m4);
    m4.makeTranslation(x, y + 1.03, z + 0.13); beard.setMatrixAt(i, m4);
    m4.makeTranslation(x, y + 1.44, z); brim.setMatrixAt(i, m4);
    m4.makeTranslation(x, y + 1.6, z); crown.setMatrixAt(i, m4);
    i++;
  }

  // the yeshiva building with a banner
  const bz = z0 - 13;
  box(L + 10, 18, 4, 0, 9, bz, lam(night ? 0x8d8571 : 0xefe2c4)); box(L + 12, 1, 5, 0, 18.5, bz, lam(0xa8482f));
  const win = night ? new T.MeshBasicMaterial({ color: 0xffe9a3 }) : lam(0x6aa7d8);
  for (let k = -7; k <= 7; k++) box(3, 3.6, 0.2, k * 6, 14, bz + 2.05, win);
  const bc = document.createElement('canvas'); bc.width = 2048; bc.height = 150;
  const b2 = bc.getContext('2d');
  b2.fillStyle = '#14326b'; b2.fillRect(0, 0, 2048, 150); b2.strokeStyle = '#f2b632'; b2.lineWidth = 10; b2.strokeRect(8, 8, 2032, 134);
  b2.fillStyle = '#fff'; b2.font = 'bold 86px "Secular One", Rubik, Arial, sans-serif'; b2.textAlign = 'center'; b2.textBaseline = 'middle'; b2.direction = 'rtl';
  b2.fillText('ברוכים הבאים ל' + F.name + '  ✦  משחקים רק אחרי הסדר!', 1024, 80);
  const ban = add(new T.Mesh(new T.PlaneGeometry(60, 4.4), new T.MeshBasicMaterial({ map: new T.CanvasTexture(bc) }))); ban.position.set(0, 9.2, bz + 2.1);

  for (const [x, z] of [[-FL - 9, -16], [-FL - 11, 0], [-FL - 9, 16], [FL + 9, -16], [FL + 11, 0], [FL + 9, 16]]) {
    const tr = add(new T.Mesh(new T.CylinderGeometry(0.4, 0.5, 3, 8), lam(0x7a5230))); tr.position.set(x, 1.5, z);
    const lf = add(new T.Mesh(new T.SphereGeometry(2.8, 10, 8), lam(snow ? 0xf4f7f9 : 0x3c9a4b))); lf.position.set(x, 4.8, z);
  }
  if (night) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(0.5, 16, 0.5, sx * (FL + 5), 8, sz * (FW + 5), lam(0x555b66));
    box(4, 2, 0.6, sx * (FL + 5), 16.5, sz * (FW + 5), new T.MeshBasicMaterial({ color: 0xfffbe0 }));
  }
  if (condKey === 'rain' || snow) {
    const rain = !snow, cnt = rain ? 2200 : 900, a = new Float32Array(cnt * 3);
    for (let k = 0; k < cnt; k++) { a[k * 3] = rnd(-50, 50); a[k * 3 + 1] = rnd(0, 30); a[k * 3 + 2] = rnd(-36, 30); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(a, 3));
    const pts = add(new T.Points(geo, new T.PointsMaterial({ color: rain ? 0xcfe2f5 : 0xffffff, size: rain ? 0.13 : 0.34, transparent: true, opacity: 0.85 })));
    pts.frustumCulled = false; weather = { rain, pts, a, cnt };
  }
  if (condKey === 'wind') {
    box(0.16, 7, 0.16, 0, 3.5, -FW - 2.2, lam(0xffffff));
    windFlag = new T.Group(); windFlag.position.set(0, 6.4, -FW - 2.2); add(windFlag);
    const fm = new T.Mesh(new T.PlaneGeometry(2.6, 1.2), new T.MeshBasicMaterial({ color: 0xe5482f, side: T.DoubleSide })); fm.position.x = 1.3; windFlag.add(fm);
  }
}
function updateWeather(dt, t, cx, cz, wind) {
  if (weather) {
    const a = weather.a, sp = weather.rain ? 40 : 6;
    for (let k = 0; k < weather.cnt; k++) { a[k * 3 + 1] -= sp * dt; if (!weather.rain) a[k * 3] += Math.sin(t + k) * dt; if (a[k * 3 + 1] < 0) a[k * 3 + 1] += 30; }
    weather.pts.position.set(cx, 0, cz); weather.pts.geometry.attributes.position.needsUpdate = true;
  }
  if (windFlag && wind) { windFlag.rotation.y = -Math.atan2(wind.z, wind.x) + Math.sin(t * 9) * 0.15; }
}

/* ---------- cartoon bodies ---------- */
const SKIN = [0xe9b98f, 0xdaa57c, 0xf1c8a2, 0xc98f66, 0xe2b089, 0xedc19a, 0xd9a882];
function makeBody(o) {   // o: { vest, beard (0..2), idx, gk, ref, scale }
  const root = new T.Group(), body = new T.Group(); root.add(body);
  const sh = new T.Mesh(new T.CircleGeometry(0.62, 16), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; root.add(sh);
  const black = lam(0x15151a), white = lam(0xffffff), idx = o.idx || 0;
  const legG = new T.BoxGeometry(0.3, 0.85, 0.32); legG.translate(0, -0.42, 0);
  const legL = new T.Mesh(legG, black), legR = new T.Mesh(legG, black);
  legL.position.set(-0.19, 0.85, 0); legR.position.set(0.19, 0.85, 0);
  const shoeG = new T.BoxGeometry(0.32, 0.16, 0.5), shoeM = lam(0x30303a);
  for (const l of [legL, legR]) { const s = new T.Mesh(shoeG, shoeM); s.position.set(0, -0.8, 0.1); l.add(s); }
  const torso = new T.Mesh(new T.BoxGeometry(0.84, 0.95, 0.48), lam(o.vest)); torso.position.y = 1.3;
  const coat = new T.Mesh(new T.BoxGeometry(0.86, o.long ? 0.7 : 0.3, 0.5), black); coat.position.y = o.long ? 0.75 : 0.92;
  const collar = new T.Mesh(new T.BoxGeometry(0.4, 0.14, 0.5), white); collar.position.y = 1.78;
  const tzG = new T.BoxGeometry(0.06, 0.42, 0.06); tzG.translate(0, -0.21, 0);
  const tzL = new T.Mesh(tzG, white), tzR = new T.Mesh(tzG, white);
  tzL.position.set(-0.32, 0.86, 0.27); tzR.position.set(0.32, 0.86, 0.27);
  const armG = new T.BoxGeometry(0.22, 0.75, 0.24); armG.translate(0, -0.34, 0);
  const armL = new T.Mesh(armG, white), armR = new T.Mesh(armG, white);
  armL.position.set(-0.54, 1.72, 0); armR.position.set(0.54, 1.72, 0);
  const skin = lam(SKIN[idx % SKIN.length]);
  for (const a of [armL, armR]) { const h = new T.Mesh(new T.BoxGeometry(0.2, 0.18, 0.22), o.gk ? lam(0xffe14a) : skin); h.position.y = -0.78; if (o.gk) h.scale.set(1.4, 1.3, 1.4); a.add(h); }
  const head = new T.Mesh(new T.SphereGeometry(0.31, 12, 10), skin); head.position.y = 2.07;
  const bl = BEARD_LEN[o.beard], beardM = lam(BEARDS[o.beard][idx % 7]);
  const beard = new T.Mesh(new T.SphereGeometry(0.25, 10, 8), beardM);
  beard.scale.set(1, bl, 0.85); beard.position.set(0, 1.9 - (bl - 1) * 0.13, 0.13);
  const peG = new T.CylinderGeometry(0.05, 0.04, 0.38, 6); peG.translate(0, -0.19, 0);
  const peL = new T.Mesh(peG, beardM), peR = new T.Mesh(peG, beardM);
  peL.position.set(-0.3, 2.14, 0.1); peR.position.set(0.3, 2.14, 0.1);
  const eyeM = lam(0x111111), eyeG = new T.SphereGeometry(0.04, 6, 6);
  const eL = new T.Mesh(eyeG, eyeM), eR = new T.Mesh(eyeG, eyeM); eL.position.set(-0.11, 2.12, 0.28); eR.position.set(0.11, 2.12, 0.28);
  const hat = new T.Group();
  const brim = new T.Mesh(new T.CylinderGeometry(0.52, 0.52, 0.06, 16), black); brim.position.y = 2.33;
  const crown = new T.Mesh(new T.CylinderGeometry(0.3, 0.33, 0.32, 16), black); crown.position.y = 2.5;
  const band = new T.Mesh(new T.CylinderGeometry(0.335, 0.335, 0.07, 16), lam(o.ref ? 0xf2d21f : 0x2a2a30)); band.position.y = 2.39;
  hat.add(brim, crown, band);
  const kippa = new T.Mesh(new T.SphereGeometry(0.24, 10, 6, 0, 6.3, 0, 1.2), black); kippa.position.y = 2.16;
  body.add(legL, legR, torso, coat, collar, tzL, tzR, armL, armR, head, beard, peL, peR, eL, eR, kippa, hat);
  if (o.scale) root.scale.setScalar(o.scale);
  actors.add(root);
  return { root, body, legL, legR, armL, armR, tzL, tzR, peL, peR, hat };
}
function makeCat() {
  const g = new T.Group(), o = lam(0xe58a2e), d = lam(0x9c5514);
  const b = new T.Mesh(new T.BoxGeometry(0.4, 0.38, 1.0), o); b.position.y = 0.5;
  const h = new T.Mesh(new T.BoxGeometry(0.42, 0.4, 0.4), o); h.position.set(0, 0.72, 0.6);
  const tail = new T.Mesh(new T.BoxGeometry(0.1, 0.6, 0.1), d); tail.position.set(0, 0.85, -0.5); tail.rotation.x = -0.5;
  g.add(b, h, tail);
  for (const x of [-0.13, 0.13]) { const e = new T.Mesh(new T.ConeGeometry(0.09, 0.2, 4), d); e.position.set(x, 1.0, 0.6); g.add(e); }
  const legs = [];
  for (const [x, z] of [[-0.14, 0.35], [0.14, 0.35], [-0.14, -0.35], [0.14, -0.35]]) { const lg = new T.BoxGeometry(0.1, 0.34, 0.1); lg.translate(0, -0.17, 0); const l = new T.Mesh(lg, d); l.position.set(x, 0.34, z); g.add(l); legs.push(l); }
  g.visible = false; actors.add(g); return { g, legs };
}
function makeItem(kind) {
  const g = new T.Group();
  if (kind === 'kugel') {
    const k = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 0.45, 18), lam(0xd9952b)); k.position.y = 0.6;
    const top = new T.Mesh(new T.CylinderGeometry(0.72, 0.72, 0.08, 18), lam(0x8a4f14)); top.position.y = 0.86; g.add(k, top);
  } else {
    const pot = new T.Mesh(new T.CylinderGeometry(0.6, 0.5, 0.7, 16), lam(0x6b2a22)); pot.position.y = 0.6;
    const lid = new T.Mesh(new T.CylinderGeometry(0.64, 0.64, 0.08, 16), lam(0x3a3a40)); lid.position.y = 0.99;
    const knob = new T.Mesh(new T.SphereGeometry(0.1, 8, 6), lam(0x15151a)); knob.position.y = 1.08; g.add(pot, lid, knob);
  }
  const halo = new T.Mesh(new T.RingGeometry(0.9, 1.15, 24), new T.MeshBasicMaterial({ color: kind === 'kugel' ? 0xffe14a : 0x9a5a3a, side: T.DoubleSide, transparent: true, opacity: 0.8 }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.05; g.add(halo);
  actors.add(g); return g;
}
function makeBallMesh() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#1b1b1f';
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(i * 22 + (j % 2 ? 11 : 0) + 6, j * 22 + 10, 6.5, 0, 7); g.fill(); }
  const m = new T.Mesh(new T.SphereGeometry(0.36, 16, 12), new T.MeshLambertMaterial({ map: new T.CanvasTexture(cv) }));
  const sh = new T.Mesh(new T.CircleGeometry(0.4, 14), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; actors.add(m, sh); return { m, sh };
}
function makeConfetti() {
  const n = 160, a = new Float32Array(n * 3), col = new Float32Array(n * 3), v = new Float32Array(n * 3), c = new T.Color();
  for (let i = 0; i < n; i++) { c.setHSL(Math.random(), 0.9, 0.6); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; a[i * 3 + 1] = -5; }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(a, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const pts = new T.Points(geo, new T.PointsMaterial({ size: 0.4, vertexColors: true })); pts.frustumCulled = false; pts.visible = false; actors.add(pts);
  return { pts, a, v, n, t: 0 };
}
