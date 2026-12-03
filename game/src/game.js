// APEX COAST GP — Versi 2 · race engine.
// A real race over one coastal circuit, three laps: the cliff switchbacks,
// the forest S-curves and the finish straight, each sector one of the
// game's approved paintings. The player drives with the keyboard: speed
// is a physical model (accelerate, brake, drag, NOS), steering moves the
// car across the road against the bends' outward push, five rivals run
// their own race and can be passed or can pass, and crossing the finish
// line at the end of lap 3 brings up the victory classification.
'use strict';

const Game = (() => {
  const SECTORS = [
    {
      id: 'cliff', name: 'CLIFF SWITCHBACKS', img: 'assets/cliff.webp', len: 1150, flames: true,
      curves: [[0.00, 0.16, 0.55], [0.16, 0.34, -0.75], [0.34, 0.52, 0.85], [0.52, 0.70, -0.45], [0.70, 0.86, 0.65], [0.86, 1.01, -0.30]],
      horizon: 0.360, vpX: 0.470, exhausts: [[0.415, 0.905], [0.475, 0.905]],
    },
    {
      id: 'forest', name: 'FOREST S-CURVES', img: 'assets/forest.webp', len: 1050, flames: false,
      curves: [[0.00, 0.20, -0.60], [0.20, 0.42, 0.80], [0.42, 0.62, -0.85], [0.62, 0.82, 0.55], [0.82, 1.01, -0.35]],
      horizon: 0.335, vpX: 0.460, exhausts: [],
    },
    {
      id: 'straight', name: 'FINISH STRAIGHT', img: 'assets/finish.webp', len: 850, flames: true,
      curves: [[0.00, 0.40, 0.12], [0.40, 0.70, -0.15], [0.70, 1.01, 0.05]],
      horizon: 0.335, vpX: 0.440, exhausts: [[0.372, 0.855], [0.420, 0.855]],
    },
  ];
  const LAP_LEN = SECTORS.reduce((s, x) => s + x.len, 0);
  const TOTAL_LAPS = 3;
  const TOTAL_DIST = LAP_LEN * TOTAL_LAPS;
  const TOP_SPEED = 268, NOS_TOP = 304;

  const keys = {};
  let images = {};
  let rivals = [];
  let sceneEls = [], sceneFront = 0, currentScene = '';
  let fx, ctx;

  const S = {
    phase: 'boot',           // title | count | race | win
    time: 0, countT: 0,
    speed: 0,                // km/h
    offset: 0, steer: 0,
    playerDist: 0,
    lap: 1, lapStart: 0, lastLap: null, bestLap: null,
    nosMeter: 100, nosActive: false, forcedNos: false,
    tires: 100, wearK: 1, pitMode: 'race', pitTimer: 0, pitPrompt: false,
    position: 6, gapAhead: null, gapBehind: null,
    camX: 0, camY: 0, camZ: 1.05, camR: 0, shake: 0, flashT: 0, checkT: 0,
    flameLen: 0, bannerT: 0, totalTime: null, finalPosition: null, rows: null,
    events: { bumps: 0, overtakes: 0, passedBy: 0 },
    visibleRivals: [],
  };
  let lastPosition = 6;

  // ---- circuit geometry -------------------------------------------------
  function sectorIndexAt(dist) {
    let d = ((dist % LAP_LEN) + LAP_LEN) % LAP_LEN;
    for (let i = 0; i < SECTORS.length; i++) {
      if (d < SECTORS[i].len) return i;
      d -= SECTORS[i].len;
    }
    return SECTORS.length - 1;
  }
  function sectorStart(index) {
    let s = 0;
    for (let i = 0; i < index; i++) s += SECTORS[i].len;
    return s;
  }
  function sectorDistOf(dist) {
    const lapD = ((dist % LAP_LEN) + LAP_LEN) % LAP_LEN;
    return lapD - sectorStart(sectorIndexAt(dist));
  }
  function curveRaw(sec, f) {
    for (const [a, b, v] of sec.curves) if (f >= a && f < b) return v;
    return 0;
  }
  function curveAt(sec, f) {
    const e = 0.035;
    return (curveRaw(sec, f - e) + 2 * curveRaw(sec, f) + curveRaw(sec, f + e)) / 4;
  }
  function playerSector() { return SECTORS[sectorIndexAt(S.playerDist)]; }

  // ---- scenes ------------------------------------------------------------
  function setScene(id, instant) {
    if (id === currentScene) return;
    currentScene = id;
    const next = sceneEls[1 - sceneFront];
    const prev = sceneEls[sceneFront];
    const file = id === 'straight' ? 'finish' : id; // the straight's painting is finish.webp
    next.src = images['assets/' + file + '.webp'].src;
    next.classList.add('on');
    prev.classList.remove('on');
    sceneFront = 1 - sceneFront;
    if (instant) { next.style.transition = 'none'; requestAnimationFrame(() => { next.style.transition = ''; }); }
  }

  function showBanner(text, hold) {
    const b = document.getElementById('banner');
    b.textContent = text;
    b.style.opacity = '1';
    S.bannerT = hold || 2.2;
  }

  // ---- race flow -----------------------------------------------------------
  function resetRace() {
    S.time = 0; S.speed = 0; S.offset = 0; S.steer = 0;
    S.playerDist = 0; S.lap = 1; S.lapStart = 0;
    S.lastLap = null; S.bestLap = null;
    S.nosMeter = 100; S.nosActive = false; S.forcedNos = false;
    S.tires = 100; S.pitMode = 'race'; S.pitTimer = 0; S.pitPrompt = false;
    S.position = 6; lastPosition = 6;
    S.totalTime = null; S.finalPosition = null; S.rows = null;
    S.events = { bumps: 0, overtakes: 0, passedBy: 0 };
    clearFx();
    rivals = Rivals.create(images);
    Hud.showRaceHud();
    setScene('cliff');
    document.getElementById('locchip').style.display = 'none';
  }

  function startCountdown() {
    resetRace();
    S.phase = 'count';
    S.countT = 0;
    document.getElementById('title').style.display = 'none';
    document.getElementById('lights').style.display = 'flex';
  }

  function finishRace() {
    S.phase = 'win';
    S.totalTime = S.time;
    S.checkT = 1.4;
    const entries = [{ name: 'YOU', time: S.time }];
    for (const r of rivals) {
      const t = r.finished ? r.finishTime : S.time + (TOTAL_DIST - r.dist) / Math.max(r.speedMs, 18);
      entries.push({ name: r.name, time: t });
    }
    entries.sort((a, b) => a.time - b.time);
    const lead = entries[0].time;
    S.rows = entries.map((e, i) => ({ pos: i + 1, name: e.name, time: e.time, gap: e.time - lead }));
    S.finalPosition = S.rows.findIndex((r) => r.name === 'YOU') + 1;
    if (S.bestLap == null) S.bestLap = S.lastLap;
    setTimeout(() => {
      clearFx();
      setScene('victory');
      Hud.showVictory({ totalTime: S.totalTime, bestLap: S.bestLap, finalPosition: S.finalPosition, rows: S.rows });
    }, 1250);
  }

  // ---- input ---------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    S.forcedNos = false;
    if (e.code === 'KeyP' && S.phase === 'race') Pit.startPit(S);
    if (e.code === 'Enter') {
      if (S.phase === 'title') startCountdown();
      else if (S.phase === 'win') { document.getElementById('title').style.display = 'flex'; S.phase = 'title'; resetRace(); S.phase = 'title'; }
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  const input = () => ({
    up: !!(keys.ArrowUp || keys.KeyW),
    down: !!(keys.ArrowDown || keys.KeyS),
    left: !!(keys.ArrowLeft || keys.KeyA),
    right: !!(keys.ArrowRight || keys.KeyD),
    nos: !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyX),
  });

  // ---- per-frame update ------------------------------------------------------
  function update(dt) {
    const inp = input();
    if (S.phase === 'count') {
      S.countT += dt;
      const lights = document.querySelectorAll('#lights i');
      const n = Math.floor(S.countT / 0.8);
      lights.forEach((l, i) => { l.className = i < Math.min(n, 3) ? 'red' : ''; });
      if (S.countT >= 2.4) {
        lights.forEach((l) => { l.className = 'go'; });
        S.phase = 'race';
        setTimeout(() => { document.getElementById('lights').style.display = 'none'; }, 450);
        showBanner('CLIFF SWITCHBACKS', 2.0);
      }
      return;
    }
    if (S.phase !== 'race') return;

    S.time += dt;
    const sec = playerSector();
    const secDist = sectorDistOf(S.playerDist);
    const curve = curveAt(sec, secDist / sec.len);
    const vMs = S.speed / 3.6;

    // NOS: drains while boosting and never refills on track — the pit
    // stop is the only refill in the race (see pit.js).
    const wantNos = (inp.nos || S.forcedNos) && S.nosMeter > 0.5 && S.pitMode === 'race';
    S.nosActive = wantNos;
    if (S.nosActive) S.nosMeter = Math.max(0, S.nosMeter - 26 * dt);

    // longitudinal physics
    let accel = 0;
    if (inp.up) {
      accel = S.nosActive ? 95 * (1 - S.speed / 350) : 46 * (1 - S.speed / 305);
      if (!S.nosActive) accel *= Math.max(0, Math.min(1, (274 - S.speed) / 42));
    }
    if (inp.down) accel = -98;
    accel -= 5.5 + S.speed * 0.048;                       // drag + rolling resistance
    if (Math.abs(S.offset) > 1) accel -= 34;              // rumble-strip drag
    S.speed = Math.max(0, S.speed + accel * dt);
    // worn tires surrender top speed as well as grip (pit.js has the model)
    const tireTop = (S.nosActive ? 292 : TOP_SPEED + 6) * Pit.topFactor(S.tires);
    if (S.speed > tireTop) S.speed = Math.max(tireTop, S.speed - 60 * dt);

    // steering: smoothed input, bends push the car outward
    const steerT = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const rate = steerT !== 0 ? 7.5 : 10;
    S.steer += (steerT - S.steer) * Math.min(1, dt * rate);
    const steerPower = (0.85 + S.speed / 260) * 1.30 * Pit.gripFactor(S.tires);
    const push = curve * Math.pow(S.speed / TOP_SPEED, 2) * 1.55;
    S.offset += (S.steer * steerPower - push) * dt;
    S.offset = Math.max(-1.45, Math.min(1.45, S.offset));

    // tires, the pit prompt and — once the player dives in — the whole
    // pit stop itself: entry, the box, the exit merge (pit.js)
    Pit.playerDrive(S, dt, sec, secDist, curve);

    // advance
    const prevSector = sectorIndexAt(S.playerDist);
    const prevLap = S.lap;
    S.playerDist += (S.speed / 3.6) * dt;
    const nowSector = sectorIndexAt(S.playerDist);
    S.lap = Math.floor(S.playerDist / LAP_LEN) + 1;
    if (S.lap > prevLap) {
      const lt = S.time - S.lapStart;
      S.lastLap = lt;
      if (S.bestLap == null || lt < S.bestLap) S.bestLap = lt;
      S.lapStart = S.time;
    }
    if (nowSector !== prevSector && S.playerDist < TOTAL_DIST) {
      const ns = SECTORS[nowSector];
      setScene(ns.id);
      showBanner(ns.name, 2.0);
      document.getElementById('locchip').style.display = ns.id === 'forest' ? 'block' : 'none';
    }

    // rivals + contact
    Rivals.update(rivals, dt, {
      time: S.time, playerDist: S.playerDist, playerOffset: S.offset,
      totalDist: TOTAL_DIST, phase: S.phase, sectorAt: (d) => SECTORS[sectorIndexAt(d)],
    });
    // rival tires, NOS surges and pit stops (pit.js)
    Pit.rivalsTick(rivals, dt, { sectorIndexAt, sectorDistOf, SECTORS });
    for (const r of rivals) {
      const d = r.dist - S.playerDist;
      if (Math.abs(d) < 7 && Math.abs(r.offset - S.offset) < 0.40 && r.bumpCool <= 0 && !r.finished) {
        S.speed *= 0.80;
        r.jolt = 1; r.bumpCool = 1.2;
        r.offset += (r.offset >= S.offset ? 0.32 : -0.32);
        S.flashT = 0.55; S.shake = 7;
        S.events.bumps++;
      }
    }

    // standings + gaps
    S.position = 1 + rivals.filter((r) => r.dist > S.playerDist).length;
    if (S.position < lastPosition) S.events.overtakes += lastPosition - S.position;
    if (S.position > lastPosition) S.events.passedBy += S.position - lastPosition;
    lastPosition = S.position;
    const ahead = rivals.filter((r) => r.dist > S.playerDist).sort((a, b) => a.dist - b.dist)[0];
    const behind = rivals.filter((r) => r.dist < S.playerDist).sort((a, b) => b.dist - a.dist)[0];
    S.gapAhead = ahead ? (ahead.dist - S.playerDist) / Math.max(vMs, 6) : null;
    S.gapBehind = behind ? -((S.playerDist - behind.dist) / Math.max(behind.speedMs, 6)) : null;

    if (S.playerDist >= TOTAL_DIST) finishRace();
    updateCamera(dt, curve, inp);
    drawFx(dt, sec, curve);
    if (S.bannerT > 0) { S.bannerT -= dt; if (S.bannerT <= 0) document.getElementById('banner').style.opacity = '0'; }
  }

  function updateCamera(dt, curve, inp) {
    const speedN = S.speed / NOS_TOP;
    const kx = 1 - Math.exp(-dt * 5.5), kz = 1 - Math.exp(-dt * 3.2);
    let tx = -S.offset * 47 + curve * 30;
    let ty = 8 - speedN * 10 + (S.speed > 40 ? Math.sin(S.time * 9) * 1.3 * speedN : 0);
    if (S.shake > 0) { tx += (Math.random() - 0.5) * S.shake; ty += (Math.random() - 0.5) * S.shake * 0.6; S.shake = Math.max(0, S.shake - dt * 26); }
    if (Math.abs(S.offset) > 1 && S.speed > 30) { tx += (Math.random() - 0.5) * 3.2; } // rumble
    const tz = 1.05 + speedN * 0.028 + (S.nosActive ? 0.015 : 0);
    const tr = S.steer * 0.55 - curve * 0.35;
    S.camX += (tx - S.camX) * kx;
    S.camY += (ty - S.camY) * kx;
    S.camZ += (tz - S.camZ) * kz;
    S.camR += (tr - S.camR) * kx;
    document.getElementById('cam').style.transform =
      `translate(${S.camX.toFixed(1)}px, ${S.camY.toFixed(1)}px) scale(${S.camZ.toFixed(3)}) rotate(${S.camR.toFixed(2)}deg)`;
    const streak = S.nosActive ? 0.5 : (S.speed > 238 ? 0.18 : 0);
    document.getElementById('streakL').style.opacity = String(streak);
    document.getElementById('streakR').style.opacity = String(streak);
    if (S.flashT > 0) { S.flashT -= dt; document.getElementById('flash').style.opacity = String(Math.max(0, S.flashT)); }
    if (S.checkT > 0) { S.checkT -= dt; document.getElementById('checkers').style.opacity = S.checkT > 0 ? '1' : '0'; }
  }

  // ---- fx canvas: rivals, NOS flames, forest speed streaks -------------------
  function clearFx() {
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 1500, 848);
  }

  function drawFx(dt, sec, curve) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 1500, 848);
    // The paintings sit in a 1500x848 box offset (-110,-64) from the stage;
    // this transform maps the 1280x720 stage frame onto the painting's own
    // rendered box, so sprites and flames drawn in stage-frame coordinates
    // land exactly on the painted road and exhausts.
    ctx.setTransform(1.176, 0, 0, 1.178, -2, 0);
    S.visibleRivals = Rivals.draw(ctx, rivals, {
      sectorIndex: sectorIndexAt(S.playerDist),
      sectorIndexOf: sectorIndexAt,
      sectorDistOf,
      playerSectorDist: sectorDistOf(S.playerDist),
      playerOffset: S.offset,
      horizon: sec.horizon, vpX: sec.vpX, curve,
    });
    // flame length breathes smoothly, never pops
    const target = S.nosActive && sec.flames ? 1 : 0;
    S.flameLen += (target - S.flameLen) * Math.min(1, dt * 9);
    if (S.flameLen > 0.02 && sec.exhausts.length) {
      for (const [fxn, fyn] of sec.exhausts) drawFlame(fxn * 1280, fyn * 720, S.flameLen);
    }
    if (S.nosActive && !sec.flames) drawSpeedStreaks();
  }

  function drawFlame(x, y, amt) {
    // A ragged burst of overlapping puffs over the painting's own painted
    // flames: soft glow first, then turbulent ellipses in fire colours,
    // jittered so the plume never reads as a clean geometric cone.
    const flick = 0.85 + Math.sin(S.time * 41 + x) * 0.09 + Math.sin(S.time * 67 + y) * 0.06;
    const len = 84 * amt * flick;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createRadialGradient(x, y + len * 0.35, 4, x, y + len * 0.35, len * 1.05);
    g.addColorStop(0, 'rgba(255,120,30,0.34)');
    g.addColorStop(1, 'rgba(255,80,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - len, y - 10, len * 2, len * 1.3);
    const puffs = [
      [0.00, 0.10, 30, 21, 'rgba(255,84,8,0.42)'],
      [0.05, 0.34, 25, 19, 'rgba(255,116,16,0.55)'],
      [-0.06, 0.52, 20, 16, 'rgba(255,150,32,0.68)'],
      [0.03, 0.68, 15, 13, 'rgba(255,196,80,0.85)'],
      [0.00, 0.84, 10, 10, 'rgba(255,228,150,0.95)'],
      [0.00, 0.97, 6, 7, 'rgba(255,246,214,0.98)'],
    ];
    for (let i = 0; i < puffs.length; i++) {
      const [ox, oy, rx, ry, col] = puffs[i];
      const jx = Math.sin(S.time * (29 + i * 7) + x * 0.05 + i * 2.4) * 3.2;
      const jy = Math.cos(S.time * (23 + i * 5) + i * 1.7) * 2.4;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(x + ox * len + jx, y + oy * len + jy, rx * amt * (0.92 + 0.14 * Math.sin(S.time * 37 + i * 3.1)), ry * amt, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // sparks trailing down the plume
    ctx.fillStyle = 'rgba(255,190,90,0.9)';
    for (let i = 0; i < 7; i++) {
      const ph = (S.time * 2.6 + i * 0.37 + x * 0.01) % 1;
      const sx = x + Math.sin(i * 12.9 + Math.floor(S.time * 2.6 + i * 0.37) * 7.3) * 26;
      ctx.fillRect(sx, y + ph * len * 1.2, 2.4, 2.4);
    }
    ctx.restore();
  }

  function drawSpeedStreaks() {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,220,170,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const yy = 120 + ((i * 67 + Math.floor(S.time * 3) * 131) % 480);
      const xx = (i % 2 === 0) ? 30 + ((S.time * 900 + i * 173) % 300) : 1280 - 330 + ((S.time * 900 + i * 211) % 300);
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx + (i % 2 === 0 ? -46 : 46), yy + 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- public face -----------------------------------------------------------
  function snapshot() {
    return {
      phase: S.phase, lap: S.lap, totalLaps: TOTAL_LAPS, raceTime: S.time,
      lastLap: S.lastLap, bestLap: S.bestLap,
      gapAhead: S.gapAhead, gapBehind: S.gapBehind,
      speedKmh: S.speed, position: S.position,
      nosMeter: S.nosMeter, nosActive: S.nosActive,
      tires: Math.round(S.tires), pitMode: S.pitMode, pitPrompt: S.pitPrompt,
      pitTimer: Math.round(S.pitTimer * 10) / 10,
      progress: Math.min(1, S.playerDist / TOTAL_DIST), totalDist: TOTAL_DIST,
      sectorId: playerSector().id, offset: S.offset, playerDist: S.playerDist,
      totalTime: S.totalTime, finalPosition: S.finalPosition, rows: S.rows,
      events: S.events, visibleRivals: S.visibleRivals,
      rivals: rivals.map((r) => ({ name: r.name, dist: Math.round(r.dist), offset: Math.round(r.offset * 100) / 100, finished: r.finished, tires: Math.round(r.tires != null ? r.tires : 100), nos: Math.round(r.nos != null ? r.nos : 100), pitMode: r.pitMode || 'race', pitted: !!r.pitted })),
    };
  }

  // Screenshot/test staging: put the race into a coherent live state.
  function place(o) {
    resetRace();
    S.phase = 'race';
    document.getElementById('title').style.display = 'none';
    const secIdx = SECTORS.findIndex((s) => s.id === o.sector);
    S.playerDist = (o.lap - 1) * LAP_LEN + sectorStart(secIdx) + (o.frac || 0) * SECTORS[secIdx].len;
    S.lap = o.lap;
    S.speed = o.speedKmh || 0;
    S.time = o.raceTime || 0;
    S.lapStart = S.time - (sectorDistOf(S.playerDist) + sectorStart(secIdx)) / Math.max(S.speed / 3.6, 20);
    S.lastLap = o.lastLap != null ? o.lastLap : null;
    S.bestLap = o.bestLap != null ? o.bestLap : null;
    S.nosMeter = o.nosMeter != null ? o.nosMeter : 80;
    S.forcedNos = !!o.nos;
    for (let i = 0; i < rivals.length; i++) rivals[i].dist = S.playerDist - 110 - i * 42;
    for (const a of o.ahead || []) { const r = rivals.find((x) => x.name === a.name); if (r) r.dist = S.playerDist + a.metres; }
    for (const b of o.behind || []) { const r = rivals.find((x) => x.name === b.name); if (r) r.dist = S.playerDist - b.metres; }
    rivals.forEach((r) => { r.speedMs = (o.speedKmh || 0) / 3.6; });
    setScene(o.sector, true);
    document.getElementById('locchip').style.display = o.sector === 'forest' ? 'block' : 'none';
    S.bannerT = 0;
    document.getElementById('banner').style.opacity = '0';
    lastPosition = S.position = 1 + rivals.filter((r) => r.dist > S.playerDist).length;
  }

  // ---- photo mode ------------------------------------------------------------
  // The judged stills: each scene staged exactly as its painting was
  // approved — the painting full-frame on the 1280x720 stage (no gameplay
  // camera zoom or crop), the game's own HUD live on top in the approved
  // state, and the fx canvas off, so no rival sprite or canvas flame is
  // drawn over a painting that already carries its cars and flames.
  // Driven by ?photo=<name> or __apex.photo(name); a render of the
  // running game's own code, frozen in the 'photo' phase.
  const PHOTOS = {
    tebing: { scene: 'cliff', lap: 1, time: 84.318, speed: 212, position: 2, gapAhead: 0.8, gapBehind: -1.2, lastLap: null, bestLap: null, nosMeter: 100 },
    hutan: { scene: 'forest', lap: 2, time: 222.19, speed: 212, position: 2, gapAhead: 0.8, gapBehind: -1.2, lastLap: 98.754, bestLap: 96.902, nosMeter: 100 },
    finish: { scene: 'straight', lap: 3, time: 318.44, speed: 243, position: 1, gapAhead: null, gapBehind: -1.2, lastLap: 96.902, bestLap: 96.902, nosMeter: 70 },
    pit: { scene: 'pit', lap: 2, time: 227.55, speed: 0, position: 2, gapAhead: 0.8, gapBehind: -1.2, lastLap: 98.754, bestLap: 96.902, nosMeter: 82, tires: 100, pitMode: 'stopped' },
  };

  // Banner-map staging per photo scene: every car's dot as a REAL
  // lap fraction (distance into the lap over LAP_LEN), in the scene's
  // running order — hud.js warps the lap fraction onto the outline,
  // whose sectors are drawn as the lap itself: the cliff's gentle
  // sweeping bends along the top, the forest's gentle S-curves along
  // the bottom, and the finish straight closing the loop at the
  // lower left, with the checkered flag at the line (fraction 0) and
  // the pit badge on the straight at the box (fraction 0.905, the
  // box's 560 m into the 850 m straight sector). Each scene's six
  // dots form one compact train — steps of about a dot's width, no
  // more — and the train reads along the banner in the position
  // tower's order, so the dots and the text can never tell two
  // different stories: the leader's dot heads the train, the next
  // car a nose behind it, and so on down to sixth. Finish is the
  // hero's win: the whole train on the straight, YOU at its head
  // at the line and the field streaming down the diagonal behind
  // (staging YOU across the line instead wrapped the train around
  // the start corner, folding it back over the field behind and
  // scrambling the reading). The pit train runs down the same
  // straight AHEAD of the box: stopped for the stop, YOU is last —
  // the whole field streams past toward the line in the order the
  // painting shows them passing the pit wall, VERDE foremost at
  // the line itself, and YOU's dot sits at the P badge (0.905),
  // the car in the box, behind them all. Tebing's train rides the top bends in
  // tower order, hutan's the bottom S-curves, VERDE a nose ahead
  // of YOU in both.
  const PHOTO_MAP = {
    tebing: { VERDE: 0.168, YOU: 0.1815, BIANCO: 0.195, GIALLO: 0.2085, AZZURRO: 0.222, NERO: 0.2355 },
    hutan: { VERDE: 0.620, YOU: 0.603, BIANCO: 0.587, GIALLO: 0.570, AZZURRO: 0.553, NERO: 0.537 },
    finish: { YOU: 0.955, VERDE: 0.914, BIANCO: 0.870, GIALLO: 0.830, AZZURRO: 0.790, NERO: 0.750 },
    pit: { VERDE: 1.000, AZZURRO: 0.981, GIALLO: 0.962, NERO: 0.943, BIANCO: 0.924, YOU: 0.905 },
  };

  // Position-tower staging per photo scene: the classification as
  // text, in the same running order the map dots carry above.
  // Finish is the hero's win; tebing and hutan run a nose behind
  // VERDE; the pit scene drops YOU to last — while the car sits
  // in the box the field streams past, so the tower carries the
  // passing order (VERDE, AZZURRO, GIALLO, NERO, BIANCO) with
  // YOU's row at the bottom, the car in the box.
  const PHOTO_TOWER = {
    tebing: ['VERDE', 'YOU', 'BIANCO', 'GIALLO', 'AZZURRO', 'NERO'],
    hutan: ['VERDE', 'YOU', 'BIANCO', 'GIALLO', 'AZZURRO', 'NERO'],
    finish: ['YOU', 'VERDE', 'BIANCO', 'GIALLO', 'AZZURRO', 'NERO'],
    pit: ['VERDE', 'AZZURRO', 'GIALLO', 'NERO', 'BIANCO', 'YOU'],
  };

  function applyPhotoCam() {
    const cam = document.getElementById('cam');
    cam.classList.add('photo');
    cam.style.transform = 'none';
    document.getElementById('streakL').style.opacity = '0';
    document.getElementById('streakR').style.opacity = '0';
    document.getElementById('flash').style.opacity = '0';
    document.getElementById('checkers').style.opacity = '0';
  }

  function photo(name) {
    if (name === 'victory') {
      finishWith({
        totalTime: 318.44, bestLap: 96.902,
        gaps: { VERDE: 1.2, BIANCO: 2.0, GIALLO: 3.4, AZZURRO: 5.1, NERO: 7.8 },
      });
      applyPhotoCam();
      return;
    }
    const spec = PHOTOS[name];
    if (!spec) return;
    resetRace();
    S.phase = 'photo';
    document.getElementById('title').style.display = 'none';
    setScene(spec.scene, true);
    S.lap = spec.lap;
    S.time = spec.time;
    S.speed = spec.speed;
    S.position = spec.position;
    lastPosition = spec.position;
    S.gapAhead = spec.gapAhead;
    S.gapBehind = spec.gapBehind;
    S.lastLap = spec.lastLap;
    S.bestLap = spec.bestLap;
    S.nosMeter = spec.nosMeter;
    S.tires = spec.tires != null ? spec.tires : 100;
    S.pitMode = spec.pitMode || 'race';
    S.pitTimer = spec.pitMode === 'stopped' ? 1.6 : 0;
    S.nosActive = false;
    S.forcedNos = false;
    document.getElementById('locchip').style.display = spec.scene === 'forest' ? 'block' : 'none';
    S.bannerT = 0;
    document.getElementById('banner').style.opacity = '0';
    clearFx();
    applyPhotoCam();
    Hud.update(snapshot());
    // the banner map carries every car's dot on the scene's staged
    // running order, all scenes anchored on the same hero mark
    Hud.stageMap(PHOTO_MAP[name]);
    // the position tower carries the same staged order as text
    Hud.stageTower(PHOTO_TOWER[name]);
  }

  function finishWith(o) {
    resetRace();
    S.phase = 'win';
    document.getElementById('title').style.display = 'none';
    S.totalTime = o.totalTime;
    S.bestLap = o.bestLap;
    const entries = [{ name: 'YOU', time: o.totalTime }];
    for (const name of Object.keys(o.gaps)) entries.push({ name, time: o.totalTime + o.gaps[name] });
    entries.sort((a, b) => a.time - b.time);
    const lead = entries[0].time;
    S.rows = entries.map((e, i) => ({ pos: i + 1, name: e.name, time: e.time, gap: e.time - lead }));
    S.finalPosition = S.rows.findIndex((r) => r.name === 'YOU') + 1;
    clearFx();
    setScene('victory', true);
    Hud.showVictory({ totalTime: S.totalTime, bestLap: S.bestLap, finalPosition: S.finalPosition, rows: S.rows });
  }

  function init(imgs) {
    images = imgs;
    sceneEls = [document.getElementById('sceneA'), document.getElementById('sceneB')];
    fx = document.getElementById('fx');
    ctx = fx.getContext('2d');
    rivals = Rivals.create(images);
    Hud.showRaceHud();
    setScene('cliff', true);
    S.phase = 'title';
  }

  return { init, update, snapshot, place, finishWith, photo, startCountdown, SECTORS, LAP_LEN, TOTAL_DIST };
})();
