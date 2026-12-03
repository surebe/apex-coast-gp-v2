// APEX COAST GP — Versi 2 · bootstrap.
// Preloads every painting and sprite, fits the 1280x720 stage to the
// window, runs the frame loop, and exposes window.__apex: the handle
// the screenshot harness and the playtest driver use to stage and read
// live race states. Everything the hook stages is a real state of the
// running game, rendered by the game's own code.
'use strict';

(function () {
  const FILES = [
    'assets/cliff.webp', 'assets/forest.webp', 'assets/finish.webp', 'assets/victory.webp', 'assets/pit.webp', 'assets/dial.webp',
    'assets/verde.png', 'assets/bianco.png', 'assets/giallo.png', 'assets/azzurro.png', 'assets/nero.png',
  ];
  const images = {};
  let loaded = 0;

  function fit() {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    document.getElementById('stage').style.transform =
      `translate(-50%, -50%) scale(${s.toFixed(4)})`;
  }
  window.addEventListener('resize', fit);
  fit();

  let last = performance.now();
  let booted = false;
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (booted) {
      Game.update(dt);
      const snap = Game.snapshot();
      if (snap.phase === 'race' || snap.phase === 'count') Hud.update(snap);
    }
    requestAnimationFrame(loop);
  }

  FILES.forEach((f) => {
    const img = new Image();
    img.onload = () => {
      images[f] = img;
      loaded++;
      if (loaded === FILES.length) {
        Game.init(images);
        booted = true;
        window.__apexReady = true;
        const photoName = new URLSearchParams(location.search).get('photo');
        if (photoName) {
          Game.photo(photoName);
          window.__photoReady = true;
        }
      }
    };
    img.src = f;
  });
  requestAnimationFrame(loop);

  // Harness handle: stage a live race state, read it back, or jump to
  // the victory classification. Used only by the maker's own tooling.
  window.__apex = {
    state: () => Game.snapshot(),
    place: (o) => Game.place(o),
    finishWith: (o) => Game.finishWith(o),
    photo: (name) => Game.photo(name),
    start: () => Game.startCountdown(),
    ready: () => window.__apexReady === true,
  };
  if (new URLSearchParams(location.search).get('shot') === '1') {
    window.__shotMode = true;
  }
})();
