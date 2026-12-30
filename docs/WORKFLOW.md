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
