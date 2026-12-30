# How it was built, day by day

Written as it happened. Each line says which tool did the work.

## 30 December 2026

- Three rough versions were built and played by a person before this repository existed. The first
  (fly through nine clouds) was too hard to steer and dull. The second had the right idea, turning the
  enemy's missile on them, but no story. The third added the storm and the true Cloud9 moments, and was
  played several times in a row; the best run reached 7 of 9.
- Six flights from that third version were recorded. The new rules have to reproduce them to six decimal
  places, so the feel that was approved could not be lost while the code was rewritten.
- Claude Code wrote the first version of this repository from there: rules, drawing, screens, second monitor.
- The browser tests found that the game would not start again after a reload with the network cut. The saved
  copies were there, but the server's `Vary` header stopped them from matching. Fixed in `src/offline/sw.js`.
- The big screen was redrawn after looking at it from a distance: nine circles became the nine jets a winner sees.
- On a phone held upright the nine jets were too small to see, so they now fly a deeper, narrower formation there.
- At the end of the day: 52 rule tests and 15 browser tests passing, and all 365 daily canyons of 2027 won by a
  stand-in player with a quarter-second reaction time (`evidence/fairness.json`).

### The project moves into WebStorm

- WebStorm 2026.3.2 opened on the project. Air, its agent panel, runs Claude Code in the editor beside the files.
- **First Air session: a review that changed nothing.** Asked to look for mistakes that could stop a busy booth in the
  booth controls, the gamepad menus and the input code, it reported five, and all five were real:
  1. The cross on a gamepad did not fly the jet, and pressing it held the jet in the middle.
  2. A worn gamepad lying on a table counted as someone playing, so the booth never went back to the start.
  3. One tap on Remove deleted a score, and a gamepad could not close the booth controls.
  4. The big screen could be blocked the first time, because the page asked where the monitors were before opening it.
  5. Opening the booth controls during a flight did not pause it.
- **Second Air session step: the fixes**, with a browser test for each in `tests/e2e/booth-care.spec.ts`.
- **Reading the fixes back** found one more: a stick pushed very slowly was compared only with the frame before, so it
  never counted as a player. It is now compared with the last real change, and has its own test.
- `.run/` holds WebStorm run buttons for the booth, the rule tests, the browser tests and the fairness check.

### Played again, and it was not enough

- The finished version was played by a person. Two things came back. A button on the screen cannot pause a game that
  the mouse is steering, so Space pauses now, and only a touch screen shows the button. And nine ships in a row was
  one task repeated nine times, so the flight became three levels, each asking for something else of the same missile:
  ships, gates with a lock that slides, and a flagship that loses its engines one by one.
- The six recorded flights still have to match to six decimal places. They now run against a flight made only of ships,
  so the steering that was approved could not change while the levels were added.
- The stand-in player learned the gates and the engines first, and flew hundreds of runs before anything was drawn. It
  showed that the last level was lost almost only to the missile, which locked too late there, and that was changed.
- The first pictures showed what the tests could not: a spotted fire pattern on the broken gate, a gate too dark to see,
  and a flagship that looked like a cruise ship. All three were redrawn.

### Played a third time: three levels to choose from

- One long flight through three kinds of target was the wrong answer. The person playing it wanted the first version left
  alone, with its own ending, and then two levels that feel like other games. So the player now picks a level on the start screen.
- **Level 1** is the first version again. The six recorded flights still match it to six decimal places.
- **Level 2** is new: guns, nine jets above the clouds in packs of two, three and four, and their missiles come in nets.
- **Level 3** is new too: three gates and a flagship with six engines. Guns are gone again. The button stops time, a red dot at
  a time, like a breakpoint in a debugger.
- The stand-in player learned both levels before they were drawn, and its flights set the difficulty. In the first try it won
  level 2 every time in twenty seconds, so the jets got armour, learned to dodge, and began to fire two nets at once.
- Flying every level on every day of 2027 found what forty days had not. Two days of level 3 could not be won at all: a rock
  stood where the jet had to line up with a gate, and the lock slid away while the missile was already on its last stretch.
  Gates now choose a clear stretch, and unfair misses went from 123 in a year to 2. The same run showed that level 2 was
  easier than level 1, so it was made harder. The stand-in now wins 60%, 53% and 40% of its flights.
- The pictures showed the rest. The moon stood behind the enemy jets and hid them, the player's own jet covered what it was
  shooting at, and broken rock hid the flagship. The moon moved, the camera went up, and the rock now flies out to the sides.

### Played a fourth time: levels are earned

- Two things came back from playing it. A player should not reach a level without winning the one before, and a flight that
  fails should end with a name and a time too, not only "5 of 9".
- Levels 2 and 3 are now shut until they are won, and say what opens them. A booth has many players, so this belongs to one
  of them: **New player**, or a minute with nobody touching anything, shuts them again. Staff can open all three with F2.
- The name is asked for after every flight, and the same player only has to confirm it. That made a new fault possible: a key held down to fire
  would have confirmed it the moment the jet was lost. A key that is only repeating is now ignored there, with a test.
- Filming the game at full HD showed two things nobody had noticed while playing it. The words about pausing touched the clock on a
  large screen, and the sky behind the big screen still had eight jets in it. Both are fixed, the first with a test at three sizes of screen.
