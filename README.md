[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/suchonamehzabin8-maker/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/suchonamehzabin8-maker/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

# Starparcel Run

A courier arcade dash through the parcel lanes. Fly the rocket, catch the glowing parcels, dodge the void mines — and skim close to danger for near-miss points.

## How to play

- **Fly:** WASD / arrow keys, or move the mouse to steer.
- **Dash:** SPACE or click — a short invulnerable burst. You hold 3 charges; every 5 parcels caught refills one.
- **Pause:** P · **Restart:** R · **Sound:** M · **Start:** Enter or click.

Catch parcels in a row to build a combo: every 3 consecutive catches raise the score multiplier, up to x5. A parcel that slips past breaks the chain. Normal parcels pay 10× the multiplier, gold parcels pay 100×, and a near miss on a mine pays +25. Every 20 seconds a new wave flies faster with thicker minefields. A mine hit costs one of your 3 hull hearts — lose them all and the run is over. Your best score is kept in the browser.

## Run it

The game is plain static files with no build step and no network requests. Serve the `game/` folder with any static server and open it in a desktop browser:

```sh
npx serve game        # or: python3 -m http.server -d game 8080
```

Then open the printed local address. All sound is synthesized with WebAudio — there are no audio files.

## Layout

- `game/index.html` — the page and caption.
- `game/style.css` — page layout.
- `game/audio.js` — synthesized sound effects and the bass loop.
- `game/entities.js` — parcels, mines, stars, particles and sprite drawing.
- `game/starparcel.js` — the main loop, input, scoring, waves and screens.
- `main.ts` — the make.fun hand-in program: copies `game/` and `screenshots/` to the output and writes the dossier.
- `screenshots/` — renders of the game (the first by name is the cover).

Screenshot scenes ship with the game as a demo mode: open `game/index.html?shot=play` (also `title`, `wave`, `gameover`) to see a staged frame.

## License

MIT — see [LICENSE](LICENSE).
