// APEX COAST GP — Versi 2 · pit lane, tire wear and NOS management.
// Every car in the race — the player's and all five rivals — runs on two
// consumables. Tires (the HUD's BAN gauge) start at 100% and wear away
// with distance, speed and cornering load; worn tires cost grip and top
// speed. NOS starts full, drains while a car boosts, and never refills on
// track. The only place either is restored is the pit lane on the finish
// straight: a car that dives in slows to the pit limit, stops in its box
// for three seconds while the crew fits fresh tires and refills the NOS,
// then accelerates out of the pit exit and merges back into the race.
// The player enters with the P key inside the pit-entry window (the HUD
// shows the prompt); each rival dives in once its own tires fall under
// 35%, and because every car wears at its own rate the stops stagger
// across the race on their own.
'use strict';

const Pit = (() => {
  // Pit-lane geometry on the finish straight, in sector-local metres.
  const ENTRY_A = 300;      // pit-entry window opens
  const ENTRY_B = 520;      // ... and closes
  const BOX_AT = 560;       // the pit box: a stopping car halts here
  const EXIT_END = 800;     // merged back into the race by here
  const PIT_LIMIT = 62;     // km/h inside the lane
  const STOP_TIME = 3.0;    // seconds in the box
  const LANE_OFFSET = 1.9;  // lateral offset of the lane, off the racing road

  // Tire wear per second for a car state (anything carrying tires/wearK):
  // a base scrub, more the faster it runs, more again under cornering
  // load. At a typical race pace this takes a set of tires from full to
  // the pit threshold in a little over a lap.
  function wearRate(speedKmh, cornerLoad, wearK) {
    return (0.26 + (speedKmh / 280) * 0.62 + cornerLoad * 0.28) * (wearK || 1);
  }
  function wear(car, dt, speedKmh, cornerLoad) {
    car.tires = Math.max(0, car.tires - wearRate(speedKmh, cornerLoad, car.wearK) * dt);
  }
  // In the box the crew works fast: both gauges climb back to full well
  // inside the stop, and the release snaps them to exactly 100.
  function refill(car, dt) {
    car.tires = Math.min(100, car.tires + 55 * dt);
    car.nos = Math.min(100, car.nos + 45 * dt);
  }
  // Worn tires surrender top speed and steering grip; fresh rubber is
  // worth real pace, which is what makes the stop a decision.
  function topFactor(tires) { return 0.86 + 0.14 * (tires / 100); }
  function gripFactor(tires) { return 0.72 + 0.28 * (tires / 100); }

  // ---- the player ------------------------------------------------------------
  // S is the game state; sec/sd/curve describe where the car is now.
  // Runs once per race frame after the ordinary physics: in race mode it
  // only wears the tires and works out the pit prompt; in a pit mode it
  // takes the car over completely (speed and lateral position).
  function playerDrive(S, dt, sec, sd, curve) {
    S.pitPrompt = S.pitMode === 'race' && sec.id === 'straight' && sd >= ENTRY_A && sd <= ENTRY_B;
    if (S.pitMode === 'race') {
      wear(S, dt, S.speed, Math.abs(curve));
      return;
    }
    if (S.pitMode === 'entering') {
      wear(S, dt, S.speed, 0.1);
      S.speed += Math.max(-175 * dt, Math.min(45 * dt, PIT_LIMIT - S.speed));
      S.offset += (LANE_OFFSET - S.offset) * Math.min(1, dt * 1.8);
      if (sd >= BOX_AT) {
        S.playerDist -= (sd - BOX_AT); // halt exactly on the box marks
        S.speed = 0;
        S.pitMode = 'stopped';
        S.pitTimer = STOP_TIME;
      }
      return;
    }
    if (S.pitMode === 'stopped') {
      S.speed = 0;
      S.tires = Math.min(100, S.tires + 55 * dt);
      S.nosMeter = Math.min(100, S.nosMeter + 45 * dt); // the player's NOS lives in nosMeter
      S.pitTimer -= dt;
      if (S.pitTimer <= 0) {
        S.tires = 100;
        S.nosMeter = 100;
        S.pitMode = 'exiting';
      }
      return;
    }
    if (S.pitMode === 'exiting') {
      if (S.speed < 150) S.speed = Math.min(150, S.speed + 55 * dt);
      S.offset += (0.15 - S.offset) * Math.min(1, dt * 1.5);
      if (sd >= EXIT_END || sec.id !== 'straight') S.pitMode = 'race';
    }
  }

  function startPit(S) {
    if (S.pitMode === 'race' && S.pitPrompt) S.pitMode = 'entering';
  }

  // ---- the rivals --------------------------------------------------------------
  // Rivals integrate their own motion in rivals.js; this pass runs right
  // after it each frame and corrects any pitting car back onto the pit
  // profile, using the distance it held at the end of the last frame.
  function attach(r, i) {
    if (r.tires !== undefined) return r;
    r.tires = 100;
    r.nos = 100;
    r.pitMode = 'race';
    r.pitTimer = 0;
    r.pitted = false;
    r.wearK = 0.72 + i * 0.13; // every car wears its tires at its own rate
    r.boostT = 0;
    r.boostCool = 3 + i * 1.7;
    r.pitPrevDist = r.dist;
    return r;
  }

  function rivalsTick(rivals, dt, race) {
    for (let i = 0; i < rivals.length; i++) {
      const r = attach(rivals[i], i);
      if (r.finished) { r.pitPrevDist = r.dist; continue; }
      const sec = race.SECTORS[race.sectorIndexAt(r.dist)];
      const sd = race.sectorDistOf(r.dist);
      const load = sec.id === 'cliff' ? 0.8 : (sec.id === 'forest' ? 0.7 : 0.15);

      if (r.pitMode === 'race') {
        wear(r, dt, r.speedMs * 3.6, load);
        // NOS on the straight: a rival with charge in hand spends it in
        // short surges that genuinely gain metres, then waits to recharge
        // its nerve — the charge itself only comes back in the pit.
        if (sec.id === 'straight') {
          if (r.boostT > 0) {
            r.boostT -= dt;
            r.nos = Math.max(0, r.nos - 22 * dt);
            r.dist += r.speedMs * 0.10 * dt;
          } else {
            r.boostCool -= dt;
            if (r.boostCool <= 0 && r.nos > 25) { r.boostT = 2.5 + (i % 3); r.boostCool = 6 + i; }
          }
        }
        if (!r.pitted && r.tires < 35 && sec.id === 'straight' && sd >= ENTRY_A && sd <= ENTRY_B) {
          r.pitMode = 'entering';
        }
      } else if (r.pitMode === 'entering') {
        wear(r, dt, r.speedMs * 3.6, 0.1);
        const v = Math.max(6, Math.min(PIT_LIMIT / 3.6, (BOX_AT - sd) * 0.9));
        r.dist = r.pitPrevDist + v * dt;
        r.speedMs = v;
        r.offset += (LANE_OFFSET + 0.4 - r.offset) * Math.min(1, dt * 2);
        if (sd >= BOX_AT - 1) {
          r.dist -= (sd - BOX_AT);
          r.speedMs = 0;
          r.pitMode = 'stopped';
          r.pitTimer = STOP_TIME;
        }
      } else if (r.pitMode === 'stopped') {
        r.dist = r.pitPrevDist;
        r.speedMs = 0;
        refill(r, dt);
        r.pitTimer -= dt;
        if (r.pitTimer <= 0) {
          r.tires = 100;
          r.nos = 100;
          r.pitMode = 'exiting';
          r.pitted = true;
        }
      } else if (r.pitMode === 'exiting') {
        const v = Math.min(34, 12 + Math.max(0, sd - BOX_AT) * 0.22);
        r.dist = r.pitPrevDist + v * dt;
        r.speedMs = v;
        r.offset += (r.laneBase - r.offset) * Math.min(1, dt * 1.6);
        if (sd >= EXIT_END || sec.id !== 'straight') r.pitMode = 'race';
      }
      r.pitPrevDist = r.dist;
    }
  }

  return { playerDrive, startPit, rivalsTick, topFactor, gripFactor, ENTRY_A, ENTRY_B, BOX_AT, EXIT_END };
})();
