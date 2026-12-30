/** Every sound is made here, live, from noise and simple waves. There are no audio files. */
const SCALE = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784];

interface Engine {
  readonly rumble: BiquadFilterNode;
  readonly rumbleLevel: GainNode;
  readonly wind: BiquadFilterNode;
  readonly windLevel: GainNode;
  readonly turbine: OscillatorNode;
  readonly turbineLevel: GainNode;
}

interface Noise {
  readonly type: BiquadFilterType;
  readonly from: number;
  readonly to: number;
  readonly level: number;
  readonly seconds: number;
  readonly q?: number;
  readonly delay?: number;
}

export class Sound {
  private context: AudioContext | null = null;
  private out!: DynamicsCompressorNode;
  private master!: GainNode;
  private hiss!: AudioBuffer;
  private engineParts: Engine | null = null;
  private muted = false;

  /** Browsers only allow sound after a click or a key, so this runs from one. */
  wake(): void {
    if (this.context) {
      void this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    this.out = context.createDynamicsCompressor();
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.out.connect(this.master).connect(context.destination);
    this.hiss = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = this.hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.engineParts = this.startEngine(context);
  }

  /** Silences everything, the engine too, while the game stands still; then carries on. */
  hold(held: boolean): void {
    if (!this.context) return;
    const change = held ? this.context.suspend() : this.context.resume();
    change.catch(() => {
      // only a closed context refuses, and a closed one has nothing left to play
    });
  }

  /** For the browser tests: 'none' until the first sound was allowed. */
  get state(): AudioContextState | 'none' {
    return this.context?.state ?? 'none';
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.context)
      this.master.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.05);
  }

  private startEngine(context: AudioContext): Engine {
    const loop = (offset: number) => {
      const source = context.createBufferSource();
      source.buffer = this.hiss;
      source.loop = true;
      source.start(0, offset);
      return source;
    };
    const filter = (type: BiquadFilterType, frequency: number, q = 1) => {
      const node = context.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = q;
      return node;
    };
    const silent = () => {
      const node = context.createGain();
      node.gain.value = 0;
      node.connect(this.out);
      return node;
    };
    const rumble = filter('lowpass', 300);
    const rumbleLevel = silent();
    loop(0).connect(rumble).connect(rumbleLevel);
    const wind = filter('bandpass', 900, 0.6);
    const windLevel = silent();
    loop(1).connect(wind).connect(windLevel);
    const turbine = context.createOscillator();
    turbine.type = 'sawtooth';
    turbine.frequency.value = 70;
    const turbineLevel = silent();
    turbine.connect(filter('lowpass', 260)).connect(turbineLevel);
    turbine.start();
    return { rumble, rumbleLevel, wind, windLevel, turbine, turbineLevel };
  }

  /** `turn` is how hard the jet is turning, from -1 to 1. */
  engine(speed: number, turn: number, on: boolean): void {
    const engine = this.engineParts;
    if (!engine || !this.context) return;
    const now = this.context.currentTime;
    const set = (parameter: AudioParam, value: number) =>
      parameter.setTargetAtTime(value, now, 0.09);
    const effort = Math.abs(turn);
    set(engine.rumbleLevel.gain, on ? 0.2 : 0);
    set(engine.rumble.frequency, 380 + speed);
    set(engine.windLevel.gain, on ? 0.03 + effort * 0.07 : 0);
    set(engine.wind.frequency, 600 + speed * 4 + effort * 500);
    set(engine.turbine.frequency, 46 + speed * 0.24);
    set(engine.turbineLevel.gain, on ? 0.07 : 0);
  }

  private tone(
    frequency: number,
    delay = 0,
    seconds = 0.5,
    level = 0.14,
    type: OscillatorType = 'triangle',
  ): void {
    if (!this.context) return;
    const start = this.context.currentTime + delay;
    const wave = this.context.createOscillator();
    const gain = this.context.createGain();
    wave.type = type;
    wave.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
    wave.connect(gain).connect(this.out);
    wave.start(start);
    wave.stop(start + seconds + 0.02);
  }

  private noise({ type, from, to, level, seconds, q = 0.7, delay = 0 }: Noise): void {
    if (!this.context) return;
    const start = this.context.currentTime + delay;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.hiss;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + Math.min(0.03, seconds * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
    source.connect(filter).connect(gain).connect(this.out);
    source.start(start, Math.random() * 1.5, seconds + 0.05);
  }

  private thump(level: number): void {
    if (!this.context) return;
    const start = this.context.currentTime;
    const wave = this.context.createOscillator();
    const gain = this.context.createGain();
    wave.frequency.setValueAtTime(120, start);
    wave.frequency.exponentialRampToValueAtTime(28, start + 0.72);
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.9);
    wave.connect(gain).connect(this.out);
    wave.start();
    wave.stop(start + 0.95);
  }

  explosion(level: number): void {
    this.noise({ type: 'lowpass', from: 4200, to: 70, level: 0.95 * level, seconds: 1.7 });
    this.noise({
      type: 'lowpass',
      from: 900,
      to: 50,
      level: 0.6 * level,
      seconds: 2.3,
      delay: 0.05,
    });
    this.thump(0.95 * level);
  }

  rockfall(): void {
    this.noise({ type: 'lowpass', from: 1500, to: 90, level: 0.6, seconds: 1.9 });
    for (let i = 0; i < 7; i++)
      this.noise({
        type: 'lowpass',
        from: 700 + Math.random() * 600,
        to: 90,
        level: 0.3,
        seconds: 0.25,
        q: 1,
        delay: 0.12 + i * 0.13 + Math.random() * 0.08,
      });
  }

  /** Steel giving way: a hard ring over a low crash. */
  clang(level: number): void {
    for (const [i, note] of [196, 311, 523, 740].entries())
      this.tone(note, i * 0.012, 0.9 - i * 0.12, 0.13 * level, 'square');
    this.noise({ type: 'bandpass', from: 3200, to: 240, level: 0.7 * level, seconds: 0.8, q: 1.4 });
  }

  /** Something very large goes over. */
  flyover(): void {
    this.noise({ type: 'lowpass', from: 90, to: 420, level: 0.9, seconds: 2.6 });
    this.noise({ type: 'bandpass', from: 1900, to: 160, level: 0.5, seconds: 2.4, delay: 0.6 });
    for (const note of [55, 58.3, 82.4]) this.tone(note, 0.1, 2.8, 0.22, 'sawtooth');
  }

  /** One shot of the guns. They fire fast, so each one is short and quiet. */
  shot(): void {
    this.noise({ type: 'bandpass', from: 2300, to: 420, level: 0.3, seconds: 0.075, q: 0.6 });
    this.tone(168, 0, 0.06, 0.1, 'square');
  }

  spark(): void {
    this.tone(1900 + Math.random() * 500, 0, 0.05, 0.05, 'square');
  }

  /** Many missiles leave, one after the other. */
  volley(count: number): void {
    for (let i = 0; i < count; i++)
      this.noise({
        type: 'bandpass',
        from: 700 + i * 90,
        to: 2900,
        level: 0.26,
        seconds: 0.5,
        q: 1,
        delay: i * 0.07,
      });
    [988, 988, 988].forEach((note, i) => this.tone(note, i * 0.11, 0.08, 0.1, 'square'));
  }

  private glide(from: number, to: number, seconds: number, level: number): void {
    if (!this.context) return;
    const start = this.context.currentTime;
    const wave = this.context.createOscillator();
    const gain = this.context.createGain();
    wave.type = 'triangle';
    wave.frequency.setValueAtTime(from, start);
    wave.frequency.exponentialRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds * 1.3);
    wave.connect(gain).connect(this.out);
    wave.start(start);
    wave.stop(start + seconds * 1.35);
  }

  /** Time stops: everything winds down. */
  stopTime(): void {
    this.glide(740, 62, 0.55, 0.34);
    this.noise({ type: 'lowpass', from: 3800, to: 90, level: 0.5, seconds: 0.7 });
  }

  /** And starts again. */
  startTime(): void {
    this.glide(90, 620, 0.3, 0.22);
  }

  /** The next leg of a level: three notes up, held. */
  nextLeg(): void {
    [392, 587.3, 784].forEach((note, i) => this.tone(note, 0.5 + i * 0.13, 1.1, 0.13));
  }

  whoosh(level: number): void {
    this.noise({ type: 'bandpass', from: 2600, to: 380, level, seconds: 0.42, q: 0.8 });
  }

  missileLaunch(): void {
    this.noise({ type: 'bandpass', from: 500, to: 2600, level: 0.42, seconds: 0.9, q: 0.9 });
    this.tone(880, 0, 0.12, 0.13, 'square');
    this.tone(880, 0.16, 0.12, 0.13, 'square');
  }

  beep(locked: boolean): void {
    this.tone(locked ? 1480 : 1040, 0, 0.055, 0.09, 'square');
  }

  key(): void {
    this.tone(880, 0, 0.08, 0.08, 'sine');
  }

  /** Ship by ship, a scale climbs. The ninth note completes it. */
  climb(lights: number): void {
    const note = SCALE[Math.min(SCALE.length, lights) - 1] ?? SCALE[0]!;
    this.tone(note, 0.12, 0.9, 0.2);
    this.tone(note * 1.5, 0.2, 0.8, 0.12);
    this.tone(note * 2, 0.28, 0.7, 0.09, 'sine');
  }

  win(): void {
    [523.3, 659.3, 784, 1046.5, 1318.5].forEach((note, i) => this.tone(note, i * 0.085, 1.5, 0.15));
  }
}
