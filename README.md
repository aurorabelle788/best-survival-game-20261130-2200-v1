# Emberfall Vale — a survival game

![Make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)
![Rank](https://make.fun/badge/best-survival-game-20261130-2200/aurorabelle788/best-survival-game-20261130-2200-v1/rank.svg)
![Reward](https://make.fun/badge/best-survival-game-20261130-2200/aurorabelle788/best-survival-game-20261130-2200-v1/reward.svg)

Entry for the [Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) bounty on make.fun.

## The game

**Emberfall Vale** is a complete 2D survival game that plays offline in a
desktop browser from its own files — no network, no libraries, plain canvas.

You are a lone survivor in a wooded vale where embers drift on the wind.
Gather wood, stone, berries and fibre by day; build campfires, log walls
and a shelter; craft a torch and an ember spear. When night falls the
ember wolves come out of the dark — stay in the firelight, or fight them
off. Eat to keep hunger up, stay warm, and survive as many days as you can.

## How to play

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| E (or click a tree/rock/bush) | Gather — chop, mine, pick |
| C | Open / close the crafting menu |
| 1–6 | Craft from the menu (campfire, wall, shelter, torch, spear, meal) |
| B | Build a campfire quickly |
| Q | Eat a berry or a cooked meal |
| SPACE (or click a wolf) | Spear thrust |
| P | Pause |
| R | Restart after game over |

## The survival loop

- **Gather → craft → answer a danger.** Wood and stone become campfires
  and walls; a spear answers the wolves; a cooked meal trades berries and
  wood for a big hunger refill.
- **Day–night rhythm.** Days are for gathering; nights bring wolves, cold
  and rain. Firelight holds the wolves back and slowly heals you.
- **Trade-offs.** Every wall and meal spends resources you could have
  used elsewhere; warmth, hunger and health all pull against each other.

## Structure

- `main.ts` — the entry program: copies `game/` + `screenshots/` to the
  output dir and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` — the page; loads `game/src/main.js` as a module.
- `game/src/config.js` — tuning constants and the vale's palette.
- `game/src/rng.js` — seeded random numbers (mulberry32).
- `game/src/world.js` — terrain, resources, structures, clock, weather.
- `game/src/player.js` — the survivor: movement, health, hunger, warmth.
- `game/src/creatures.js` — the ember wolves and their pack.
- `game/src/crafting.js` — recipes: campfire, wall, shelter, torch, spear, meal.
- `game/src/render.js` — everything painted: world, firelight, HUD.
- `game/src/input.js` — keyboard + mouse state.
- `game/src/audio.js` — synthesized WebAudio blips; no audio files.
- `game/src/shots.js` — the four staged screenshot scenes (`?shot=`).
- `game/src/main.js` — the game loop and screens.
- `screenshots/` — four real renders of the game's own code.

## Run it

```sh
# Play locally
python3 -m http.server --directory game 8080
# then open http://localhost:8080

# Build the hand-in the grader's way
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22 or later. Screenshots are staged with `?shot=day|night|gather|build`.

## License

MIT — see [LICENSE](LICENSE).
