// APEX COAST GP — Versi 2 · HUD binding.
// Every racing-HUD element is a live view of the race state in game.js:
// position chips, lap, race clock, last/best lap, gaps, the unified track
// map's dot, the speedometer (number, amber arc, segment bar) and the NOS
// meter. The victory treatment renders the real final classification.
'use strict';

const Hud = (() => {
  const el = (id) => document.getElementById(id);
  const chips = Array.from(document.querySelectorAll('#chips .chip'));
  const segsBox = el('segs');
  const SEG_TOTAL = 18;
  const segEls = [];
  for (let i = 0; i < SEG_TOTAL; i++) {
    const s = document.createElement('i');
    segsBox.appendChild(s);
    segEls.push(s);
  }
  const mapPath = el('mappath');
  const mapDot = el('mapdot');
  const mapLen = mapPath.getTotalLength();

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
    // position chips: exactly one lit, the player's live position
    chips.forEach((c, i) => c.classList.toggle('on', i === st.position - 1));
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
    // track map dot rides the outline with overall race progress
    const p = mapPath.getPointAtLength(Math.min(Math.max(st.progress, 0), 1) * mapLen);
    mapDot.setAttribute('cx', p.x.toFixed(1));
    mapDot.setAttribute('cy', p.y.toFixed(1));
  }

  function showRaceHud() {
    el('chips').classList.remove('hidden');
    el('lap').classList.remove('hidden');
    el('lapbox').classList.remove('hidden');
    el('victory').classList.add('hidden');
    el('panel').classList.remove('hidden');
    el('speedo').classList.remove('hidden');
    el('winbox').style.display = 'none';
    el('results').style.display = 'none';
  }

  // st.rows: [{pos, name, time|null, gap|null, you}] in finishing order;
  // the leader's row shows the total time, the rest show +gap seconds.
  function showVictory(st) {
    el('chips').classList.add('hidden');
    el('lap').classList.add('hidden'); // the victory bar carries no lap counter
    el('lapbox').classList.remove('hidden');
    el('victory').classList.remove('hidden');
    el('panel').classList.add('hidden');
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

  return { update, showRaceHud, showVictory, fmtClock, fmtLap };
})();
