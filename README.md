# APEX COAST GP — Versi 2

A painted coastal racing game for the make.fun bounty
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/surebe/apex-coast-gp-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/surebe/apex-coast-gp-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Three laps of one coastal circuit — the cliff switchbacks, the forest
S-curves and the finish straight — each sector a single unified painting,
with a live bronze-and-amber HUD on top: position chips, lap counter, race
clock, last/best lap, gaps, the circuit map, a big speedometer and a NOS
meter. Five rivals (VERDE, BIANCO, GIALLO, AZZURRO, NERO) run their own
race: pass them, get passed, bump and recover, and cross the finish line
for the final classification.

**Controls:** ↑ accelerate · ↓ brake · ← → steer · **Shift** NOS · Enter start/restart.

**Play it:** `node serve.ts`, then open http://localhost:8080 in desktop Chrome.
**Hand it in:** `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to `out/` and writes `out/dossier.json`.
