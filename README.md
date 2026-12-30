<h1><img src="public/mark.svg" width="34" alt="" /> Last Swerve</h1>

[![checks](https://github.com/egbujor-emmanuel/last-swerve/actions/workflows/checks.yml/badge.svg)](https://github.com/egbujor-emmanuel/last-swerve/actions/workflows/checks.yml)
[![play it](https://img.shields.io/website?url=https%3A%2F%2Fegbujor-emmanuel.github.io%2Flast-swerve%2F&label=play%20it&up_message=online)](https://egbujor-emmanuel.github.io/last-swerve/)
[![MIT licence](https://img.shields.io/github/license/egbujor-emmanuel/last-swerve)](LICENSE)

**A missile behind you, an enemy ship in front. Can you make one hit the other?**

![One swerve: the missile closes in on the jet, the word SWERVE appears, the jet breaks left, and the missile flies on into the enemy ship](docs/images/play.webp)

**[Play it in your browser](https://egbujor-emmanuel.github.io/last-swerve/)**, with nothing to install.

A fan is waiting in line at the Cloud9 booth. They press **Fly**, and the whole line can see the missile
coming. Nine targets stand between them and Cloud 9. Each one they bring down shows a true moment from
the story of Cloud9 or JetBrains, and after the ninth, their own name flies with the other eight.

| Level | What you can do | What is after you |
|---|---|---|
| **1. The canyon** | You have no guns. Get in line behind a ship and swerve, so that the missile chasing you hits it | Nine ships, one missile at a time |
| **2. The swarm** | Hold the button to shoot | Nine jets above the clouds, in packs of two, three and four, firing nets of missiles |
| **3. The flagship** | Click to stop time and step out of the way | Three gates and six engines that only its own missiles can break, with nets and mines in between |

| | |
|---|---|
| **Play it** | [In your browser](https://egbujor-emmanuel.github.io/last-swerve/), or [on your own computer](#try-it) |
| **Judge it** | [The five-minute tour](JUDGES.md) |
| **Run it at a booth** | [One laptop, one mouse, one extra monitor, no internet](#at-the-booth) |
| **How it was built** | [Building it with AI inside WebStorm](AI_SHOWCASE.md), and [the day-by-day log](docs/WORKFLOW.md) |

## Try it

The quickest way is [the website](https://egbujor-emmanuel.github.io/last-swerve/). It works best in Chrome or Edge on a computer with a mouse.

To run it the way a booth would, you need [Node.js](https://nodejs.org) 22 or newer.

```
git clone https://github.com/egbujor-emmanuel/last-swerve
cd last-swerve
npm install
npm run booth
```

The game opens at http://localhost:4173. Then:

1. Press **Fly**. The jet goes where you point. You start on level 1, and winning it opens level 2.
2. Get in line behind the ship ahead and stay there. A red ring closes around your jet.
3. When you see **SWERVE**, move away. The missile misses you and hits the ship.
4. Win or lose, put your name up. Your time goes on today's list.
5. Press **F2** and choose **Open the big screen**. Put that window on another monitor and it follows the game live.
6. To see levels 2 and 3 without winning first, press **F2** and choose **Levels open one by one**. It changes to **All levels are open**.
7. Turn off the Wi-Fi and reload both windows. Everything still works.

It plays with a mouse, a finger, the arrow keys or a gamepad. In levels 2 and 3 there is one button as well: the mouse
button, **Enter**, or any main button on a gamepad. **Space** pauses.

## Measured

| What | Result | Where it comes from |
|---|---|---|
| Can every level be won, every day? | All three levels, on 365 of 365 days in 2027 | [fairness.json](evidence/fairness.json): a stand-in player with a 0.25 s reaction and an unsteady hand |
| How long is a winning flight? | Levels 1, 2 and 3 take 77, 62 and 57 seconds on average. The longest of 3,285 flights took 128 seconds | [fairness.json](evidence/fairness.json) |
| Does it get harder? | Yes. That stand-in wins 60%, 53% and 40% of its flights on levels 1, 2 and 3 | [fairness.json](evidence/fairness.json) |
| Does it slow down as players come and go? | No. 60 frames a second and steady memory through 40 players in a row | [soak.json](evidence/soak.json), on a laptop with Intel HD 4400 graphics, a chip from 2013 |
| Do the rules do what they say? | 102 tests on the rules, scores and names | `npm test` |
| Does the whole game work? | 57 tests that play the built game in a real browser | `npm run test:e2e` |

`npm run claims` reads each number in this table again from its file and fails if one does not match.

## What it looks like

| | |
|---|---|
| ![The start screen: the jet flies towards you, with the words Eight moments made Cloud9, the ninth is yours](docs/images/title.jpg) | ![In flight: the red ring has closed on the jet, the missile's path runs past it to the enemy ship, and the screen says SWERVE](docs/images/swerve.jpg) |
| **Start.** One sentence, one button, and two levels to earn. | **Level 1.** The first two swerves happen in slow motion, so nobody needs a tutorial. |
| ![Above dark blue clouds, the jet fires at two enemy jets while red circles mark where a net of missiles will pass, and the screen says Fly between the circles](docs/images/swarm.jpg) | ![In a red canyon, a missile locked on the jet lines up with a glowing engine of the flagship, and the screen says SWERVE](docs/images/flagship.jpg) |
| **Level 2.** Guns at last, and a net of missiles with one gap in it. | **Level 3.** Put the glowing engine in front of you and let their missile do the work. |
| ![Nine jets above evening clouds. Eight carry a year, and the one in front carries the name Ada](docs/images/cloud9.jpg) | ![The big screen: today's list with names and times on the left, and nine jets filling up on the right for the person flying now](docs/images/big-screen.jpg) |
| **Win.** Eight jets, one for each moment, and yours in front. | **Big screen.** The crowd sees today's list and how far the current player is. The names here are made up. |

## Why it is fun more than once

- **Their missile is your weapon.** Move too early and it follows you. Move too late and it gets you.
  The best swerve is the last possible one, which is also the scariest.
- **Each level changes what the button does**, from no button, to guns, to stopping time. What you learned in the last
  one still counts.
- **Everyone flies the same levels all day**, so your time and your friend's can be compared. Tomorrow brings a new one.
- **It measures something players care about.** The result shows your fastest reaction in seconds and how close a missile
  came. Reactions under a tenth of a second are guesses, the same limit athletics uses for a false start, so they do not count.
- **Levels are earned.** Win one and the next one opens, until the next player steps up.
- **There is always one name just above yours.** The result says whose it is and what you need to beat it.

## At the booth

- One ordinary laptop, a mouse and a second monitor. No server, no account, no internet.
- If a player walks away in the middle, the game goes back to the start by itself. **New player** does it at once: level 1, no name.
- Every flight is kept with a name and a time, the ones that failed too.
- **F2** opens the booth controls: big screen, full screen, sound, open every level, remove a name, save the scores as a spreadsheet.
- Swear words are refused before they reach the big screen, spaced-out ones too.
- Winners keep a picture. When the game is hosted on a website, they scan a code and their own phone draws it.
- Names and scores stay on that computer. Nothing about a player is sent anywhere.

## How it works

1. **The rules know nothing about the picture.** [`src/core/run.ts`](src/core/run.ts) moves the jets and the missiles
   120 times a second. The same rules run in the browser and in the tests, where a stand-in player flies a whole year.
2. **The missile chases, then commits.** Once it locks it flies dead straight. If the jet is gone and the ship is within
   25 metres of its path, the ship is hit.
3. **The day chooses the canyon.** The date becomes a number, and the number decides every bend, pillar and arch.
4. **Everything you see and hear is made by code.** Rock, water, clouds, aircraft and fire are shaders and shapes in
   [`src/render`](src/render), and the sounds are built live in [`src/game/sound.ts`](src/game/sound.ts). The whole game is about a megabyte.
5. **The picture gets softer, never slower.** [`src/game/quality.ts`](src/game/quality.ts) watches the frame time and changes the
   sharpness, so an old laptop still runs smoothly.
6. **The two windows talk without a network.** [`src/core/store.ts`](src/core/store.ts) shares the scores through the browser itself, and
   [`src/offline/sw.js`](src/offline/sw.js) keeps a full copy of the game on the computer.

## Built with JetBrains WebStorm

| Part of WebStorm | What it did here |
|---|---|
| Air, with Claude Code | Reviewed the booth controls and input code and found five real faults, then fixed them with a test for each: [the log](docs/WORKFLOW.md) |
| Run buttons | One press for the booth, the rule tests, the browser tests and the year-long fairness check: [`.run`](.run) |
| Project settings | Code style, Prettier and Git, shared in [`.idea`](.idea) |

The full story, with what the AI got wrong, is in [AI_SHOWCASE.md](AI_SHOWCASE.md).

## For judges

| Criterion | Where to look |
|---|---|
| Technological Implementation | [Rules apart from drawing](src/core), [a year of flights](evidence/fairness.json), [browser tests with the network cut](tests/e2e/booth.spec.ts) |
| Design | [The first ten seconds](#try-it) of a flight, and the [design system](DESIGN_SYSTEM.md) |
| Potential Impact | [What a booth needs](#at-the-booth): staff controls, clean resets, no internet, any laptop |
| Quality of the Idea | [The missile chasing you is your weapon](#why-it-is-fun-more-than-once) |
| Presentation | [Eight true moments](src/core/moments.ts) in each level, each with its source, and the ninth is the player's |

## Folders

| Folder | What is in it |
|---|---|
| [`src/core`](src/core) | The rules, with no drawing in them |
| [`src/render`](src/render) | Canyon, water, sky, aircraft and explosions |
| [`src/game`](src/game) | The loop, camera, sound, input and the flight above the clouds |
| [`src/ui`](src/ui), [`src/board`](src/board), [`src/share`](src/share) | The screens, the second monitor, and the picture a winner keeps |
| [`tests`](tests), [`scripts`](scripts), [`evidence`](evidence) | The tests, the measuring scripts, and what they measured |

[MIT licence](LICENSE). Credits are in [THIRD_PARTY.md](THIRD_PARTY.md).
