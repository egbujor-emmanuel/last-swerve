// Records the built game one frame at a time: the picture, the pointer and the game's own sound.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openGame } from '../scripts/browser.mjs';

const CLOCK = join(dirname(fileURLToPath(import.meta.url)), 'clock.js');

/** Takes pictures in and writes a film out. */
function startEncoder(file, rate) {
  mkdirSync(dirname(file), { recursive: true });
  const from = ['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(rate), '-i', '-'];
  const into = ['-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
  const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...from, ...into, file], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  return {
    async add(page) {
      const picture = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!ffmpeg.stdin.write(picture)) await once(ffmpeg.stdin, 'drain');
    },
    async close() {
      ffmpeg.stdin.end();
      await once(ffmpeg, 'close');
    },
  };
}

/** `sharpness` is picture pixels per screen pixel. `every` saves one frame in that many. */
export async function openRecorder({
  width = 1920,
  height = 1080,
  fps = 30,
  every = 1,
  sharpness = 1,
  file = null,
  day = null,
  allLevels = false,
  ...context
} = {}) {
  const opened = await openGame({ width, height, clock: CLOCK, day, allLevels, ...context });
  const { page } = opened;
  const ms = 1000 / fps;
  let encoder = null;
  let count = 0;
  let saved = 0;
  let began = 0;
  let at = [width * 0.62, height * 0.8];
  let shown = true;
  /** Other windows that are filmed at the same moments, such as the big screen. */
  const others = [];

  await page.evaluate((ratio) => {
    const { game } = window.lastSwerve;
    game.quality.update = () => false; // sharpness never changes during a film
    game.quality.ratio = ratio;
    dispatchEvent(new Event('resize'));
  }, sharpness);

  async function save() {
    if (!encoder) return;
    if (count % every === 0) {
      await encoder.add(page);
      for (const other of others) await other.encoder?.add(other.page);
      saved++;
    }
    count++;
  }

  async function frame(press = 0) {
    const cursor = shown ? { x: at[0], y: at[1], press } : null;
    await page.evaluate(([step, c]) => window.__film.step(step, c), [ms, cursor]);
    for (const other of others) await other.page.evaluate((step) => window.__film.step(step), ms);
    await save();
  }

  const recorder = {
    ...opened,
    get seconds() {
      return saved / (fps / every);
    },
    async record(to = file) {
      began = await page.evaluate(() => window.__film.now());
      encoder = startEncoder(to, fps / every);
      for (const other of others) other.encoder = startEncoder(other.file, fps / every);
      file = to;
    },
    /** Films another window too, frame for frame with this one. Call it before `record`. */
    alsoFilm(other, to) {
      others.push({ page: other, file: to, encoder: null });
    },
    async frames(n) {
      for (let i = 0; i < n; i++) await frame();
    },
    async wait(seconds) {
      await recorder.frames(Math.round(seconds * fps));
    },
    show(value) {
      shown = value;
    },
    async moveTo([x, y]) {
      at = [x, y];
      await page.mouse.move(x, y);
    },
    /** Glides to a place like a hand: slow, quick, slow. */
    async glide(to, seconds = 0.7) {
      const from = at;
      const n = Math.max(1, Math.round(seconds * fps));
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const eased = k * k * (3 - 2 * k);
        await recorder.moveTo(from.map((v, j) => v + (to[j] - v) * eased));
        await frame();
      }
    },
    async click(selector, seconds = 0.7) {
      const box = await page.locator(selector).boundingBox();
      await recorder.glide([box.x + box.width * 0.55, box.y + box.height * 0.55], seconds);
      await page.mouse.down();
      await frame(0.2);
      await page.mouse.up();
      for (const press of [0.4, 0.6, 0.8, 0.95]) await frame(press);
    },
    async type(text, seconds = 0.16) {
      for (const letter of text) {
        await page.keyboard.type(letter);
        await recorder.wait(seconds);
      }
    },
    /**
     * Flies with the real mouse. The stand-in player decides where to go, and a hand that needs a
     * moment to get there moves the pointer, so the game is steered the way a visitor steers it.
     */
    async fly({ until, limit = 120, delay = 0.12, hand = 11 }) {
      await page.evaluate((d) => {
        const { Pilot, game } = window.lastSwerve;
        const pilot = new Pilot({ delay: d, shake: 2 });
        window.__press = () => pilot.press(game.run);
        window.__want = () => {
          const [x, y] = game.rig.unaim(...pilot.aim(game.run));
          return [((x + 1) / 2) * innerWidth, ((1 - y) / 2) * innerHeight];
        };
        window.__hand = [innerWidth / 2, innerHeight / 2];
      }, delay);
      let held = false;
      const hold = async (down) => {
        if (down !== held) await (down ? page.mouse.down() : page.mouse.up());
        held = down;
      };
      for (let i = 0; i < limit * fps; i++) {
        const [to, done, press] = await page.evaluate(
          ([k, test]) => {
            const { game } = window.lastSwerve;
            const { run } = game;
            const want = window.__want();
            window.__hand = window.__hand.map((v, j) => v + (want[j] - v) * k);
            const done = new Function('game', 'run', `return ${test}`)(game, run);
            return [window.__hand, done, window.__press()];
          },
          [1 - Math.exp(-hand / fps), until],
        );
        if (done) {
          await hold(false);
          return true;
        }
        await recorder.moveTo(to);
        await hold(press);
        await frame();
      }
      await hold(false);
      return false;
    },
    async stop() {
      await encoder?.close();
      for (const other of others) await other.encoder?.close();
      const heard = await page.evaluate(() => window.__film.sound());
      if (heard && file) {
        const raw = file.replace(/\.\w+$/, '.pcm');
        writeFileSync(raw, Buffer.from(heard.base64, 'base64'));
        // where the sound starts, counted from the first saved frame
        writeFileSync(`${raw}.json`, JSON.stringify({ rate: 48000, from: heard.began - began }));
      }
      await opened.close();
    },
  };
  return recorder;
}
