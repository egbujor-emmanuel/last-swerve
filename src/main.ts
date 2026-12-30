import './ui/theme.css';
import './ui/game.css';
import { keepsakeOf } from './core/keepsake';
import { LEVELS } from './core/levels';
import { NO_NAME } from './core/names';
import { Pilot } from './core/pilot';
import {
  LAST_LEVEL,
  NEW_PLAYER,
  afterFlight,
  isNewPlayer,
  readPlayer,
  type Player,
} from './core/player';
import { canyonOfTheDay, dayOf, placeToday, type Score } from './core/scores';
import { ScoreStore, type LiveRun } from './core/store';
import { Game, type Mode, type RunResult } from './game/game';
import { Input, type Aim } from './game/input';
import { Sound } from './game/sound';
import { Stage } from './game/stage';
import { PICTURE, download, drawPicture, toBlob } from './share/picture';
import { find } from './ui/dom';
import { moveFocus, pressFocused } from './ui/focus';
import { Pause } from './ui/pause';
import { Screens } from './ui/screens';
import { Staff } from './ui/staff';

/** A player who walks away must not leave the booth stuck. */
const NAME_IDLE_MS = 30_000;
const RESULT_IDLE_MS = 25_000;
/** Untouched this long, whoever comes next is somebody new, and starts with level one. */
const PLAYER_GONE_MS = 60_000;
const PLAYER = 'last-swerve.player';

function publicUrl(): string | null {
  const configured = import.meta.env.VITE_PUBLIC_URL as string | undefined;
  if (configured) return configured;
  const local = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
  return local ? null : new URL('./', location.href).href;
}

function start(): void {
  const store = new ScoreStore(localStorage);
  const sound = new Sound();
  const screens = new Screens(() => sound.key());
  const stage = new Stage(find<HTMLCanvasElement>('view'));
  const input = new Input(stage.canvas);
  const staff = new Staff(store, sound, () => input.lastUsed);
  let waiting: 'name' | 'result' | null = null;
  let latest: Score | null = null;
  let finished: RunResult | null = null;
  /** The level chosen on the start screen, or the one being flown. */
  let level = 0;
  /** Kept only in this window, so a reload does not take a level away. */
  let player = readPlayer(sessionStorage.getItem(PLAYER));
  let live: LiveRun = { mode: 'waiting', level, lights: 0, jets: 0, seconds: 0 };

  const tellBoard = (run: LiveRun) => {
    live = run;
    store.sendLive(run);
  };

  const reach = () => (staff.allLevels ? LAST_LEVEL : player.reach);
  const setPlayer = (next: Player) => {
    player = next;
    sessionStorage.setItem(PLAYER, JSON.stringify(next));
  };

  const onMode = (mode: Mode) => {
    document.body.dataset.mode = mode;
    level = game.level;
    document.body.dataset.power = LEVELS[level]!.power;
    if (mode === 'title') {
      document.body.classList.remove('reached');
      screens.showLevel(level, reach());
      find('new-player').hidden = isNewPlayer(player);
      screens.showLeaders(store.all(), Date.now(), level);
      screens.show('title');
      waiting = null;
      tellBoard({ mode: 'waiting', level, lights: 0, jets: 0, seconds: 0 });
    } else if (mode === 'flying' || mode === 'ending') screens.show(null);
  };

  const showResult = (name: string, listed = true) => {
    if (!latest || !finished) return;
    latest = { ...latest, name };
    game.name = finished.won ? name : '';
    if (listed) store.add(latest);
    screens.showResult(finished, latest, store.all(), publicUrl(), reach());
    waiting = 'result';
    input.lastUsed = performance.now();
  };
  const onNamed = (name: string) => {
    setPlayer({ ...player, name });
    showResult(name);
  };
  /** Nobody pressed the button, so whatever was typed goes up. An empty flight is not kept. */
  const nameItself = () => {
    const name = screens.typed;
    showResult(name || NO_NAME, Boolean(name || latest?.lights));
  };

  const onFinish = (result: RunResult) => {
    finished = result;
    latest = {
      id: crypto.randomUUID(),
      name: NO_NAME,
      level,
      lights: result.lights,
      seconds: result.seconds,
      reactionMs: result.skill.reactionMs,
      at: Date.now(),
    };
    tellBoard({ ...live, lights: result.lights, mode: 'ended' });
    input.lastUsed = performance.now();
    setPlayer(afterFlight(player, level, result.won));
    waiting = 'name';
    screens.askName(latest, placeToday(store.all(), latest), input.device, player.name, onNamed);
  };

  const game = new Game(
    stage,
    find<HTMLCanvasElement>('signs'),
    input,
    sound,
    {
      onMode,
      onFinish,
      onProgress: (run) =>
        tellBoard({
          mode: 'flying',
          level: game.level,
          lights: run.lights,
          jets: run.jets,
          seconds: run.seconds,
        }),
    },
    localStorage,
  );

  const pause = new Pause(
    () => game.mode === 'flying' && !staff.isOpen,
    () => input.lastUsed,
  );
  // the run stands still behind either screen, and the jet goes back where it was pointed
  let aim: Aim | null = null;
  const holdStill = () => {
    const held = staff.isOpen || pause.isOn;
    if (held === game.isPaused) return;
    game.pause(held);
    if (held) aim = input.snapshot();
    else if (aim && input.lastUsed <= pause.handsOff) input.restore(aim);
  };
  staff.onChange = holdStill;
  pause.onChange = holdStill;
  pause.onLeave = () => game.showTitle(level);

  // a touch screen gets a button to pause with, everything else gets a key
  addEventListener('pointerdown', (event) =>
    document.body.classList.toggle('touch', event.pointerType === 'touch'),
  );

  const play = (next = level) => {
    if (game.mode === 'flying' || game.mode === 'ending' || waiting === 'name' || staff.isOpen)
      return;
    if (next > reach()) return;
    document.body.classList.remove('reached');
    waiting = null;
    game.play(canyonOfTheDay(Date.now()), next);
  };
  const choose = (next: number) => {
    if (game.mode === 'title' && next !== level && next <= reach()) game.showTitle(next);
  };
  const chooseBeside = (step: number) => {
    const open = reach() + 1;
    choose((level + step + open) % open);
    find('levels').querySelector<HTMLInputElement>('input:checked')?.focus();
  };

  const startOver = () => {
    setPlayer(NEW_PLAYER);
    game.showTitle();
  };
  find('new-player').addEventListener('click', startOver);
  staff.onLevels = () => {
    if (game.mode === 'title') game.showTitle(Math.min(level, reach()));
  };

  find('launch').addEventListener('submit', (event) => {
    event.preventDefault();
    play();
  });
  screens.onLevel = choose;
  find('again').addEventListener('click', () => play());
  find('onward').addEventListener('click', () => play(level + 1));
  // after a win the next level is already chosen
  find('choose').addEventListener('click', () => {
    waiting = null;
    game.showTitle(finished?.won ? Math.min(level + 1, LAST_LEVEL) : level);
  });
  // the finger that steers stays where it is, and another one presses this
  find('stop-time').addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    input.press(event.pointerId);
  });
  // a gamepad flies the jet, and between runs and in the booth controls it moves around the buttons
  const openScreen = () =>
    staff.isOpen
      ? find('staff')
      : pause.isOn
        ? find('paused')
        : waiting === 'name'
          ? find('naming')
          : waiting
            ? find('result')
            : null;
  input.onStep = (dx, dy) => {
    const screen = openScreen();
    if (screen) moveFocus(screen, dx, dy);
    else if (game.mode === 'title' && dx) chooseBeside(dx);
    else if (game.mode === 'title') {
      const other = find('new-player');
      const toOther = document.activeElement === find('play') && !other.hidden;
      (toOther ? other : find('play')).focus();
    }
  };
  input.onStart = (menu) => {
    if (staff.isOpen) return void pressFocused(find('staff'));
    if (game.mode === 'ending') return game.skipEnding();
    if (game.mode === 'flying' && !pause.isOn) return void (menu && pause.start());
    const screen = openScreen();
    if (pressFocused(screen ?? find('title'))) return;
    play();
  };
  addEventListener('pointerdown', () => game.skipEnding());
  // a key still held down from the flight must not press the buttons that come after it
  addEventListener(
    'keydown',
    (event) => {
      if (event.repeat && event.key === 'Enter' && game.mode !== 'flying') event.preventDefault();
    },
    true,
  );
  addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step && game.mode === 'title' && !staff.isOpen) return chooseBeside(step);
    if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
    game.skipEnding();
    if (document.activeElement === document.body) play();
  });
  screens.onTyped = (name) => {
    if (finished?.won) game.name = name;
  };
  store.watchHello(() => store.sendLive(live));
  store.watchScores((scores) => screens.showLeaders(scores, Date.now(), level));

  find('save').addEventListener('click', () => {
    if (latest) void savePicture(game, latest);
  });

  setInterval(() => {
    if (staff.isOpen) return;
    const idle = performance.now() - input.lastUsed;
    if (game.mode === 'title' && idle > PLAYER_GONE_MS && (level > 0 || !isNewPlayer(player)))
      startOver();
    if (waiting === 'name' && idle > NAME_IDLE_MS) nameItself();
    else if (waiting === 'result' && idle > RESULT_IDLE_MS)
      game.showTitle(Math.min(level, reach()));
  }, 500);

  keepUp(stage);
  game.start();
  if (import.meta.env.MODE !== 'production' || location.hash === '#watch')
    expose(game, stage, input, sound);
}

async function savePicture(game: Game, score: Score): Promise<void> {
  const button = find('save');
  try {
    const scene = game.photograph(PICTURE.width, PICTURE.height);
    const picture = await drawPicture(scene, keepsakeOf(score));
    download(await toBlob(picture), `last-swerve-${dayOf(score.at)}.jpg`);
    button.textContent = 'Saved';
  } catch {
    button.textContent = 'It could not be saved here';
  }
  setTimeout(() => (button.textContent = 'Save the picture'), 3000);
}

/** All day on one screen: keep the display on, and come back if the graphics card resets. */
function keepUp(stage: Stage): void {
  stage.canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    location.reload();
  });
  const stayAwake = async () => {
    if (document.hidden || !('wakeLock' in navigator)) return;
    try {
      await navigator.wakeLock.request('screen');
    } catch {
      // Refused on low battery. The computer's own power settings then decide.
    }
  };
  document.addEventListener('visibilitychange', () => void stayAwake());
  void stayAwake();
  if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http'))
    navigator.serviceWorker.register('sw.js').catch(() => {
      // Without it the game still runs; it only needs the server again after a reload.
    });
}

/** Handles for the browser tests and for filming. Not present in the normal game. */
function expose(game: Game, stage: Stage, input: Input, sound: Sound): void {
  Object.assign(window, { lastSwerve: { game, stage, input, sound, Pilot } });
}

try {
  start();
} catch (error) {
  document.body.dataset.mode = 'failed';
  const problem = find('problem');
  problem.hidden = false;
  problem.textContent =
    'Last Swerve needs 3D graphics, and this browser did not provide them. Turn on hardware acceleration in the browser settings, or open the game in a recent Chrome, Edge or Firefox.';
  reportError(error);
}
