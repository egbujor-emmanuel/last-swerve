# Five minutes with Last Swerve

| Time | Do this | You should see |
|---|---|---|
| 0:00 | Open **https://egbujor-emmanuel.github.io/last-swerve/**, or `git clone https://github.com/egbujor-emmanuel/last-swerve`, `cd last-swerve`, `npm install`, then `npm run booth` | The game opens, on the website or at http://localhost:4173, with a jet flying towards you |
| 0:30 | Press **Fly** and follow the ship | A red ring closes, time slows, and the screen says SWERVE. Move, and the missile hits the ship |
| 1:00 | Keep going, or crash three times on purpose | The game asks for your name, won or lost. Then your ships, your time, your fastest swerve and who is just ahead of you |
| 2:00 | Levels 2 and 3 open when you win the one before. To skip that, press **F2** and **Levels open one by one**, so that it says **All levels are open**. Go back to the start, pick **Level 2** and hold the mouse button | Nine jets to shoot down, and nets of missiles to fly through. Level 3 swaps the guns for a click that stops time |
| 2:45 | Press **F2** and **Open the big screen** | Today's list in a second window. Fly again and watch it follow you |
| 3:30 | Turn off the Wi-Fi and reload both windows | Nothing changes |
| 4:00 | Walk away in the middle of typing a name | After half a minute the game puts up what was typed. After another 25 seconds it is ready for the next person |

**To see Cloud 9 without winning first,** open https://egbujor-emmanuel.github.io/last-swerve/#watch, press **Fly**, open the browser's console and paste:

```js
const { game, Pilot } = lastSwerve;
game.autopilot = new Pilot({ delay: 0.1, shake: 3 });
```

The stand-in player from the tests flies the rest of the run. It is not certain to win, so press **Fly again** if it is shot down.

## Check the claims

```
npm test                          the rules, scores and names
npx playwright install chromium   once, for the browser tests
npm run test:e2e                  the built game, played in a browser
npm run fairness                  every level on every day of 2027, flown by the stand-in player
npm run claims                    every number in the README, read again from its file
```

## What Category 3 asks for

| The brief says | Here |
|---|---|
| "ideally under 3 minutes" | A winning flight takes 77, 62 or 57 seconds on average, level by level |
| "simple controls … with no tutorial" | Point where you want to fly, and one button. The first two swerves are in slow motion |
| "reset cleanly between players" | [`play.spec.ts`](tests/e2e/play.spec.ts), "one player leaves nothing behind for the next", and [`player.spec.ts`](tests/e2e/player.spec.ts), "the next player starts at level 1 with an empty name" |
| "remain responsive during sustained use" | [`soak.json`](evidence/soak.json): frame time and memory, player after player |
| "a skill that is actually useful to competitive gamers" | Reaction under pressure, measured in every run: [`skill.ts`](src/core/skill.ts) |
| "stored and updated locally without Wi-Fi" | [`booth.spec.ts`](tests/e2e/booth.spec.ts), "the second screen follows the game with the network cut" |
| "start → play → clear ending/score screen" | Title, flight, Cloud 9 or a crash, name, result, and one button to fly again or go on to the next level |
