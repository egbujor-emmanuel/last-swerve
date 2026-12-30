# Last Swerve design system

**Subject.** A jet flying low through a storm canyon, that climbs out into evening cloud.
**Who it is for.** Someone walking past a booth who has ten seconds, and the crowd behind them.
**The one memorable thing.** The live 3D scene. Everything drawn over it stays quiet.

## Colour, taken from the scene

| Name | Hex | Where it comes from | Use |
|---|---|---|---|
| Storm | `#16212B` | The cloud over the canyon | Shade behind words, text on blue |
| River | `#0F3C42` | The water | Rows and fields |
| Cloud | `#F3EFE9` | Cloud 9 in evening light | Text |
| Mist | `#B9C6CF` | Spray | Second text |
| Nine blue | `#19B5FE` | The lights that fill as targets fall | The one button, lights, the player's own line |
| Missile | `#FF4B2B` | The missile | Danger, and the red dots that stop time |

Each level has its own light, so a picture of one is never taken for another: late sun in the canyon, moonlight over
the clouds, and a fire-red sky around the flagship. Each ends in a different sky too: evening, dawn, and full morning.

## Type

**B612** throughout, regular and bold. It was drawn for the screens in aircraft cockpits, to be read fast in
bad light, which is the same job it has here. It is open source and served from the game itself, so it works
with no internet. Sizes step by about 1.3: 15, 19, 25, 33, 43, 56, 96.

## Layout

```
Title                                  Result
+----------------------------------+   +----------------------------------+
| mark                     Today   |   |  place and number    2013 ....   |
|                          1 name  |   |  two skill lines     2013 ....   |
|        jet flying at you 2 name  |   |  who is next         ...         |
|  headline                        |   |  [Fly again]         Today, you  |
|  one sentence   [Fly]            |   +----------------------------------+
+----------------------------------+
Cloud 9 (won)                          Big screen
+----------------------------------+   +----------------------------------+
|        nine jets, evening        |   | Today's best        Flying now   |
|                                  |   | 1  name      9  61.2  o o o o .  |
|----------------------------------|   | 2  name      8  58.0             |
| time, place | your line | picture|   | ...                 fastest hand |
+----------------------------------+   +----------------------------------+
```

Words are left aligned. No cards: words sit on the scene, over a shade that fades out.

## Rules

- The picture is always live. No screen hides it completely.
- One main button per screen, and one button in flight. Its right edge is cut like a swept wing.
- A level that is still shut says what opens it, over a broken line. It is never only greyed out.
- Motion answers something the player did: a light fills, a row overtakes, a number lands. Nothing loops for show.
- `prefers-reduced-motion` turns off camera shake, blur and flashes, and rows change place at once.
- Text is at least 4.5:1 against what is behind it, checked on real frames.
- Plain words, sentence case. The jet, the missile and the ship keep the same names everywhere.
