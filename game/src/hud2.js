// APEX COAST GP — Versi 2 · the approved HUD's second layer.
// hud.js drives the top bar, the lap panel and the legacy NOS bar; this
// module owns everything the pit-stop design added on top of it: the two
// slim gauges directly under the top bar (NOS on the left, BAN — tire
// wear — on the right, each with its live percentage), the analog
// speedometer whose glowing amber needle is turned by the car's real
// speed on a 0–320 scale, and the pit furniture (the low-tire PIT
// warning, the pit-entry prompt and the in-stop badge). It reads the
// same live snapshot hud.js reads, once a frame, and touches nothing
// else — every value it shows is the running game's own state.
'use strict';

(function () {
  const el = (id) => document.getElementById(id);
  const CX = 110, CY = 110;

  // Dial geometry: 0 km/h rests at lower-left, 320 at lower-right, the
  // scale sweeping 270 degrees over the top. A mark at speed v sits at
  // angle a(v) measured clockwise from twelve o'clock.
  const ang = (v) => (-135 + (v / 320) * 270) * Math.PI / 180;
  const pt = (v, r) => [CX + r * Math.sin(ang(v)), CY - r * Math.cos(ang(v))];

  // Build the dial's marks once: a minor tick every 20 km/h, a major
  // tick and a number every 40.
  (function buildDial() {
    const g = el('dialmarks');
    if (!g) return;
    const NS = 'http://www.w3.org/2000/svg';
    for (let v = 0; v <= 320; v += 20) {
      const major = v % 40 === 0;
      const [x1, y1] = pt(v, major ? 84 : 90);
      const [x2, y2] = pt(v, 97);
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', x1.toFixed(1)); line.setAttribute('y1', y1.toFixed(1));
      line.setAttribute('x2', x2.toFixed(1)); line.setAttribute('y2', y2.toFixed(1));
      line.setAttribute('stroke', major ? '#ffcf8a' : 'rgba(255,195,107,.45)');
      line.setAttribute('stroke-width', major ? 3 : 1.6);
      g.appendChild(line);
      if (major) {
        const [tx, ty] = pt(v, 68);
        const t = document.createElementNS(NS, 'text');
        t.setAttribute('x', tx.toFixed(1)); t.setAttribute('y', ty.toFixed(1));
        t.setAttribute('class', 'dialnum');
        t.textContent = String(v);
        g.appendChild(t);
      }
    }
  })();

  const needle = el('needle');
  const nosWrap = el('noswrap');
  const nosPct = el('nospct');
  const tireFill = el('tirefill');
  const tirePct = el('tirepct');
  const tireWrap = el('tirewrap');
  const pitInd = el('pitind');
  const pitPrompt = el('pitprompt');

  function tick() {
    if (window.__apexReady && typeof Game !== 'undefined') {
      const st = Game.snapshot();
      // the victory classification owns the top-right corner: the gauges
      // step aside while it is up, exactly as the panel and speedo do
      const gaugeDisplay = st.phase === 'win' ? 'none' : 'flex';
      if (nosWrap) nosWrap.style.display = gaugeDisplay;
      if (tireWrap) tireWrap.style.display = gaugeDisplay;
      // analog needle: real speed on the 0–320 scale
      if (needle) {
        const deg = -135 + (Math.min(Math.max(st.speedKmh, 0), 320) / 320) * 270;
        needle.setAttribute('transform', `rotate(${deg.toFixed(1)} ${CX} ${CY})`);
      }
      // the gauges under the top bar
      if (nosPct) nosPct.textContent = Math.round(st.nosMeter) + '%';
      const tires = Math.round(st.tires != null ? st.tires : 100);
      if (tireFill) tireFill.style.width = tires + '%';
      if (tirePct) tirePct.textContent = tires + '%';
      if (tireWrap) tireWrap.classList.toggle('low', tires < 35);
      // pit furniture
      if (pitInd) {
        let label = '';
        if (st.pitMode === 'stopped') label = 'PIT STOP · FRESH TIRES + NOS';
        else if (st.pitMode === 'entering') label = 'PIT ENTRY';
        else if (st.pitMode === 'exiting') label = 'PIT EXIT';
        else if (st.phase === 'race' && tires < 35) label = 'PIT — TIRES LOW';
        pitInd.textContent = label;
        pitInd.style.display = label ? 'block' : 'none';
        pitInd.classList.toggle('warn', st.pitMode === 'race' && tires < 35);
      }
      if (pitPrompt) {
        pitPrompt.style.display = st.pitPrompt ? 'block' : 'none';
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
