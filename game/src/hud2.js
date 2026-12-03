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

  // The painted dial's own geometry, measured off assets/dial.webp: in
  // the picture's 720x467 frame the hub sits at (361, 349), and the
  // scale sweeps 230 degrees — 0 km/h rests at -115 degrees from twelve
  // o'clock, 320 at +115, so each km/h is worth 0.71875 degrees. Only
  // the needle is drawn live: a tapered amber hand pivoting on the
  // picture's hub, long enough to lay its tip into the tick ring.
  const HUB_X = 361, HUB_Y = 349;
  const NEEDLE_LEN = 282, NEEDLE_TAIL = 36, NEEDLE_HALF = 13;
  const needlePoly = el('needlepoly');

  function aimNeedle(kmh) {
    if (!needlePoly) return;
    const v = Math.min(Math.max(kmh, 0), 320);
    const a = (-115 + v * 0.71875) * Math.PI / 180;
    const dx = Math.sin(a), dy = -Math.cos(a);
    // The painting crops the dial's bottom corners away, so near the
    // ends of the scale the hand stops at the picture's edge instead of
    // poking out of the dial face onto the readout.
    let len = NEEDLE_LEN;
    if (dx < 0) len = Math.min(len, (HUB_X - 6) / -dx);
    if (dx > 0) len = Math.min(len, (714 - HUB_X) / dx);
    if (dy < 0) len = Math.min(len, (HUB_Y - 6) / -dy);
    if (dy > 0) len = Math.min(len, (461 - HUB_Y) / dy);
    const f = (x, y) => x.toFixed(1) + ',' + y.toFixed(1);
    const tip = f(HUB_X + dx * len, HUB_Y + dy * len);
    const tail = f(HUB_X - dx * NEEDLE_TAIL, HUB_Y - dy * NEEDLE_TAIL);
    const baseL = f(HUB_X - dy * NEEDLE_HALF, HUB_Y + dx * NEEDLE_HALF);
    const baseR = f(HUB_X + dy * NEEDLE_HALF, HUB_Y - dx * NEEDLE_HALF);
    needlePoly.setAttribute('points', [baseL, tip, baseR, tail].join(' '));
  }
  const nosWrap = el('noswrap');
  const nosPct = el('nospct');
  const tireFill = el('tirefill');
  const tirePct = el('tirepct');
  const tireWrap = el('tirewrap');
  const pitInd = el('pitind');
  const pitPrompt = el('pitprompt');
  const topMap = el('topmap');

  function tick() {
    if (window.__apexReady && typeof Game !== 'undefined') {
      const st = Game.snapshot();
      // the victory classification owns the top-right corner: the gauges
      // step aside while it is up, exactly as the panel and speedo do
      const gaugeDisplay = st.phase === 'win' ? 'none' : 'flex';
      if (nosWrap) nosWrap.style.display = gaugeDisplay;
      if (tireWrap) tireWrap.style.display = gaugeDisplay;
      // analog needle: real speed on the painted dial's own 0–320 scale
      aimNeedle(st.speedKmh);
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
      // the track map owns the top-center slot under the bar; when the
      // pit badge is up there instead, the map drops directly below it.
      // The finish still stages its gantry board in that same slot, so
      // there the map rides lower still, over the open sky beneath it.
      if (topMap) {
        const badgeUp = pitInd && pitInd.style.display === 'block';
        const lowMap = document.body.classList.contains('photo-finish');
        topMap.style.top = badgeUp ? '140px' : (lowMap ? '150px' : '86px');
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
