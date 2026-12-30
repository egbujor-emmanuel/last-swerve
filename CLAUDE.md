# Last Swerve

A booth game for Cloud9 x JetBrains: Sky's The Limit 2026, Category 3 (Event Mini Game).
Three levels. Winning one opens the next for that player, and staff can open them all with F2.
Every flight, won or lost, ends with a name and a time. Each level has nine lights, and the ninth opens Cloud 9.

1. The canyon: no guns. Line up with a ship, let the missile chase you, swerve, and it hits them.
   This is the version that was approved first, and it must stay as it is.
2. The swarm: guns, nine jets in packs of 2, 3 and 4, and nets of missiles. Hold the button to fire.
3. The flagship: three gates, then six engines that only its own missiles can break. The button
   stops time, three times, and each target gives one stop back.

Deadline: 2027-01-12 19:00 UTC.

## The rules

| Rule | Met by |
|---|---|
| Built with at least one JetBrains tool | docs/WORKFLOW.md, only what really happened |
| Public repository with an open source licence at the root | LICENSE |
| Working build, video up to 3 minutes, methodology, tooling explanation | SUBMISSION.md |
| Easy to pick up, no tutorial, under 3 minutes, high replay value | the first swerve of every level is taught in slow motion |
| Resets cleanly between players, stays responsive all day | tests/e2e/play.spec.ts, evidence/soak.json |
| Local live leaderboard on a second monitor with no Wi-Fi | board.html, tests/e2e/booth.spec.ts |
| Original names and art | everything is drawn by code in src/render |

## The criteria (equal weight, ties in this order)

1. Technological Implementation: rules separated from drawing, tested, works offline.
2. Design: one picture, one button, readable from three metres.
3. Potential Impact: staff can run it alone, all day, on an ordinary laptop.
4. Quality of the Idea: the enemy's missile is your weapon.
5. Presentation: true moments of Cloud9 and JetBrains, the ninth is the player's.

## Where things are

- `src/core` is the rules. No browser, no drawing, all tested. Nothing in it may import from outside it.
- `src/render` is shaders and shapes. `src/game` is the loop, camera and sound. `src/ui` is words and buttons.
- `src/board` is the second monitor. `src/share` is the picture a winner keeps.
- `tests/fixtures/approved-flights.json` holds six flights from the version approved by playing it.
  The flying must keep matching them exactly.

## Always

- The moments are true. Each has its source, a page of Cloud9 or JetBrains, in `src/core/moments.ts`. Never add one without it.
- Nothing about a player leaves the computer.
- GRID match data never enters this repository.
- No Cloud9 or JetBrains logos or player likenesses in the art.
- Plain words on screen, and the design in DESIGN_SYSTEM.md.
