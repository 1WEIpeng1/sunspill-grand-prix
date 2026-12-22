# Sunspill Grand Prix

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/1WEIpeng1/sunspill-grand-prix/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/1WEIpeng1/sunspill-grand-prix/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Eight karts. Three laps. One canyon sunset. You start eighth on the grid of
the Sunspill loop — a pseudo-3D desert circuit of mesa switchbacks, valley
dips and a long final bend — and fight seven rival drivers for the cup.

![Sunspill Grand Prix cover](screenshots/1-race.jpg)

## The race

- **The field.** Vega, Pinto, Marigold, Dusty, Solano, Briar and Quill each
  drive their own racing line: they lean into bends, brake for the sharp
  ones, drift the medium ones, dodge oil, overtake, and spend their items
  after a human-ish delay.
- **Items.** Golden crates hold a Turbo Canister, a Bubble Shield, an Oil
  Slick to drop behind you, or a Dust Devil that hunts the kart ahead.
  Trailing karts draw stronger items; leaders draw defence.
- **Drift.** Hold Shift through a bend to charge the drift bar, release for
  a boost burst — longer drift, bigger burst, two tiers.
- **The HUD.** Live position tower, lap counter and race clock with best
  lap, sector split toasts, a minimap of the whole loop with every kart on
  it, an item slot, a drift meter and a speedometer.
- **The finish.** Cross the line first after three laps for the Sunspill
  Cup, a results table with gaps, and an S–D grade.

## How to play

Serve the folder and open the game (no build step, no network):

```sh
node serve.ts        # then open http://localhost:8080
```

- Arrow keys / WASD — steer, accelerate, brake
- Shift — drift (release for boost)
- Space — use item
- P pause · R restart · M mute · Enter confirm
- Touch buttons appear on touch screens

The whole simulation (track generation, kart physics, AI, items, laps) is
pure deterministic logic in `game/src/engine.js`, separated from rendering
in `game/src/render.js`; all sound is synthesized with WebAudio in
`game/src/audio.js`. Same seed, same canyon, same race.

## Entry

Built for the make.fun kart racer competition. `main.ts` hands the game in:
it copies `game/` and `screenshots/` to the output and writes the dossier
with the vendored make.fun library. MIT licensed.
