# Building a booth game with AI inside WebStorm

Last Swerve was made by one person working with Claude Code. WebStorm was the workshop: Air, its agent
panel, put Claude Code beside the files, and its run buttons proved whether the result was any good.

The short version of what we learned: **the AI was fast at building and at finding faults, and a person playing the game was the
only one who could say whether it was fun.** So every round went the same way. Play it, say what is wrong in plain words,
let the AI change it, and let the tests and a stand-in player check that nothing else broke.

## The problem that AI could not see

The first rough version passed every check that was written for it. It was also dull and hard to steer, and playing it for a minute was
enough to know. Three rough versions were thrown together and played before this repository existed. The third one was
played several times in a row, and that is the one that was kept.

| What the person said after playing | What changed |
|---|---|
| Hard to steer, and basic | The jet sits under the pointer, rock and water can kill you, and the enemy's missile became the weapon |
| It does not tell Cloud9's story | Each target gives back one true moment, and the ninth is the player's |
| You cannot click a pause button with the mouse that flies the jet | **Space** pauses |
| Nine ships in a row is one task repeated | Three levels, and each changes what the button does |
| A new player should not start at level 3, and a failed flight deserves a time as well | Levels are won one by one, and every flight ends with a name and a time |

## How we kept the good part while changing everything else

Once a version felt right, six flights of it were recorded. The rules now have to reproduce those flights to six decimal places
([`approved-flights.json`](tests/fixtures/approved-flights.json)). The AI rewrote the code around the flying several times
after that, and the feel of level 1 could not drift without a test turning red.

## A reviewer that knew what a booth is like

In WebStorm, the first Air session was asked to change nothing. It was told to look for mistakes that could stop a busy booth in the staff
controls, the gamepad menus and the input code. It came back with five, and all five were real:

1. The cross on a gamepad did not fly the jet, and pressing it held the jet in the middle.
2. A worn gamepad lying on a table counted as someone playing, so the booth never went back to the start.
3. One stray tap on Remove deleted a score, and a gamepad could not close the staff controls.
4. The browser could block the big screen, because the game asked where the monitors were before opening it.
5. Opening the staff controls in the middle of a flight did not stop the flight.

The same panel then fixed them, with a browser test for each in
[`booth-care.spec.ts`](tests/e2e/booth-care.spec.ts). Reading the fixes back found a sixth: a stick pushed very slowly never
counted as a player.

## A player who never gets tired

Is every level winnable, every day of the year? No person can check that. So the AI also wrote a stand-in player with a quarter-second reaction
and an unsteady hand, and it flies the same rules as the real game.

- **3,285 flights** cover three levels on every day of 2027.
- They found two days on which level 3 could not be won at all. A rock stood where the jet had to line up, and the lock slid away
  while the missile was already on its last stretch. Testing forty days had not found them.
- They also showed that level 2 was easier than level 1. It was made harder, and the stand-in now wins 60%, 53% and 40%.

In WebStorm this is one of four buttons, next to the booth, the rule tests and the browser tests: [`.run`](.run).

## What the AI got wrong

| It did | How it was caught |
|---|---|
| Built levels as one long flight with three kinds of target | The person played it and asked for something else |
| Drew a flagship that looked like a cruise ship, and enemy jets hidden by the moon's glare | Looking at pictures of every level |
| Measured forty days and called the levels fair | Flying all 365 |
| Filled in a returning player's name, so a key still held down from the flight would have sent it at once | Thinking the change through before running it, and now a test |

## The parts of WebStorm

| Part | What it did |
|---|---|
| **Air, with Claude Code** | The booth review and its fixes |
| **Run buttons** | One press each for the booth, the rule tests, the browser tests and the year of flights |
| **Project settings** | Code style, Prettier and Git, shared in [`.idea`](.idea) |

Work on the rules, the drawing and the levels was done with Claude Code on the same project outside Air. The
[day-by-day log](docs/WORKFLOW.md) says what happened when.

## If you want to work this way

1. **Play it before you polish it.** Rough versions are cheap, and they are the only way to find out if it is fun.
2. **Record what you like.** Turn the version that feels right into a test, then let the AI change the rest.
3. **Ask for a review that changes nothing**, and describe the place it will be used, not only the code.
4. **Let the AI build its own player**, and give it a year of days instead of a sample.
