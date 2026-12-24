// Quiet studio sounds made in the browser: the wheel's hum, the kiln's roar, a wet brush.

type Loop = "wheel" | "kiln" | "clay" | "brush";

export class StudioAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly loops = new Map<Loop, GainNode>();
  private muted = true;

  setMuted(m: boolean): void {
    this.muted = m;
    if (!m) this.wake();
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.05);
  }

  /** Browsers only allow sound after a tap, so call this from one. */
  wake(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.build(this.ctx, this.master);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  pause(): void {
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  private build(ctx: AudioContext, out: AudioNode): void {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      b = b * 0.985 + (Math.random() * 2 - 1) * 0.16;
      d[i] = b;
    }
    for (let i = 0; i < 4000; i++) d[i] = d[i]! * (i / 4000) + d[len - 4000 + i]! * (1 - i / 4000);
    const add = (name: Loop, type: BiquadFilterType, freq: number, q: number, wobble: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopEnd = (len - 4000) / ctx.sampleRate;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(out);
      if (wobble) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = wobble;
        depth.gain.value = freq * 0.25;
        lfo.connect(depth).connect(f.frequency);
        lfo.start();
      }
      src.start();
      this.loops.set(name, g);
    };
    add("wheel", "lowpass", 180, 0.8, 0.9);
    add("kiln", "lowpass", 420, 0.4, 0.35);
    add("clay", "bandpass", 700, 1.1, 1.8);
    add("brush", "bandpass", 2600, 0.9, 3.1);
  }

  level(name: Loop, v: number): void {
    const g = this.loops.get(name);
    if (g && this.ctx) g.gain.setTargetAtTime(v, this.ctx.currentTime, 0.12);
  }

  private tone(freq: number, at: number, len: number, vol: number, type: OscillatorType = "sine"): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + len + 0.05);
  }

  tap(): void {
    this.tone(520, 0, 0.09, 0.12, "triangle");
  }

  /** The ring of a fired pot. */
  chime(): void {
    for (const [i, f] of [1046, 1568, 2637].entries()) this.tone(f, i * 0.015, 1.3 - i * 0.3, 0.16 / (i + 1));
  }

  stars(n: number): void {
    for (let i = 0; i <= n; i++) this.tone([523, 659, 784, 1046][i]!, i * 0.16, 0.6, 0.2, "triangle");
  }

  coin(): void {
    this.tone(988, 0, 0.1, 0.14, "triangle");
    this.tone(1319, 0.08, 0.3, 0.14, "triangle");
  }
}
