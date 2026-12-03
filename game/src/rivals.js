// APEX COAST GP — Versi 2 · the five rival cars.
// Each rival is a real race entry: its own pace per sector, a wandering
// lane, and a mild rubber band so the field stays a race. Sprites are
// cut from the game's own approved paintings. Rivals are projected onto
// the player's sector with a perspective model anchored on the painted
// road: far rivals shrink toward the vanishing point, a rival alongside
// fills the frame edge, and one behind slips past at the frame's foot.
'use strict';

const Rivals = (() => {
  // name, sprite file, base pace (m/s), per-sector skill, home lane
  const DEFS = [
    { name: 'VERDE',   img: 'assets/verde.png',   pace: 54.6, skill: { cliff: 0.995, forest: 1.030, straight: 1.000 }, lane: -0.35 },
    { name: 'BIANCO',  img: 'assets/bianco.png',  pace: 53.9, skill: { cliff: 1.010, forest: 0.995, straight: 1.015 }, lane: 0.30 },
    { name: 'GIALLO',  img: 'assets/giallo.png',  pace: 53.2, skill: { cliff: 1.035, forest: 0.980, straight: 0.995 }, lane: -0.55 },
    { name: 'AZZURRO', img: 'assets/azzurro.png', pace: 52.4, skill: { cliff: 0.990, forest: 1.005, straight: 1.020 }, lane: 0.55 },
    { name: 'NERO',    img: 'assets/nero.png',    pace: 51.6, skill: { cliff: 1.000, forest: 0.990, straight: 0.990 }, lane: 0.05 },
  ];

  function create(images) {
    return DEFS.map((d, i) => ({
      name: d.name,
      sprite: images[d.img],
      pace: d.pace,
      skill: d.skill,
      dist: 26 + i * 17,            // staggered grid, metres of race distance
      offset: d.lane,
      laneBase: d.lane,
      phase: i * 1.93 + 0.7,
      speedMs: 0,
      finished: false,
      finishTime: null,
      bumpCool: 0,
      jolt: 0,
    }));
  }

  function update(rivals, dt, race) {
    for (const r of rivals) {
      if (r.finished) continue;
      const sec = race.sectorAt(r.dist);
      let target = r.pace * r.skill[sec.id] * (1 + 0.018 * Math.sin(race.time * 0.11 + r.phase));
      const diff = r.dist - race.playerDist;
      if (diff > 260) target *= 0.972; else if (diff < -260) target *= 1.028;
      if (race.phase !== 'race') target = 0;
      const dv = target - r.speedMs;
      const step = 2.6 * dt;
      r.speedMs += Math.max(-step, Math.min(step, dv * dt * 1.4));
      r.dist += r.speedMs * dt;
      // lane: wander, and pull out to pass a car just ahead
      let laneT = r.laneBase + Math.sin(race.time * 0.07 + r.phase) * 0.22;
      for (const o of rivals) {
        if (o === r) continue;
        const gap = o.dist - r.dist;
        if (gap > 0 && gap < 24 && Math.abs(o.offset - r.offset) < 0.42) {
          laneT += (r.offset <= o.offset ? -0.55 : 0.55);
        }
      }
      const pGap = race.playerDist - r.dist;
      if (pGap > 0 && pGap < 24 && Math.abs(race.playerOffset - r.offset) < 0.42) {
        laneT += (r.offset <= race.playerOffset ? -0.55 : 0.55);
      }
      laneT = Math.max(-0.92, Math.min(0.92, laneT));
      r.offset += (laneT - r.offset) * Math.min(1, dt * 0.9);
      if (r.jolt > 0) r.jolt = Math.max(0, r.jolt - dt * 3);
      if (r.bumpCool > 0) r.bumpCool -= dt;
      if (r.dist >= race.totalDist) {
        r.finished = true;
        r.finishTime = race.time;
      }
    }
  }

  // Draw every rival sharing the player's sector. view carries the
  // sector's projection anchors; returns the visible rivals for tests.
  function draw(ctx, rivals, view) {
    const visible = [];
    const list = [];
    for (const r of rivals) {
      if (race_sectorOf(r, view) !== view.sectorIndex) continue;
      const d = view.sectorDistOf(r.dist) - view.playerSectorDist;
      if (d < -30 || d > 175) continue;
      list.push({ r, d });
    }
    list.sort((a, b) => b.d - a.d); // far first, near last (painter's order)
    for (const { r, d } of list) {
      const img = r.sprite;
      if (!img || !img.complete || img.naturalWidth === 0) continue;
      const horizon = view.horizon * 720;
      let w, x, y;
      if (d >= 0) {
        const p = 1 / (1 + d * 0.055);
        w = 278 * p + 9;
        const centreX = (view.vpX + view.curve * 0.055 * (1 - p)) * 1280;
        x = centreX + (r.offset - view.playerOffset) * (335 * p + 24) - w / 2;
        const groundY = horizon + (672 - horizon) * Math.pow(p, 0.82);
        y = groundY - w * (img.naturalHeight / img.naturalWidth);
      } else {
        const p = 1 / (1 + (-d) * 0.028);
        w = 305 * p;
        x = 640 + (r.offset - view.playerOffset) * 540 * p - w / 2;
        y = 728 - w * (img.naturalHeight / img.naturalWidth);
      }
      if (x + w < -90 || x > 1370) continue;
      const h = w * (img.naturalHeight / img.naturalWidth);
      // contact shadow
      ctx.save();
      ctx.fillStyle = 'rgba(8,4,2,0.42)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h - 3, w * 0.46, Math.max(3, h * 0.07), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.drawImage(img, x + (r.jolt > 0 ? Math.sin(r.jolt * 40) * 3 : 0), y, w, h);
      visible.push({ name: r.name, d: Math.round(d * 10) / 10, x: Math.round(x), w: Math.round(w) });
    }
    return visible;
  }

  function race_sectorOf(r, view) { return view.sectorIndexOf(r.dist); }

  return { DEFS, create, update, draw };
})();
