export interface MusicOptions {
  /** Frequencies in hertz, from low to high. */
  scale: readonly number[];
  /** Notes of the scale, one per step; null is silence. */
  melody: readonly (number | null)[];
  bass?: readonly (number | null)[];
  /** One character per step: "x" deep drum, "o" dry hit, anything else is silence. */
  drums?: string;
  /** Length of one step in seconds. */
  step?: number;
  /** 0..1. Keep it low under a speaker. */
  volume?: number;
}
export interface Music {
  start(): void;
  stop(): void;
  toggle(): void;
  /** Silence during a video, for example. */
  mute(on: boolean): void;
  /** Plays a few notes of the scale as a sound effect. */
  play(notes: readonly number[]): void;
}

/** Looping music computed with Web Audio: no audio file needed. */
export function createMusic(o: MusicOptions): Music {
  if (!o.scale.length || !o.melody.length) throw new Error('tixplir: music needs a scale and a melody.');
  const step = Math.max(0.05, o.step ?? 0.22), level = o.volume ?? 0.07;
  let ctx: AudioContext | undefined, out: GainNode, noise: AudioBuffer, timer = 0, at = 0, n = 0, enabled = true, muted = false;
  const strings = new Map<number, AudioBuffer>();

  const apply = () => { if (ctx) out.gain.setTargetAtTime(enabled && !muted ? level : 0, ctx.currentTime, 0.2); };
  /** Plucked string (Karplus-Strong), computed once per note. */
  function string(f: number): AudioBuffer {
    let b = strings.get(f);
    if (b) return b;
    const r = ctx!.sampleRate, size = Math.floor(r * 1.4), period = Math.max(2, Math.round(r / f)), x = new Float32Array(size);
    for (let i = 0; i < period; i++) x[i] = Math.random() * 2 - 1;
    for (let i = period + 1; i < size; i++) x[i] = 0.4975 * (x[i - period] + x[i - period - 1]);
    for (let i = 0; i < size; i++) x[i] *= Math.min(1, (size - i) / (r * 0.1));
    b = ctx!.createBuffer(1, size, r); b.copyToChannel(x, 0); strings.set(f, b);
    return b;
  }
  function pluck(f: number | undefined, t: number, v: number) {
    if (!f) return;
    const s = ctx!.createBufferSource(), q = ctx!.createBiquadFilter(), g = ctx!.createGain();
    s.buffer = string(f); q.type = 'lowpass'; q.frequency.value = 2000; g.gain.value = v;
    s.connect(q).connect(g).connect(out); s.start(t);
  }
  function drum(t: number, deep: boolean) {
    const g = ctx!.createGain(), length = deep ? 0.35 : 0.07;
    g.gain.setValueAtTime(deep ? 0.35 : 0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + length); g.connect(out);
    if (deep) {
      const s = ctx!.createOscillator();
      s.frequency.setValueAtTime(118, t); s.frequency.exponentialRampToValueAtTime(70, t + 0.12); s.connect(g); s.start(t); s.stop(t + length);
    } else {
      const s = ctx!.createBufferSource(), q = ctx!.createBiquadFilter();
      s.buffer = noise; q.type = 'bandpass'; q.frequency.value = 1500; s.connect(q).connect(g); s.start(t); s.stop(t + length);
    }
  }
  const note = (line: readonly (number | null)[]) => { const k = line[n % line.length]; return k === null ? undefined : o.scale[k]; };
  function schedule() {
    if (at < ctx!.currentTime) at = ctx!.currentTime + 0.05;
    for (; at < ctx!.currentTime + 0.5; at += step, n++) {
      if (!enabled || muted) continue;
      pluck(note(o.melody), at, 0.35);
      if (o.bass?.length) pluck(note(o.bass), at, 0.25);
      const hit = o.drums ? o.drums[n % o.drums.length] : '';
      if (hit === 'x' || hit === 'o') drum(at, hit === 'x');
    }
    timer = window.setTimeout(schedule, 120);
  }
  return {
    start() {
      if (ctx) { void ctx.resume(); return; }
      ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.1), ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      at = n = 0; void ctx.resume(); apply(); schedule();
    },
    stop() { clearTimeout(timer); void ctx?.close(); ctx = undefined; strings.clear(); },
    toggle() { enabled = !enabled; apply(); },
    mute(on) { muted = on; apply(); },
    play(notes) { if (ctx && enabled && !muted) notes.forEach((k, i) => pluck(o.scale[k], ctx!.currentTime + i * 0.1, 0.4)); },
  };
}
