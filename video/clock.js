// Runs inside a filmed page before its own scripts. Time only moves when the recorder says so, so a
// slow computer cannot make the film stutter. The game's own sound is rendered on the same clock.
(() => {
  if (window.__film) return;
  const realFrame = window.requestAnimationFrame.bind(window);
  const born = Date.now();
  const RealDate = Date;
  let time = 0;
  let nextId = 1;
  let waiting = new Map();
  const timers = new Map();
  const paused = new Set();

  performance.now = () => time;
  const date = () => Math.round(born + time);
  window.Date = class extends RealDate {
    constructor(...parts) {
      parts.length ? super(...parts) : super(date());
    }
    static now() {
      return date();
    }
  };
  let seed = window.__seed ?? 7;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  window.requestAnimationFrame = (run) => {
    const id = nextId++;
    waiting.set(id, run);
    return id;
  };
  window.cancelAnimationFrame = (id) => waiting.delete(id);
  const timer =
    (repeats) =>
    (run, wait = 0, ...rest) => {
      const id = nextId++;
      const every = repeats ? Math.max(+wait || 0, 4) : 0;
      timers.set(id, { due: time + Math.max(+wait || 0, every), every, run: () => run(...rest) });
      return id;
    };
  window.setTimeout = timer(false);
  window.setInterval = timer(true);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);

  // ---- sound: an offline context that is held still between frames

  const RATE = 48000;
  const LONGEST = 240; // seconds of film one page can hold
  let sound = null;
  const block = (seconds) => (Math.round((seconds * RATE) / 128) * 128) / RATE;
  window.AudioContext = function () {
    const context = new OfflineAudioContext(2, RATE * LONGEST, RATE);
    const holdAt = context.suspend.bind(context);
    const carryOn = context.resume.bind(context);
    const began = time;
    sound = { context, began, holdAt, carryOn, at: 0, running: false, done: null };
    // the game may call these; the film decides when sound moves
    context.resume = () => Promise.resolve();
    context.suspend = () => Promise.resolve();
    return context;
  };
  async function moveSound() {
    if (!sound) return;
    const to = block((time - sound.began) / 1000);
    if (to <= sound.at) return;
    sound.at = to;
    const held = sound.holdAt(to);
    if (sound.running) sound.carryOn();
    else {
      sound.running = true;
      sound.done = sound.context.startRendering();
    }
    await held;
  }

  // ---- the pointer

  let pointer;
  function drawPointer({ x, y, press = 0 }) {
    if (!pointer?.isConnected) {
      pointer = document.createElement('div');
      pointer.style.cssText =
        'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:0;height:0';
      pointer.innerHTML =
        '<i style="position:absolute;left:-30px;top:-30px;width:60px;height:60px;border-radius:50%;' +
        'box-sizing:border-box;border:5px solid #19b5fe;opacity:0"></i>' +
        '<svg width="34" height="42" viewBox="0 0 17 21" style="position:absolute;left:-2px;top:-2px">' +
        '<path d="M1 1v16l4.2-4 2.7 6.4 2.9-1.2L8.1 12H14z" fill="#16212b" stroke="#fff" ' +
        'stroke-width="1.5" stroke-linejoin="round"/></svg>';
      document.documentElement.append(pointer);
    }
    pointer.style.transform = `translate(${x}px,${y}px)`;
    const ring = pointer.firstChild;
    ring.style.opacity = press > 0 && press < 1 ? String(1 - press) : '0';
    ring.style.transform = `scale(${0.35 + press})`;
  }

  window.__film = {
    now: () => time,
    async step(ms, cursor) {
      const end = time + ms;
      for (;;) {
        // timers fire in order, each at its own moment
        let next = null;
        for (const [id, t] of timers)
          if (t.due <= end && (!next || t.due < next[1].due)) next = [id, t];
        if (!next) break;
        time = Math.max(time, next[1].due);
        if (next[1].every) next[1].due += next[1].every;
        else timers.delete(next[0]);
        next[1].run();
      }
      time = end;
      await moveSound();
      for (const a of document.getAnimations()) {
        if (!paused.has(a) && a.playState === 'running') {
          a.pause();
          paused.add(a);
        }
        if (!paused.has(a)) continue;
        const stop = a.effect?.getComputedTiming().endTime ?? 0;
        const at = Number(a.currentTime ?? 0) + ms;
        if (at < stop) a.currentTime = at;
        else {
          paused.delete(a);
          a.finish();
        }
      }
      const now = waiting;
      waiting = new Map();
      for (const run of now.values()) run(time);
      if (cursor) drawPointer(cursor);
      else if (pointer) pointer.style.transform = 'translate(-300px,-300px)';
      await new Promise((done) => realFrame(() => realFrame(done)));
    },
    /** Everything heard so far, as 16-bit stereo, and when it began on the film's clock. */
    async sound() {
      if (!sound) return null;
      const seconds = sound.at;
      sound.carryOn();
      const heard = await sound.done;
      const length = Math.floor(seconds * RATE);
      const [left, right] = [heard.getChannelData(0), heard.getChannelData(1)];
      const samples = new Int16Array(length * 2);
      const pcm = (value) => Math.max(-1, Math.min(1, value)) * 32767;
      for (let i = 0; i < length; i++) {
        samples[i * 2] = pcm(left[i]);
        samples[i * 2 + 1] = pcm(right[i]);
      }
      const bytes = new Uint8Array(samples.buffer);
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768)
        text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { base64: btoa(text), began: sound.began };
    },
  };
})();
