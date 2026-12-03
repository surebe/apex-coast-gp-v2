// APEX COAST GP — Versi 2 · HUD binding.
// Every racing-HUD element is a live view of the race state in game.js:
// lap, race clock, last/best lap, gaps, the unified track map in the
// top bar (a wide white circuit outline with one thick dot per car),
// the speedometer (number, amber
// arc, segment bar) and the NOS meter. The victory treatment renders
// the real final classification.
'use strict';

const Hud = (() => {
  const el = (id) => document.getElementById(id);
  const segsBox = el('segs');
  const SEG_TOTAL = 18;
  const segEls = [];
  for (let i = 0; i < SEG_TOTAL; i++) {
    const s = document.createElement('i');
    segsBox.appendChild(s);
    segEls.push(s);
  }
  const mapPath = el('mappath');
  const mapLen = mapPath.getTotalLength();
  // One thick dot per car on the banner map, each in its car's colour
  // (the fills and rings live on the circles in index.html). Listed
  // back-to-front: with the SVG's paint order the leader's dot, placed
  // last here, rides on top when the field bunches up on the outline.
  const MAP_DOTS = ['nero', 'azzurro', 'giallo', 'bianco', 'verde', 'you']
    .map((k) => ({ key: k.toUpperCase(), dot: el('mapdot-' + k) }));
  // The outline is drawn as the lap itself — cliff bends along the
  // top, forest S-curves along the bottom, the finish straight
  // closing the loop — but its arc proportions are the drawing's,
  // not the track's. Dots are therefore placed by REAL lap fraction
  // (the game's sectors: cliff 1150 m, forest 1050 m, straight
  // 850 m of the 3050 m lap, see SECTORS in game.js) and warped
  // piecewise onto the outline's own sector spans, measured on the
  // drawn path at the sector boundary points: the end of the right
  // turn (0.5143) and the start of the straight (0.879). A car in
  // the cliff sector thus rides the top bends, the forest the
  // bottom S-curves and the straight the straight, in live play
  // and in the staged stills alike.
  const MAP_REAL = [0, 1150 / 3050, 2200 / 3050, 1];
  const MAP_ARC = [0, 0.5143, 0.879, 1];
  function warpMapFrac(f) {
    f = Math.min(Math.max(f || 0, 0), 1);
    for (let i = 1; i < MAP_REAL.length; i++) {
      if (f <= MAP_REAL[i]) {
        const a = MAP_REAL[i - 1], b = MAP_REAL[i];
        return MAP_ARC[i - 1] + (MAP_ARC[i] - MAP_ARC[i - 1]) * ((f - a) / (b - a));
      }
    }
    return 1;
  }
  function setMapDot(key, lapFrac) {
    const entry = MAP_DOTS.find((d) => d.key === key);
    if (!entry || !entry.dot) return;
    const p = mapPath.getPointAtLength(warpMapFrac(lapFrac) * mapLen);
    entry.dot.setAttribute('cx', p.x.toFixed(1));
    entry.dot.setAttribute('cy', p.y.toFixed(1));
  }
  // Photo staging: place every car's dot by an explicit lap
  // fraction, so a staged still carries its scene's running order.
  function stageMap(fracs) {
    for (const name of Object.keys(fracs)) setMapDot(name, fracs[name]);
  }

  // ---- position tower --------------------------------------------------
  // The classification as text, down the left edge under the NOS pill:
  // six rows in running order — position number, the car's colour chip
  // (the same colours as its map dot), its name. It reads the same
  // race distances the map dots ride on, so the text and the dots can
  // never tell two different stories; the rows are rebuilt in place
  // each frame, so a pass reorders the tower the moment it happens.
  const TOWER_COLOURS = {
    YOU: '#ff7d1f', VERDE: '#2fbf3f', BIANCO: '#ffffff',
    GIALLO: '#ffd21a', AZZURRO: '#2f7fe0', NERO: '#161616',
  };
  const towerRows = [];
  {
    const box = el('tower');
    for (let i = 0; i < 6; i++) {
      const row = document.createElement('div');
      row.className = 'trow';
      row.innerHTML = '<span class="tpos"></span><span class="tchip"></span><span class="tname"></span>';
      box.appendChild(row);
      towerRows.push({
        row,
        pos: row.querySelector('.tpos'),
        chip: row.querySelector('.tchip'),
        name: row.querySelector('.tname'),
      });
    }
  }
  function renderTower(order) {
    order.slice(0, 6).forEach((name, i) => {
      const t = towerRows[i];
      t.pos.textContent = String(i + 1);
      t.name.textContent = name;
      t.chip.style.background = TOWER_COLOURS[name] || '#888888';
      // the black car needs a light ring to read against the scene,
      // exactly as its map dot wears one; every other chip a dark ring
      t.chip.style.borderColor = name === 'NERO' ? 'rgba(255,255,255,.9)' : 'rgba(20,16,10,.85)';
      t.row.classList.toggle('you', name === 'YOU');
    });
  }
  // Photo staging: pin the tower to a scene's staged running order.
  function stageTower(order) { renderTower(order); }

  // mm:ss.cc for the race clock and total times; mm:ss.mmm for lap times.
  function fmtClock(t) {
    if (!isFinite(t) || t == null) return '00:00.00';
    const m = Math.floor(t / 60), s = t - m * 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(2).padStart(5, '0');
  }
  function fmtLap(t) {
    if (!isFinite(t) || t == null) return '--:--.---';
    const m = Math.floor(t / 60), s = t - m * 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(3).padStart(6, '0');
  }
  function fmtGap(x) {
    if (x == null || !isFinite(x)) return '+0.0';
    return (x >= 0 ? '+' : '-') + Math.abs(x).toFixed(1);
  }

  // Speedometer arc: the amber sweep rides the circle through the frame's
  // own anchor points — (18,84) at rest, cresting above the digits, and
  // (312,84) at full scale: centre (165,136), radius 156, swept by the
  // speed's fraction of 340 km/h.
  function arcPath(frac) {
    const cx = 165, cy = 136, r = 156;
    const a0 = -160.5 * Math.PI / 180, sweep = 141 * Math.PI / 180;
    const a1 = a0 + Math.min(Math.max(frac, 0), 1) * sweep;
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    return `M18,84 A156,156 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }

  function update(st) {
    el('lap').textContent = 'LAP ' + st.lap + '/' + st.totalLaps;
    el('clock').textContent = fmtClock(st.raceTime);
    el('lastlap').textContent = fmtLap(st.lastLap);
    el('bestlap').textContent = fmtLap(st.bestLap);
    el('gap').textContent = fmtGap(st.gapAhead) + ' / ' + fmtGap(st.gapBehind);
    // speedometer
    const kmh = Math.round(st.speedKmh);
    el('speednum').textContent = String(kmh);
    el('arcpath').setAttribute('d', arcPath(kmh / 340));
    const lit = Math.round(Math.min(kmh / 340, 1) * SEG_TOTAL);
    segEls.forEach((s, i) => s.classList.toggle('lit', i < lit));
    el('speedo').classList.toggle('nos', !!st.nosActive);
    el('nosfill').style.width = (Math.round(st.nosMeter * 10) / 10) + '%';
    // banner map: every car's dot rides the outline at its own LAP
    // progress — distance within the current lap over the lap
    // distance — so the dot travels the drawn circuit once per lap,
    // sector-true (see warpMapFrac above)
    const lapDist = st.totalDist && st.totalLaps ? st.totalDist / st.totalLaps : 0;
    if (lapDist) {
      const lapFrac = (d) => ((((d % lapDist) + lapDist) % lapDist) / lapDist);
      setMapDot('YOU', lapFrac(st.playerDist || 0));
      if (st.rivals) {
        for (const r of st.rivals) setMapDot(r.name, lapFrac(r.dist || 0));
      }
    }
    // position tower: the whole field ordered by race distance,
    // leader first — the classification the map dots already show
    if (st.rivals) {
      const order = [{ name: 'YOU', dist: st.playerDist || 0 }]
        .concat(st.rivals.map((r) => ({ name: r.name, dist: r.dist || 0 })))
        .sort((a, b) => b.dist - a.dist)
        .map((e) => e.name);
      renderTower(order);
    }
  }

  function showRaceHud() {
    el('topmap').classList.remove('hidden');
    el('lapbox').style.marginLeft = 'auto'; // pushes the lap/clock to the right edge
    el('lap').classList.remove('hidden');
    el('lapbox').classList.remove('hidden');
    el('victory').classList.add('hidden');
    el('panel').classList.remove('hidden');
    el('tower').classList.remove('hidden');
    el('speedo').classList.remove('hidden');
    el('winbox').style.display = 'none';
    el('results').style.display = 'none';
  }

  // st.rows: [{pos, name, time|null, gap|null, you}] in finishing order;
  // the leader's row shows the total time, the rest show +gap seconds.
  function showVictory(st) {
    el('topmap').classList.add('hidden');
    el('lapbox').style.marginLeft = '0'; // the VICTORY word's own auto margins center it
    el('lap').classList.add('hidden'); // the victory bar carries no lap counter
    el('lapbox').classList.remove('hidden');
    el('victory').classList.remove('hidden');
    el('panel').classList.add('hidden');
    el('tower').classList.add('hidden'); // the victory classification owns the screen
    el('speedo').classList.add('hidden');
    el('locchip').style.display = 'none';
    el('clock').textContent = fmtClock(st.totalTime);
    const pos = st.finalPosition;
    el('winpos').textContent = 'P' + pos;
    el('winword').textContent = pos === 1 ? 'WINNER' : (pos <= 3 ? 'PODIUM' : 'FINISH');
    el('winbest').textContent = fmtLap(st.bestLap);
    const rows = el('resultrows');
    rows.innerHTML = '';
    st.rows.forEach((r) => {
      const div = document.createElement('div');
      div.className = 'row' + (r.pos === 1 ? ' first' : '');
      const val = r.pos === 1 ? fmtClock(r.time) : '+' + r.gap.toFixed(1);
      div.innerHTML = '<span class="pos">P' + r.pos + '</span>' +
        '<span class="name">' + r.name + '</span>' +
        '<span class="time">' + val + '</span>';
      rows.appendChild(div);
    });
    el('winbox').style.display = 'block';
    el('results').style.display = 'block';
  }

  return { update, showRaceHud, showVictory, fmtClock, fmtLap, stageMap, stageTower };
})();
