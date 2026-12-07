# Kancil Cup — Sunday League Soccer

[![best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Shanumameyra/best-soccer-game-50/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Shanumameyra/best-soccer-game-50/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete, original 5-a-side soccer game that runs offline in a desktop
browser from static files — no build step, no network requests, no libraries.

**Kancil Rovers** (green) take on **Harimau City** (orange) at Stadion Hijau:
two 45-minute halves, a live scoreboard and clock, a crowd that bounces when
a goal goes in, and a full-time whistle with the final score and scorers.

## How to play

| Key | Action |
| --- | --- |
| WASD / arrows | Move the highlighted player |
| Shift | Sprint (drains stamina — watch the bar) |
| Space | Pass to a team-mate |
| X | Shoot at goal |
| P | Pause |
| M | Mute |

You control the player nearest the ball; control switches automatically when
possession changes. The computer presses your carrier, marks your runners,
and its keeper tracks the ball — pass it around, tire them out, shoot on sight.

## Depth

- **Passing** — passes pick the best team-mate in your aim direction, with a lead on their run.
- **Pressing** — the two nearest defenders close down the carrier; a clean tackle knocks the ball loose.
- **Shooting** — shots rise toward the goal with a spread that grows with distance; posts clang and bounce.
- **Stamina** — sprinting drains it, resting restores it; a tired player runs slower.
- **Feel** — goal banners, confetti, a roaring crowd, screen shake, a goal horn and the referee's whistle, all synthesized live with WebAudio.

## Play it

Serve `game/` with any static server and open `index.html`:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

## Layout

- `game/index.html` — the page, one canvas.
- `game/src/config.js` — tuning, teams, colours.
- `game/src/random.js` — seeded RNG (mulberry32).
- `game/src/audio.js` — synthesized WebAudio sounds.
- `game/src/input.js` — keyboard + mouse.
- `game/src/players.js` — teams, movement, stamina, team AI.
- `game/src/ball.js` — ball physics, posts, goals.
- `game/src/world.js` — the match: clock, halves, score, passing, shooting.
- `game/src/render.js` — pitch, stands, crowd, HUD, screens.
- `game/src/shots.js` — screenshot scenes (real matches played by an autopilot).
- `game/src/main.js` — boot, loop, screens, automation hooks.
- `main.ts` — the make.fun entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`.

Screenshots are real renders of the game, staged with `?shot=cover|goal|play|end&seed=N` (see `shots.json`).

## License

MIT — see [LICENSE](LICENSE).
