# Last Swerve

**Nine enemy ships, one jet, no guns. The only thing that can bring them down is the missile chasing you.**

![Nine jets above the clouds at sunset](public/nine-jets.jpg)

Someone walks up to the booth and presses Fly. A ship drops in ahead, and a missile starts closing from behind.
They stay in line, wait, and swerve at the last moment. It misses them and hits the ship.

Each ship brings back one true moment from Cloud9's history. After the ninth, their own name joins the other eight.

## Try it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run booth
```

The game opens at http://localhost:4173.

1. Press **Fly**. The jet goes where you point.
2. Get in line behind the ship ahead and stay there. A red ring closes around your jet.
3. When you see **SWERVE**, move away. The missile hits the ship.
4. Press **F2** and choose **Open the big screen** to see today's list on a second monitor.
5. Turn off the Wi-Fi and reload. Everything still works.

It also plays with a finger, the arrow keys, or a gamepad.

## Check it

| Command | What it does |
|---|---|
| `npm test` | Tests the rules, scores, names and storage |
| `npm run test:e2e` | Plays the built game in a real browser: a full win, two screens with the network cut, a phone, a gamepad |
| `npm run fairness` | Flies every day of 2027 with a quarter-second reaction time, to show that each day's canyon can be won |
| `npm run soak` | Sends one player after another through the booth and watches memory and frame time |

The browser tests need a browser once: `npx playwright install chromium`.

## At the booth

- One ordinary laptop, a mouse and a second monitor. No server and no internet.
- Everyone flies the same canyon all day, so times can be compared. Tomorrow brings a new one.
- If a player walks away, the game goes back to the start by itself.
- **F2** opens the booth controls: big screen, full screen, sound, remove a name, save the scores as a spreadsheet.
- Names and scores stay on that computer.

## Folders

| Folder | What is in it |
|---|---|
| `src/core` | The rules, with no drawing in them |
| `src/render` | Canyon, water, sky, aircraft and explosions, all made by code |
| `src/game` | The loop, camera, sound and the flight above the clouds |
| `src/ui`, `src/board`, `src/share` | The screens, the second monitor, and the picture a winner keeps |
| `tests`, `scripts`, `evidence` | The tests, the measuring scripts, and what they measured |

[MIT licence](LICENSE). Credits are in [THIRD_PARTY.md](THIRD_PARTY.md).
